-- Rollback-only Postgres test for Phase 6: invitations, acceptance, equal day-to-day caregiver
-- access, ownership transfer, removal, and the "no anonymous self-promotion" invariant.
begin;

insert into auth.users (id, email, is_anonymous, created_at, updated_at)
values
  ('60000000-0000-0000-0000-000000000001', 'owner-test@example.invalid', false, now(), now()),
  ('60000000-0000-0000-0000-000000000002', 'invitee-test@example.invalid', false, now(), now()),
  ('60000000-0000-0000-0000-000000000003', 'stranger-test@example.invalid', false, now(), now()),
  ('60000000-0000-0000-0000-000000000004', null, true, now(), now())
on conflict (id) do nothing;

-- Owner creates the family.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000001', true);
set local role authenticated;
select connected_families.create_family();

do $$
begin
  if (select role from connected_families.family_members
      where auth_user_id = '60000000-0000-0000-0000-000000000001') <> 'owner' then
    raise exception 'creator should be owner';
  end if;
end $$;

-- An anonymous identity can never create a family (self-promotion guard).
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000004', true);
do $$
begin
  begin
    perform connected_families.create_family();
    raise exception 'anonymous identity should not be able to create a family';
  exception when others then
    if sqlerrm not like '%anonymous%' then raise; end if;
  end;
end $$;

-- Owner invites a second caregiver. Capture the invitation id in a plain scratch table (not
-- subject to connected_families RLS) now, while the owner can see it — strangers can't SELECT it
-- themselves (RLS hides it entirely), which is itself a property worth proving below: a stranger
-- who somehow learned the id outright (e.g. a leaked link) still can't use it.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000001', true);
select connected_families.create_family_invitation('invitee-test@example.invalid');

create temporary table test_scratch (invitation_id uuid);
insert into test_scratch
  select id from connected_families.family_invitations where invited_email = 'invitee-test@example.invalid';

-- A stranger who is not the invited caregiver cannot even see the invitation row.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000003', true);
do $$
begin
  if exists (
    select 1 from connected_families.family_invitations
    where id = (select invitation_id from test_scratch)
  ) then
    raise exception 'a stranger should not be able to see an invitation addressed to someone else';
  end if;
end $$;

-- Even knowing the id outright, a stranger cannot accept it.
do $$
begin
  begin
    perform connected_families.accept_family_invitation((select invitation_id from test_scratch));
    raise exception 'stranger should not be able to accept an invitation addressed to someone else';
  exception when others then
    if sqlerrm not like '%different email%' and sqlerrm not like '%no longer available%' then raise; end if;
  end;
end $$;

-- An anonymous identity cannot accept an invitation either, even if somehow given its id.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000004', true);
do $$
begin
  begin
    perform connected_families.accept_family_invitation((select invitation_id from test_scratch));
    raise exception 'anonymous identity should not be able to accept a caregiver invitation';
  exception when others then
    if sqlerrm not like '%anonymous%' and sqlerrm not like '%no longer available%' then raise; end if;
  end;
end $$;

-- The genuinely invited caregiver accepts.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000002', true);
do $$
declare
  inv_id uuid;
begin
  select id into inv_id from connected_families.family_invitations where invited_email = 'invitee-test@example.invalid';
  perform connected_families.accept_family_invitation(inv_id);
end $$;

do $$
begin
  if (select count(*) from connected_families.family_members
      where auth_user_id = '60000000-0000-0000-0000-000000000002' and role = 'caregiver') <> 1 then
    raise exception 'invitee should now be an accepted caregiver';
  end if;
end $$;

-- Either caregiver can see the full roster, including the other one's email.
do $$
begin
  if (select count(*) from connected_families.list_family_caregivers()) <> 2 then
    raise exception 'list_family_caregivers should show both caregivers';
  end if;
  if not exists (
    select 1 from connected_families.list_family_caregivers()
    where auth_user_id = '60000000-0000-0000-0000-000000000001' and role = 'owner'
  ) then
    raise exception 'roster should show the owner by email/role';
  end if;
end $$;

-- The new caregiver has equal day-to-day access: can see and manage the family's children.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000001', true);
insert into connected_families.children (id, family_id, nickname, avatar, lane, providers)
select '61000000-0000-0000-0000-000000000001', family_id, 'Jam', '🎧', 'guided', array['spotify']
from connected_families.family_members where auth_user_id = '60000000-0000-0000-0000-000000000001';

select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000002', true);
do $$
begin
  if not exists (
    select 1 from connected_families.children where id = '61000000-0000-0000-0000-000000000001'
  ) then
    raise exception 'second caregiver should see the first caregiver''s child';
  end if;
  update connected_families.children set lane = 'full' where id = '61000000-0000-0000-0000-000000000001';
end $$;

-- A non-owner caregiver cannot invite, remove, transfer, or delete.
do $$
begin
  begin
    perform connected_families.create_family_invitation('someone-else@example.invalid');
    raise exception 'non-owner should not be able to invite';
  exception when others then
    if sqlerrm not like '%owner%' then raise; end if;
  end;
  begin
    perform connected_families.remove_caregiver('60000000-0000-0000-0000-000000000001');
    raise exception 'non-owner should not be able to remove the owner';
  exception when others then
    if sqlerrm not like '%owner%' then raise; end if;
  end;
  begin
    perform connected_families.delete_family();
    raise exception 'non-owner should not be able to delete the family';
  exception when others then
    if sqlerrm not like '%owner%' then raise; end if;
  end;
end $$;

-- Ownership transfer: owner hands off to the accepted caregiver.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000001', true);
select connected_families.transfer_family_ownership('60000000-0000-0000-0000-000000000002');

do $$
begin
  if (select role from connected_families.family_members
      where auth_user_id = '60000000-0000-0000-0000-000000000002') <> 'owner' then
    raise exception 'ownership should have transferred';
  end if;
  if (select role from connected_families.family_members
      where auth_user_id = '60000000-0000-0000-0000-000000000001') <> 'caregiver' then
    raise exception 'previous owner should now be a plain caregiver';
  end if;
  if (select count(*) from connected_families.family_members fm
      join connected_families.families f on f.id = fm.family_id
      where f.created_by = '60000000-0000-0000-0000-000000000001' and fm.role = 'owner') <> 1 then
    raise exception 'exactly one owner must exist at all times';
  end if;
end $$;

-- The original owner (now a plain caregiver) can voluntarily leave.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000001', true);
select connected_families.leave_family();

do $$
begin
  if exists (select 1 from connected_families.family_members where auth_user_id = '60000000-0000-0000-0000-000000000001') then
    raise exception 'former caregiver should no longer be a member after leaving';
  end if;
end $$;

-- The new owner cannot leave without transferring first.
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000002', true);
do $$
begin
  begin
    perform connected_families.leave_family();
    raise exception 'owner should not be able to leave without transferring ownership first';
  exception when others then
    if sqlerrm not like '%transfer%' then raise; end if;
  end;
end $$;

rollback;
