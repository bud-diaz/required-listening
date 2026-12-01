-- Rollback-only Postgres test for Phase 9: caregiver-curated music collections shared with one
-- connected child, cross-family/cross-sibling isolation, the per-child sharing toggle, the
-- cross-family id-collision guard, and the feature kill switch.
begin;

insert into auth.users (id, email, is_anonymous, created_at, updated_at)
values
  ('90000000-0000-0000-0000-000000000001', 'cf-caregiver-a@example.invalid', false, now(), now()),
  ('90000000-0000-0000-0000-000000000002', 'cf-caregiver-b@example.invalid', false, now(), now()),
  ('90000000-0000-0000-0000-000000000003', null, true, now(), now()),
  ('90000000-0000-0000-0000-000000000004', null, true, now(), now()),
  ('90000000-0000-0000-0000-000000000005', null, true, now(), now())
on conflict (id) do nothing;

-- Family A: caregiver + two children (siblings).
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000001', true);
set local role authenticated;
select connected_families.create_family();

insert into connected_families.children (id, family_id, nickname, avatar, lane, providers)
select '91000000-0000-0000-0000-000000000001', family_id, 'Kid One', '🎧', 'guided', array['spotify']
from connected_families.family_members where auth_user_id = auth.uid();
insert into connected_families.children (id, family_id, nickname, avatar, lane, providers)
select '91000000-0000-0000-0000-000000000002', family_id, 'Kid Two', '📻', 'guided', array['spotify']
from connected_families.family_members where auth_user_id = auth.uid();

-- Family B: a stranger caregiver with their own child, to prove cross-family isolation.
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000002', true);
select connected_families.create_family();
insert into connected_families.children (id, family_id, nickname, avatar, lane, providers)
select '91000000-0000-0000-0000-000000000003', family_id, 'Kid Three', '🎵', 'guided', array['spotify']
from connected_families.family_members where auth_user_id = auth.uid();

-- Listener devices, inserted directly as table owner (bypasses pairing RPCs, matching the
-- existing connected_content_transactions.sql convention).
reset role;
insert into connected_families.device_memberships
  (id, auth_user_id, family_id, child_id, device_label, status, last_seen_at)
select '92000000-0000-0000-0000-000000000001', '90000000-0000-0000-0000-000000000003',
       family_id, '91000000-0000-0000-0000-000000000001', 'Kid One device', 'active', now()
from connected_families.children where id = '91000000-0000-0000-0000-000000000001';
insert into connected_families.device_memberships
  (id, auth_user_id, family_id, child_id, device_label, status, last_seen_at)
select '92000000-0000-0000-0000-000000000002', '90000000-0000-0000-0000-000000000004',
       family_id, '91000000-0000-0000-0000-000000000002', 'Kid Two device', 'active', now()
from connected_families.children where id = '91000000-0000-0000-0000-000000000002';
insert into connected_families.device_memberships
  (id, auth_user_id, family_id, child_id, device_label, status, last_seen_at)
select '92000000-0000-0000-0000-000000000003', '90000000-0000-0000-0000-000000000005',
       family_id, '91000000-0000-0000-0000-000000000003', 'Kid Three device', 'active', now()
from connected_families.children where id = '91000000-0000-0000-0000-000000000003';
set local role authenticated;

-- Caregiver A shares a collection with Kid One.
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000001', true);
select connected_families.save_shared_music_collection(
  '91000000-0000-0000-0000-000000000001', 'collection:test-shared-1', 'Car Rides', 'signal',
  '[{"entityType":"track","catalogId":"track:core-v1:x","trackVersionId":"version:core-v1:x:clean:studio:original:audio","title":"Love Sosa","artist":"Chief Keef","monogram":"CK"}]'::jsonb
);

do $$
begin
  if (select revision from connected_families.shared_music_collections where id = 'collection:test-shared-1') <> 0 then
    raise exception 'a brand new shared collection should start at revision 0';
  end if;
end $$;

-- Kid One's own listener device can see it.
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000003', true);
do $$
begin
  if not exists (select 1 from connected_families.shared_music_collections where id = 'collection:test-shared-1') then
    raise exception 'the child it was shared with should see the collection';
  end if;
end $$;

-- Kid Two (sibling) cannot see it.
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000004', true);
do $$
begin
  if exists (select 1 from connected_families.shared_music_collections where id = 'collection:test-shared-1') then
    raise exception 'a sibling who was not shared with should not see the collection';
  end if;
end $$;

-- Family B's listener (Kid Three) cannot see it either.
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000005', true);
do $$
begin
  if exists (select 1 from connected_families.shared_music_collections where id = 'collection:test-shared-1') then
    raise exception 'a different family''s listener should not see the collection';
  end if;
end $$;

-- Family B's caregiver cannot see or manage it, and cannot steal its id for their own child.
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000002', true);
do $$
begin
  if exists (select 1 from connected_families.shared_music_collections where id = 'collection:test-shared-1') then
    raise exception 'a different family''s caregiver should not see the collection';
  end if;
  begin
    perform connected_families.unshare_music_collection('collection:test-shared-1');
    raise exception 'a different family''s caregiver should not be able to unshare the collection';
  exception when others then
    if sqlerrm not like '%not authorized%' then raise; end if;
  end;
  begin
    perform connected_families.save_shared_music_collection(
      '91000000-0000-0000-0000-000000000003', 'collection:test-shared-1', 'Hijacked', 'sun', '[]'::jsonb
    );
    raise exception 'a stranger should not be able to take over another family''s collection id';
  exception when others then
    if sqlerrm not like '%not available%' then raise; end if;
  end;
  begin
    perform connected_families.set_child_music_library_sharing('91000000-0000-0000-0000-000000000001', false);
    raise exception 'a different family''s caregiver should not control another family''s child';
  exception when others then
    if sqlerrm not like '%not authorized%' then raise; end if;
  end;
end $$;

-- Caregiver A turns sharing off for Kid One: the collection still exists for caregiver management,
-- but Kid One's own device no longer sees it.
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000001', true);
select connected_families.set_child_music_library_sharing('91000000-0000-0000-0000-000000000001', false);

select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000003', true);
do $$
begin
  if exists (select 1 from connected_families.shared_music_collections where id = 'collection:test-shared-1') then
    raise exception 'turning off sharing for a child should hide collections from their own device';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000001', true);
do $$
begin
  if not exists (select 1 from connected_families.shared_music_collections where id = 'collection:test-shared-1') then
    raise exception 'turning off sharing should not hide the collection from the caregiver';
  end if;
end $$;

-- Turn sharing back on and confirm the device regains access.
select connected_families.set_child_music_library_sharing('91000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000003', true);
do $$
begin
  if not exists (select 1 from connected_families.shared_music_collections where id = 'collection:test-shared-1') then
    raise exception 'turning sharing back on should restore the device''s access';
  end if;
end $$;

-- Re-saving the same collection id updates it in place and bumps its revision (re-targeting it to
-- the sibling is allowed because it's still the same family).
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000001', true);
select connected_families.save_shared_music_collection(
  '91000000-0000-0000-0000-000000000002', 'collection:test-shared-1', 'Family Favorites', 'waves', '[]'::jsonb
);
do $$
begin
  if (select name from connected_families.shared_music_collections where id = 'collection:test-shared-1') <> 'Family Favorites' then
    raise exception 'saving again should update the name in place';
  end if;
  if (select revision from connected_families.shared_music_collections where id = 'collection:test-shared-1') <> 1 then
    raise exception 'saving again should bump the revision';
  end if;
  if (select child_id from connected_families.shared_music_collections where id = 'collection:test-shared-1')
    <> '91000000-0000-0000-0000-000000000002' then
    raise exception 'saving again should be able to re-target the same collection to a sibling';
  end if;
end $$;

-- Validation: unknown artwork key and an oversized item list are both rejected.
do $$
begin
  begin
    perform connected_families.save_shared_music_collection(
      '91000000-0000-0000-0000-000000000001', 'collection:test-invalid', 'Nope', 'rainbow', '[]'::jsonb
    );
    raise exception 'an unknown artwork key should be rejected';
  exception when others then
    if sqlerrm not like '%artwork key%' then raise; end if;
  end;
  begin
    perform connected_families.save_shared_music_collection(
      '91000000-0000-0000-0000-000000000001', 'collection:test-too-big', 'Too Big', 'signal',
      (select jsonb_agg(jsonb_build_object(
        'entityType', 'artist', 'catalogId', g::text, 'trackVersionId', null,
        'title', 'x', 'artist', 'y', 'monogram', null
      )) from generate_series(1, 301) g)
    );
    raise exception 'an oversized item list should be rejected';
  exception when others then
    if sqlerrm not like '%too many items%' then raise; end if;
  end;
end $$;

-- Unsharing soft-deletes: the listener loses access, the caregiver still sees the row.
select connected_families.unshare_music_collection('collection:test-shared-1');
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000004', true);
do $$
begin
  if exists (select 1 from connected_families.shared_music_collections where id = 'collection:test-shared-1') then
    raise exception 'an unshared collection should no longer be visible to its child''s device';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000001', true);
do $$
begin
  if not exists (
    select 1 from connected_families.shared_music_collections
    where id = 'collection:test-shared-1' and deleted_at is not null
  ) then
    raise exception 'unsharing should soft-delete, not hide the row from the caregiver';
  end if;
end $$;

-- The server-side kill switch blocks new sharing entirely.
reset role;
update connected_families.feature_flags set shared_library_enabled = false where id = true;
set local role authenticated;
do $$
begin
  begin
    perform connected_families.save_shared_music_collection(
      '91000000-0000-0000-0000-000000000001', 'collection:test-killswitch', 'Blocked', 'signal', '[]'::jsonb
    );
    raise exception 'sharing should be blocked while the kill switch is off';
  exception when others then
    if sqlerrm not like '%temporarily disabled%' then raise; end if;
  end;
end $$;

rollback;
