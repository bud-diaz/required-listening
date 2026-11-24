-- Phase 5 rollback-only checks for monitoring privacy, kill switches, revocation and hard deletion.
begin;

insert into auth.users (id, email, is_anonymous, created_at, updated_at)
values
  ('51000000-0000-0000-0000-000000000001', 'phase5-caregiver-a@example.invalid', false, now(), now()),
  ('51000000-0000-0000-0000-000000000002', null, true, now(), now()),
  ('51000000-0000-0000-0000-000000000003', 'phase5-caregiver-b@example.invalid', false, now(), now())
on conflict (id) do nothing;

insert into connected_families.families (id, created_by) values
  ('52000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000001'),
  ('52000000-0000-0000-0000-000000000002', '51000000-0000-0000-0000-000000000003');
insert into connected_families.family_members (family_id, auth_user_id, role) values
  ('52000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000001', 'owner'),
  ('52000000-0000-0000-0000-000000000002', '51000000-0000-0000-0000-000000000003', 'owner');
insert into connected_families.children (id, family_id, nickname, avatar, lane, providers) values
  ('53000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000001', 'Private A', 'A', 'guided', array['spotify']),
  ('53000000-0000-0000-0000-000000000002', '52000000-0000-0000-0000-000000000002', 'Private B', 'B', 'guided', array['spotify']);
insert into connected_families.device_memberships
  (id, auth_user_id, family_id, child_id, device_label, status) values
  ('54000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000002',
   '52000000-0000-0000-0000-000000000001', '53000000-0000-0000-0000-000000000001', 'Phase 5 listener', 'active');

select set_config('request.jwt.claim.sub', '51000000-0000-0000-0000-000000000002', true);
set local role authenticated;
select connected_families.record_operational_event(
  'sync', 'failed', 'reflection=private words and nickname=Private A', 'ios', repeat('9', 80));
select connected_families.record_operational_event(
  'sync', 'failed', 'reflection=private words and nickname=Private A', 'ios', repeat('9', 80));

do $$
begin
  begin
    perform 1 from connected_families.operational_events;
    raise exception 'authenticated client read operational monitoring rows';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into connected_families.operational_events
      (actor_auth_user_id, actor_role, event_type, outcome, reason_code, platform, app_version)
    values (auth.uid(), 'listener', 'sync', 'failed', 'unknown', 'ios', 'test');
    raise exception 'authenticated client directly inserted an operational event';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$
begin
  if (select count(*) from connected_families.operational_events
      where actor_auth_user_id = '51000000-0000-0000-0000-000000000002') <> 1 then
    raise exception 'operational retry-storm deduplication failed';
  end if;
  if (select reason_code from connected_families.operational_events
      where actor_auth_user_id = '51000000-0000-0000-0000-000000000002') <> 'unknown' then
    raise exception 'free-form monitoring reason was persisted';
  end if;
  if length((select app_version from connected_families.operational_events
      where actor_auth_user_id = '51000000-0000-0000-0000-000000000002')) <> 32 then
    raise exception 'operational app version was not bounded';
  end if;
end $$;

-- A different caregiver cannot enumerate the first family or its children.
select set_config('request.jwt.claim.sub', '51000000-0000-0000-0000-000000000003', true);
set local role authenticated;
do $$
begin
  if exists (select 1 from connected_families.families where id = '52000000-0000-0000-0000-000000000001') or
     exists (select 1 from connected_families.children where id = '53000000-0000-0000-0000-000000000001') then
    raise exception 'cross-family read escaped RLS';
  end if;
end $$;

-- Both server kill switches reject writes, not merely hide client controls.
reset role;
update connected_families.feature_flags set pairing_enabled = false, auto_release_enabled = false where id;
select set_config('request.jwt.claim.sub', '51000000-0000-0000-0000-000000000001', true);
set local role authenticated;
do $$
begin
  begin
    perform connected_families.create_pairing_challenge('53000000-0000-0000-0000-000000000001');
    raise exception 'pairing kill switch did not block the server RPC';
  exception when others then
    if sqlerrm = 'pairing kill switch did not block the server RPC' then raise; end if;
    if sqlerrm not ilike '%pairing is temporarily disabled%' then raise; end if;
  end;
  begin
    perform connected_families.set_auto_release_and_reconcile('53000000-0000-0000-0000-000000000001', true);
    raise exception 'auto-release kill switch did not block the server RPC';
  exception when others then
    if sqlerrm = 'auto-release kill switch did not block the server RPC' then raise; end if;
    if sqlerrm not ilike '%automatic release is temporarily disabled%' then raise; end if;
  end;
end $$;

-- Revocation removes data/RPC access immediately on the next online request.
reset role;
update connected_families.feature_flags set pairing_enabled = true, auto_release_enabled = true where id;
select set_config('request.jwt.claim.sub', '51000000-0000-0000-0000-000000000001', true);
set local role authenticated;
select connected_families.revoke_device_membership('54000000-0000-0000-0000-000000000001');

select set_config('request.jwt.claim.sub', '51000000-0000-0000-0000-000000000002', true);
do $$
begin
  if exists (select 1 from connected_families.children where id = '53000000-0000-0000-0000-000000000001') then
    raise exception 'revoked listener still reads its child profile';
  end if;
  begin
    perform connected_families.save_crate_entry('revoked-write', '{"title":"No","artist":"Access","why":["test"],"moment":"never"}');
    raise exception 'revoked listener wrote child content';
  exception when others then
    if sqlerrm = 'revoked listener wrote child content' then raise; end if;
    if sqlerrm not ilike '%active listener membership required%' then raise; end if;
  end;
end $$;
select connected_families.record_operational_event('sync', 'revoked', 'revoked', 'android', '0.1.0');

-- Hard deletion cascades child data, device access, audit and operational rows.
select set_config('request.jwt.claim.sub', '51000000-0000-0000-0000-000000000001', true);
select connected_families.delete_family();
reset role;
do $$
begin
  if exists (select 1 from connected_families.families where id = '52000000-0000-0000-0000-000000000001') or
     exists (select 1 from connected_families.children where family_id = '52000000-0000-0000-0000-000000000001') or
     exists (select 1 from connected_families.device_memberships where family_id = '52000000-0000-0000-0000-000000000001') or
     exists (select 1 from connected_families.operational_events where family_id = '52000000-0000-0000-0000-000000000001') then
    raise exception 'hard deletion left connected-family rows behind';
  end if;
end $$;

rollback;
