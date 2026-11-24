-- End-to-end, rollback-only Postgres test for assignment authority and listener isolation.
-- Uses request.jwt.claim.sub exactly as PostgREST does; no service key or real account is needed.
begin;

insert into auth.users (id, email, is_anonymous, created_at, updated_at)
values
  ('10000000-0000-0000-0000-000000000001', 'cf-caregiver-test@example.invalid', false, now(), now()),
  ('10000000-0000-0000-0000-000000000002', null, true, now(), now())
on conflict (id) do nothing;

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
set local role authenticated;
select connected_families.create_family();

insert into connected_families.children (id, family_id, nickname, avatar, lane, providers)
select '20000000-0000-0000-0000-000000000001', family_id, 'Listener', '🎧', 'guided', array['spotify']
from connected_families.family_members where auth_user_id = auth.uid();
insert into connected_families.children (id, family_id, nickname, avatar, lane, providers)
select '20000000-0000-0000-0000-000000000002', family_id, 'Sibling', '📻', 'guided', array['spotify']
from connected_families.family_members where auth_user_id = auth.uid();
insert into connected_families.children (id, family_id, nickname, avatar, lane, providers)
select '20000000-0000-0000-0000-000000000003', family_id, 'Auto release', '🎵', 'guided', array['spotify']
from connected_families.family_members where auth_user_id = auth.uid();

reset role;
insert into connected_families.device_memberships
  (id, auth_user_id, family_id, child_id, device_label, status, last_seen_at)
select '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
       family_id, '20000000-0000-0000-0000-000000000001', 'Listener test device', 'active', now()
from connected_families.children where id = '20000000-0000-0000-0000-000000000001';
set local role authenticated;

select connected_families.approve_assignment(
  '20000000-0000-0000-0000-000000000001', 'core-v1', 'lesson-one', 'v1',
  '{"kind":"listen-together"}',
  '{"contentExists":true,"editorialApproved":true,"withdrawn":false,"laneAllows":true,"contentNotesAcknowledged":true,"appVersionCompatible":true}'
);
select connected_families.approve_assignment(
  '20000000-0000-0000-0000-000000000001', 'core-v1', 'lesson-two', 'v1',
  '{"kind":"listen-together"}',
  '{"contentExists":true,"editorialApproved":true,"withdrawn":false,"laneAllows":true,"contentNotesAcknowledged":true,"appVersionCompatible":true}'
);
select connected_families.approve_assignment(
  '20000000-0000-0000-0000-000000000002', 'core-v1', 'sibling-queued', 'v1',
  '{"kind":"listen-together"}',
  '{"contentExists":true,"editorialApproved":true,"withdrawn":false,"laneAllows":true,"contentNotesAcknowledged":true,"appVersionCompatible":true}'
);
select connected_families.approve_assignment(
  '20000000-0000-0000-0000-000000000001', 'core-v1', 'album-page-is-not-a-track', 'v1',
  '{"kind":"approved-exact","provider":"apple-music","url":"https://music.apple.com/us/album/example/123","trackLabel":"Example"}',
  '{"contentExists":true,"editorialApproved":true,"withdrawn":false,"laneAllows":true,"contentNotesAcknowledged":true,"appVersionCompatible":true}'
);
do $$
begin
  if (select block_reason from connected_families.lesson_assignments
      where lesson_id = 'album-page-is-not-a-track') <> 'destination-is-not-an-exact-recording' then
    raise exception 'server accepted an Apple Music album page without an exact track id';
  end if;
end $$;

-- Approval itself is a reconcile trigger when automatic release is already on.
select connected_families.set_auto_release_and_reconcile('20000000-0000-0000-0000-000000000003', true);
select connected_families.approve_assignment(
  '20000000-0000-0000-0000-000000000003', 'core-v1', 'approve-triggers-release', 'v1',
  '{"kind":"listen-together"}',
  '{"contentExists":true,"editorialApproved":true,"withdrawn":false,"laneAllows":true,"contentNotesAcknowledged":true,"appVersionCompatible":true}'
);
do $$
begin
  if (select state from connected_families.lesson_assignments
      where child_id = '20000000-0000-0000-0000-000000000003') <> 'active' then
    raise exception 'approval did not trigger automatic release';
  end if;
end $$;

select connected_families.reconcile_active_assignment('20000000-0000-0000-0000-000000000001', true);
select connected_families.set_auto_release_and_reconcile('20000000-0000-0000-0000-000000000001', true);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select connected_families.complete_assignment(
  (select id from connected_families.lesson_assignments where lesson_id = 'lesson-one'),
  'complete-lesson-one'
);
-- Replaying the same stable mutation ID is a read of the prior result, not a second transition.
select connected_families.complete_assignment(
  (select id from connected_families.lesson_assignments where lesson_id = 'lesson-one'),
  'complete-lesson-one'
);

select connected_families.save_crate_entry('crate-one',
  '{"title":"Test Song","artist":"Test Artist","why":["energy"],"moment":"weekend"}');
select connected_families.save_crate_entry('crate-one',
  '{"title":"Test Song","artist":"Test Artist","why":["energy"],"moment":"weekend"}');
select connected_families.save_family_reflection('reflection-one',
  '{"collectionId":"core-v1","lessonId":"lesson-one","feelings":["curious"],"text":"Test thought"}');
select connected_families.record_assignment_progress(
  (select id from connected_families.lesson_assignments where lesson_id = 'lesson-two'), 'briefing', 'progress-briefing');
select connected_families.record_assignment_progress(
  (select id from connected_families.lesson_assignments where lesson_id = 'lesson-two'), 'briefing', 'progress-briefing');

do $$
begin
  if (select count(*) from connected_families.lesson_assignments) <> 2 then
    raise exception 'listener did not see exactly its completed + active assignments';
  end if;
  if (select count(*) from connected_families.lesson_assignments where state = 'active') <> 1 then
    raise exception 'auto release did not produce exactly one active assignment';
  end if;
  if (select count(*) from connected_families.lesson_assignments where state = 'completed') <> 1 then
    raise exception 'completion was not idempotent';
  end if;
  if exists (select 1 from connected_families.lesson_assignments where lesson_id = 'sibling-queued') then
    raise exception 'listener could read sibling queue data';
  end if;
  if (select count(*) from connected_families.crate_entries) <> 1 then
    raise exception 'crate mutation replay created a duplicate';
  end if;
  if (select count(*) from connected_families.reflections) <> 1 then
    raise exception 'family-visible reflection was not saved';
  end if;
  if (select count(*) from connected_families.lesson_progress) <> 1 then
    raise exception 'progress mutation replay created a duplicate';
  end if;
  begin
    insert into connected_families.lesson_assignments
      (child_id, collection_id, lesson_id, content_version, queue_position, state, destination_policy)
    values ('20000000-0000-0000-0000-000000000001', 'core-v1', 'bypass', 'v1', 99, 'queued', '{"kind":"listen-together"}');
    raise exception 'listener bypassed assignment RPC';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select connected_families.import_local_family(
  '20000000-0000-0000-0000-000000000002', 'local-import-one',
  '{"crate":[{"title":"Imported Song","artist":"Imported Artist","why":["memory"],"moment":"road-trip","addedAt":"2026-01-01T00:00:00Z"}],"reflections":[{"collectionId":"core-v1","lessonId":"imported-lesson","feelings":["calm"],"text":"Imported thought","createdAt":"2026-01-01T00:00:00Z"}],"explored":["core-v1:imported-lesson"]}'
);
select connected_families.import_local_family(
  '20000000-0000-0000-0000-000000000002', 'local-import-one',
  '{"crate":[{"title":"Imported Song","artist":"Imported Artist","why":["memory"],"moment":"road-trip"}],"reflections":[],"explored":[]}'
);
do $$
begin
  if (select count(*) from connected_families.local_import_receipts where child_id = '20000000-0000-0000-0000-000000000002') <> 1 or
     (select count(*) from connected_families.crate_entries where child_id = '20000000-0000-0000-0000-000000000002') <> 1 or
     (select count(*) from connected_families.reflections where child_id = '20000000-0000-0000-0000-000000000002') <> 1 or
     (select count(*) from connected_families.lesson_assignments where child_id = '20000000-0000-0000-0000-000000000002' and state = 'completed') <> 1 then
    raise exception 'local family import was not idempotent';
  end if;
end $$;

rollback;
