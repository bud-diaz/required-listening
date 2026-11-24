-- Transactional RPCs. Creating a child, or changing lane/providers/auto_release, goes through
-- plain RLS-protected table access instead (see migration 0003) — these functions exist only
-- for the operations the plan calls out as needing security-definer treatment: pairing,
-- device revocation, and family creation/deletion.
set search_path = connected_families, public;

create extension if not exists pgcrypto with schema extensions;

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
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  select family_id into existing_family_id
  from connected_families.family_members
  where auth_user_id = auth.uid();

  if existing_family_id is not null then
    select * into result from connected_families.families where id = existing_family_id;
    return result;
  end if;

  insert into connected_families.families (created_by) values (auth.uid()) returning * into result;
  insert into connected_families.family_members (family_id, auth_user_id, role)
    values (result.id, auth.uid(), 'caregiver');
  return result;
end;
$$;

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
  if fam is null then
    raise exception 'no family to delete';
  end if;
  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'family_deleted', '{}'::jsonb);
  -- Immediate hard delete (docs/CONNECTED_FAMILIES_PHASE0.md retention decision). Cascades
  -- remove children, device_memberships, pairing_challenges, assignments, crate, reflections.
  delete from connected_families.families where id = fam;
end;
$$;

create or replace function connected_families.generate_pairing_code()
returns text
language sql
volatile
as $$
  select string_agg(
    substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', (get_byte(extensions.gen_random_bytes(1), 0) % 32) + 1, 1),
    ''
  )
  from generate_series(1, 6);
$$;

create or replace function connected_families.generate_confirmation_phrase()
returns text
language sql
volatile
as $$
  with words(w) as (
    values ('harbor'), ('maple'), ('cedar'), ('violet'), ('ember'), ('quartz'), ('willow'), ('ridge'),
           ('coral'), ('summit'), ('brook'), ('linen'), ('orchid'), ('granite'), ('meadow'), ('canyon')
  )
  select (array_agg(w order by random()))[1] || '-' || (array_agg(w order by random()))[2] from words;
$$;

-- Returns the raw code exactly once; only its hash is stored. The caregiver's client shows this
-- (plus a QR payload) and must treat the response as non-retrievable afterward.
create or replace function connected_families.create_pairing_challenge(p_child_id uuid)
returns table (id uuid, code text, confirmation_phrase text, expires_at timestamptz)
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  v_code text := connected_families.generate_pairing_code();
  v_phrase text := connected_families.generate_confirmation_phrase();
  v_expires timestamptz := now() + interval '10 minutes';
  v_id uuid;
begin
  if not coalesce((select ff.pairing_enabled from connected_families.feature_flags ff where ff.id = true), false) then
    raise exception 'pairing is temporarily disabled';
  end if;
  if not connected_families.is_family_caregiver(connected_families.caregiver_family_id_for_child(p_child_id)) then
    raise exception 'not authorized for this child';
  end if;

  -- Invalidate any still-open challenge for this child first (plan: "invalidated when the
  -- caregiver... creates a replacement"), which also caps how many can pile up per child.
  update connected_families.pairing_challenges
    set status = 'cancelled'
    where child_id = p_child_id and status in ('pending', 'claimed');

  insert into connected_families.pairing_challenges (child_id, code_hash, confirmation_phrase, expires_at)
    values (p_child_id, encode(extensions.digest(v_code, 'sha256'), 'hex'), v_phrase, v_expires)
    returning connected_families.pairing_challenges.id into v_id;

  return query select v_id, v_code, v_phrase, v_expires;
end;
$$;

create or replace function connected_families.claim_pairing_challenge(p_challenge_id uuid, p_code text)
returns table (ok boolean, reason text, confirmation_phrase text)
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  row_ record;
begin
  if not coalesce((select ff.pairing_enabled from connected_families.feature_flags ff where ff.id = true), false) then
    raise exception 'pairing is temporarily disabled';
  end if;
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  select * into row_ from connected_families.pairing_challenges where id = p_challenge_id for update;
  if not found then
    return query select false, 'not-found'::text, null::text;
    return;
  end if;

  if row_.expires_at <= now() then
    update connected_families.pairing_challenges set status = 'expired' where id = p_challenge_id;
    return query select false, 'expired'::text, null::text;
    return;
  end if;

  if row_.status <> 'pending' then
    return query select false, 'already-claimed'::text, null::text;
    return;
  end if;

  if row_.attempts >= 5 then
    return query select false, 'rate-limited'::text, null::text;
    return;
  end if;

  if encode(extensions.digest(p_code, 'sha256'), 'hex') <> row_.code_hash then
    update connected_families.pairing_challenges set attempts = attempts + 1 where id = p_challenge_id;
    return query select false, 'wrong-code'::text, null::text;
    return;
  end if;

  update connected_families.pairing_challenges
    set attempts = attempts + 1, status = 'claimed', claimed_by_auth_user_id = auth.uid(), claimed_at = now()
    where id = p_challenge_id;
  return query select true, null::text, row_.confirmation_phrase;
end;
$$;

create or replace function connected_families.approve_pairing_challenge(p_challenge_id uuid, p_device_label text)
returns connected_families.device_memberships
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  row_ connected_families.pairing_challenges;
  fam uuid;
  result connected_families.device_memberships;
begin
  if not coalesce((select ff.pairing_enabled from connected_families.feature_flags ff where ff.id = true), false) then
    raise exception 'pairing is temporarily disabled';
  end if;
  select * into row_ from connected_families.pairing_challenges where id = p_challenge_id for update;
  if not found or row_.status <> 'claimed' or row_.claimed_by_auth_user_id is null then
    raise exception 'challenge is not in a claimable-approved state';
  end if;

  fam := connected_families.caregiver_family_id_for_child(row_.child_id);
  if not connected_families.is_family_caregiver(fam) then
    raise exception 'not authorized for this child';
  end if;

  update connected_families.pairing_challenges
    set status = 'approved', approved_at = now()
    where id = p_challenge_id;

  insert into connected_families.device_memberships
      (auth_user_id, family_id, child_id, device_label, status, last_seen_at)
    values (row_.claimed_by_auth_user_id, fam, row_.child_id, p_device_label, 'active', now())
    returning * into result;

  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'device_paired', jsonb_build_object('device_membership_id', result.id));

  return result;
end;
$$;

create or replace function connected_families.reject_pairing_challenge(p_challenge_id uuid)
returns void
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  fam uuid;
begin
  select connected_families.caregiver_family_id_for_child(child_id) into fam
    from connected_families.pairing_challenges where id = p_challenge_id;
  if not connected_families.is_family_caregiver(fam) then
    raise exception 'not authorized for this child';
  end if;
  update connected_families.pairing_challenges set status = 'rejected' where id = p_challenge_id;
end;
$$;

create or replace function connected_families.cancel_pairing_challenge(p_challenge_id uuid)
returns void
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  fam uuid;
begin
  select connected_families.caregiver_family_id_for_child(child_id) into fam
    from connected_families.pairing_challenges where id = p_challenge_id;
  if not connected_families.is_family_caregiver(fam) then
    raise exception 'not authorized for this child';
  end if;
  update connected_families.pairing_challenges
    set status = 'cancelled' where id = p_challenge_id and status = 'pending';
end;
$$;

create or replace function connected_families.revoke_device_membership(p_membership_id uuid)
returns void
language plpgsql
security definer
set search_path = connected_families, extensions, pg_temp
as $$
declare
  fam uuid;
begin
  select family_id into fam from connected_families.device_memberships where id = p_membership_id;
  if not connected_families.is_family_caregiver(fam) then
    raise exception 'not authorized for this device';
  end if;
  update connected_families.device_memberships
    set status = 'revoked', revoked_at = now()
    where id = p_membership_id and status <> 'revoked';
  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'device_revoked', jsonb_build_object('device_membership_id', p_membership_id));
end;
$$;

-- Not scheduled yet (no pg_cron in this instance) — callable manually or wired to a cron job
-- later. Safe to run anytime; only touches rows that are already functionally dead.
create or replace function connected_families.cleanup_expired_pairing_challenges()
returns integer
language sql
security definer
set search_path = connected_families, pg_temp
as $$
  with updated as (
    update connected_families.pairing_challenges
      set status = 'expired'
      where status in ('pending', 'claimed') and expires_at < now()
      returning 1
  )
  select count(*)::integer from updated;
$$;

revoke all on function connected_families.create_family() from public;
revoke all on function connected_families.delete_family() from public;
revoke all on function connected_families.create_pairing_challenge(uuid) from public;
revoke all on function connected_families.claim_pairing_challenge(uuid, text) from public;
revoke all on function connected_families.approve_pairing_challenge(uuid, text) from public;
revoke all on function connected_families.reject_pairing_challenge(uuid) from public;
revoke all on function connected_families.cancel_pairing_challenge(uuid) from public;
revoke all on function connected_families.revoke_device_membership(uuid) from public;
revoke all on function connected_families.cleanup_expired_pairing_challenges() from public;

grant execute on function connected_families.create_family() to authenticated;
grant execute on function connected_families.delete_family() to authenticated;
grant execute on function connected_families.create_pairing_challenge(uuid) to authenticated;
grant execute on function connected_families.claim_pairing_challenge(uuid, text) to authenticated;
grant execute on function connected_families.approve_pairing_challenge(uuid, text) to authenticated;
grant execute on function connected_families.reject_pairing_challenge(uuid) to authenticated;
grant execute on function connected_families.cancel_pairing_challenge(uuid) to authenticated;
grant execute on function connected_families.revoke_device_membership(uuid) to authenticated;
-- cleanup_expired_pairing_challenges stays service-role-only (ops/cron caller, not the app).
