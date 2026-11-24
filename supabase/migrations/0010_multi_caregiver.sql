-- Phase 6: multiple caregivers per family. Multiple children per family already worked (the
-- schema has always been child-scoped, not family-single-child) — this migration is purely the
-- owner/caregiver distinction, invitations, and the transfer/removal rules the plan calls for.
--
-- Role model: exactly one 'owner' per family at all times (enforced by a partial unique index),
-- who alone can invite/remove other caregivers, transfer ownership, and delete the family.
-- Regular 'caregiver' members have equal day-to-day power over every child (queue, devices,
-- pairing, settings) but cannot touch family membership itself.
set search_path = connected_families, public;

alter table connected_families.family_members drop constraint family_members_role_check;
alter table connected_families.family_members
  add constraint family_members_role_check check (role in ('owner', 'caregiver'));

-- Backfill: the family's creator becomes its owner. (No family has more than one member yet,
-- since multi-caregiver support didn't exist before this migration.)
update connected_families.family_members fm
  set role = 'owner'
  from connected_families.families f
  where f.id = fm.family_id and f.created_by = fm.auth_user_id and fm.role <> 'owner';

create unique index if not exists family_members_one_owner_per_family
  on connected_families.family_members (family_id) where (role = 'owner');

create table if not exists connected_families.family_invitations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references connected_families.families (id) on delete cascade,
  invited_email text not null check (char_length(invited_email) between 3 and 255),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id)
);
create index if not exists family_invitations_family_id_idx on connected_families.family_invitations (family_id);
create index if not exists family_invitations_email_idx
  on connected_families.family_invitations (lower(invited_email));

alter table connected_families.family_invitations enable row level security;

create or replace function connected_families.is_family_owner(fam uuid)
returns boolean
language sql
stable
security definer
set search_path = connected_families, pg_temp
as $$
  select exists (
    select 1 from connected_families.family_members fm
    where fm.family_id = fam and fm.auth_user_id = auth.uid() and fm.role = 'owner'
  );
$$;
revoke all on function connected_families.is_family_owner(uuid) from public;
grant execute on function connected_families.is_family_owner(uuid) to authenticated;

-- `authenticated` has no direct SELECT grant on auth.users, so the email lookup used in the RLS
-- policy below has to go through a SECURITY DEFINER helper, same as is_family_caregiver().
create or replace function connected_families.current_user_email()
returns text
language sql
stable
security definer
set search_path = connected_families, pg_temp
as $$
  select u.email from auth.users u where u.id = auth.uid();
$$;
revoke all on function connected_families.current_user_email() from public;
grant execute on function connected_families.current_user_email() to authenticated;

create policy family_invitations_select on connected_families.family_invitations
  for select using (
    connected_families.is_family_caregiver(family_id)
    or lower(invited_email) = lower(coalesce(connected_families.current_user_email(), ''))
  );
-- No insert/update/delete policy: the whole lifecycle goes through security-definer RPCs below.

grant select on connected_families.family_invitations to authenticated;

-- A device-scoped anonymous identity (a listener) must never become a caregiver of any family,
-- new or existing — "never let a child-device identity promote itself" (plan invariant).
create or replace function connected_families.assert_not_anonymous()
returns void
language plpgsql
stable
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;
  if coalesce((select u.is_anonymous from auth.users u where u.id = auth.uid()), true) then
    raise exception 'an anonymous listener-device identity cannot hold a caregiver role';
  end if;
end;
$$;

create or replace function connected_families.create_family()
returns connected_families.families
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  existing_family_id uuid;
  result connected_families.families;
begin
  perform connected_families.assert_not_anonymous();

  select family_id into existing_family_id
  from connected_families.family_members
  where auth_user_id = auth.uid();

  if existing_family_id is not null then
    select * into result from connected_families.families where id = existing_family_id;
    return result;
  end if;

  insert into connected_families.families (created_by) values (auth.uid()) returning * into result;
  insert into connected_families.family_members (family_id, auth_user_id, role)
    values (result.id, auth.uid(), 'owner');
  return result;
end;
$$;

create or replace function connected_families.create_family_invitation(p_email text)
returns connected_families.family_invitations
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  fam uuid;
  result connected_families.family_invitations;
begin
  select family_id into fam from connected_families.family_members where auth_user_id = auth.uid();
  if fam is null or not connected_families.is_family_owner(fam) then
    raise exception 'only the family owner can invite a caregiver';
  end if;
  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'not a valid email address';
  end if;
  if exists (
    select 1 from connected_families.family_members fm
    join auth.users u on u.id = fm.auth_user_id
    where fm.family_id = fam and lower(u.email) = lower(p_email)
  ) then
    raise exception 'that person is already a caregiver on this family';
  end if;

  -- Replacing an existing invitation to the same email, mirroring the pairing challenge pattern.
  update connected_families.family_invitations
    set status = 'revoked'
    where family_id = fam and lower(invited_email) = lower(p_email) and status = 'pending';

  insert into connected_families.family_invitations (family_id, invited_email, invited_by)
    values (fam, lower(p_email), auth.uid())
    returning * into result;

  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'caregiver_invited', jsonb_build_object('invitation_id', result.id));

  return result;
end;
$$;

create or replace function connected_families.revoke_family_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  fam uuid;
begin
  select family_id into fam from connected_families.family_invitations where id = p_invitation_id;
  if fam is null or not connected_families.is_family_owner(fam) then
    raise exception 'only the family owner can revoke an invitation';
  end if;
  update connected_families.family_invitations
    set status = 'revoked'
    where id = p_invitation_id and status = 'pending';
end;
$$;

-- Caller accepts an invitation addressed to their own (verified, non-anonymous) email. They must
-- not already belong to a family — this pilot keeps "one family per caregiver identity."
create or replace function connected_families.accept_family_invitation(p_invitation_id uuid)
returns connected_families.families
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  inv connected_families.family_invitations;
  my_email text;
  result connected_families.families;
begin
  perform connected_families.assert_not_anonymous();

  if exists (select 1 from connected_families.family_members where auth_user_id = auth.uid()) then
    raise exception 'this account already belongs to a family';
  end if;

  select * into inv from connected_families.family_invitations where id = p_invitation_id for update;
  if not found or inv.status <> 'pending' then
    raise exception 'this invitation is no longer available';
  end if;
  if inv.expires_at <= now() then
    update connected_families.family_invitations set status = 'expired' where id = p_invitation_id;
    raise exception 'this invitation has expired';
  end if;

  select email into my_email from auth.users where id = auth.uid();
  if my_email is null or lower(my_email) <> lower(inv.invited_email) then
    raise exception 'this invitation was sent to a different email address';
  end if;

  insert into connected_families.family_members (family_id, auth_user_id, role)
    values (inv.family_id, auth.uid(), 'caregiver');

  update connected_families.family_invitations
    set status = 'accepted', accepted_at = now(), accepted_by = auth.uid()
    where id = p_invitation_id;

  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (inv.family_id, auth.uid(), 'caregiver_invited_accepted', jsonb_build_object('invitation_id', inv.id));

  select * into result from connected_families.families where id = inv.family_id;
  return result;
end;
$$;

-- Fellow caregivers can see each other's email (not just their own) so the "Manage caregivers" UI
-- is actually useful — restricted to people who are themselves already a caregiver on that family.
create or replace function connected_families.list_family_caregivers()
returns table (auth_user_id uuid, email text, role text, joined_at timestamptz)
language sql
stable
security definer
set search_path = connected_families, pg_temp
as $$
  select fm.auth_user_id, u.email, fm.role, fm.created_at
  from connected_families.family_members fm
  join auth.users u on u.id = fm.auth_user_id
  where fm.family_id = (
    select family_id from connected_families.family_members where auth_user_id = auth.uid()
  );
$$;
revoke all on function connected_families.list_family_caregivers() from public;
grant execute on function connected_families.list_family_caregivers() to authenticated;

-- Lets a newly-signed-in caregiver discover any invitation addressed to them, without needing to
-- already know a family_id (they have none yet).
create or replace function connected_families.my_pending_invitations()
returns setof connected_families.family_invitations
language sql
stable
security definer
set search_path = connected_families, pg_temp
as $$
  select fi.* from connected_families.family_invitations fi
  join auth.users u on u.id = auth.uid()
  where lower(fi.invited_email) = lower(u.email)
    and fi.status = 'pending'
    and fi.expires_at > now();
$$;

create or replace function connected_families.remove_caregiver(p_auth_user_id uuid)
returns void
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  fam uuid;
  target_role text;
begin
  select family_id into fam from connected_families.family_members where auth_user_id = auth.uid();
  if fam is null or not connected_families.is_family_owner(fam) then
    raise exception 'only the family owner can remove a caregiver';
  end if;
  if p_auth_user_id = auth.uid() then
    raise exception 'use transfer_family_ownership before leaving, or delete_family to remove everyone';
  end if;

  select role into target_role from connected_families.family_members
    where family_id = fam and auth_user_id = p_auth_user_id;
  if target_role is null then
    raise exception 'that person is not a caregiver on this family';
  end if;

  delete from connected_families.family_members where family_id = fam and auth_user_id = p_auth_user_id;

  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'caregiver_removed', jsonb_build_object('removed_auth_user_id', p_auth_user_id));
end;
$$;

-- Transfer, not promotion-by-the-device-itself: only the current owner can call this, and only
-- onto someone who is already an accepted caregiver on the same family.
create or replace function connected_families.transfer_family_ownership(p_new_owner_auth_user_id uuid)
returns void
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  fam uuid;
begin
  select family_id into fam from connected_families.family_members where auth_user_id = auth.uid();
  if fam is null or not connected_families.is_family_owner(fam) then
    raise exception 'only the current family owner can transfer ownership';
  end if;
  if not exists (
    select 1 from connected_families.family_members
    where family_id = fam and auth_user_id = p_new_owner_auth_user_id and role = 'caregiver'
  ) then
    raise exception 'the new owner must already be an accepted caregiver on this family';
  end if;

  update connected_families.family_members set role = 'caregiver'
    where family_id = fam and auth_user_id = auth.uid();
  update connected_families.family_members set role = 'owner'
    where family_id = fam and auth_user_id = p_new_owner_auth_user_id;

  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'ownership_transferred', jsonb_build_object('new_owner_auth_user_id', p_new_owner_auth_user_id));
end;
$$;

-- A non-owner caregiver may leave voluntarily; the owner must transfer ownership first to leave.
create or replace function connected_families.leave_family()
returns void
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  fam uuid;
  my_role text;
begin
  select family_id, role into fam, my_role from connected_families.family_members where auth_user_id = auth.uid();
  if fam is null then
    raise exception 'not a member of any family';
  end if;
  if my_role = 'owner' then
    raise exception 'transfer ownership before leaving';
  end if;
  delete from connected_families.family_members where family_id = fam and auth_user_id = auth.uid();
  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'caregiver_left', '{}'::jsonb);
end;
$$;

-- Now that a family can have more than one caregiver, only the owner may delete it.
create or replace function connected_families.delete_family()
returns void
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  fam uuid;
begin
  select family_id into fam from connected_families.family_members where auth_user_id = auth.uid();
  if fam is null or not connected_families.is_family_owner(fam) then
    raise exception 'only the family owner can delete the family';
  end if;
  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'family_deleted', '{}'::jsonb);
  -- Immediate hard delete (docs/CONNECTED_FAMILIES_PHASE0.md retention decision). Cascades
  -- remove children, device_memberships, pairing_challenges, assignments, crate, reflections.
  delete from connected_families.families where id = fam;
end;
$$;
revoke all on function connected_families.delete_family() from public;
grant execute on function connected_families.delete_family() to authenticated;

revoke all on function connected_families.create_family_invitation(text) from public;
revoke all on function connected_families.revoke_family_invitation(uuid) from public;
revoke all on function connected_families.accept_family_invitation(uuid) from public;
revoke all on function connected_families.my_pending_invitations() from public;
revoke all on function connected_families.remove_caregiver(uuid) from public;
revoke all on function connected_families.transfer_family_ownership(uuid) from public;
revoke all on function connected_families.leave_family() from public;

grant execute on function connected_families.create_family_invitation(text) to authenticated;
grant execute on function connected_families.revoke_family_invitation(uuid) to authenticated;
grant execute on function connected_families.accept_family_invitation(uuid) to authenticated;
grant execute on function connected_families.my_pending_invitations() to authenticated;
grant execute on function connected_families.remove_caregiver(uuid) to authenticated;
grant execute on function connected_families.transfer_family_ownership(uuid) to authenticated;
grant execute on function connected_families.leave_family() to authenticated;
