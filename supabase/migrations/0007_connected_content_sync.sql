-- Connected Families Phases 3/4: server-authoritative assignments and child-created data.
-- All state transitions happen through the RPCs below. The client may cache rows, but it never
-- decides which assignment is active.
set search_path = connected_families, public;

alter table connected_families.lesson_assignments
  add column if not exists eligibility_snapshot jsonb not null default
    '{"contentExists":true,"editorialApproved":true,"withdrawn":false,"laneAllows":true,"contentNotesAcknowledged":true,"appVersionCompatible":true}'::jsonb;

alter table connected_families.device_memberships
  add column if not exists platform text check (platform is null or platform in ('ios', 'android', 'web')),
  add column if not exists app_version text;

alter table connected_families.crate_entries
  add column if not exists unit_id text;

alter table connected_families.reflections
  add column if not exists collection_id text,
  add column if not exists lesson_id text;

create table if not exists connected_families.local_import_receipts (
  child_id uuid not null references connected_families.children (id) on delete cascade,
  idempotency_key text not null,
  imported_at timestamptz not null default now(),
  result jsonb not null,
  primary key (child_id, idempotency_key)
);
alter table connected_families.local_import_receipts enable row level security;
drop policy if exists local_import_receipts_select on connected_families.local_import_receipts;
create policy local_import_receipts_select on connected_families.local_import_receipts
  for select using (
    connected_families.is_family_caregiver(connected_families.caregiver_family_id_for_child(child_id))
  );
grant select on connected_families.local_import_receipts to authenticated;

create index if not exists lesson_assignments_child_queue_idx
  on connected_families.lesson_assignments (child_id, queue_position) where state = 'queued';
create index if not exists mutation_receipts_created_at_idx
  on connected_families.mutation_receipts (created_at);

-- State-changing content writes are RPC-only. The older Phase 2 policies deliberately allowed
-- caregiver table writes before these transactions existed; leaving them in place would let a
-- hand-written API request bypass eligibility checks, idempotency, and audit events.
drop policy if exists lesson_assignments_insert on connected_families.lesson_assignments;
drop policy if exists lesson_assignments_update on connected_families.lesson_assignments;
drop policy if exists crate_entries_insert on connected_families.crate_entries;
drop policy if exists crate_entries_update on connected_families.crate_entries;
drop policy if exists reflections_insert on connected_families.reflections;
drop policy if exists reflections_update on connected_families.reflections;
revoke insert, update on connected_families.lesson_assignments from authenticated;
revoke insert, update on connected_families.crate_entries from authenticated;
revoke insert, update on connected_families.reflections from authenticated;

create or replace function connected_families.protect_child_server_fields()
returns trigger
language plpgsql
set search_path = connected_families, pg_temp
as $$
begin
  if current_user not in ('postgres', 'supabase_admin') and
     (new.auto_release_next is distinct from old.auto_release_next or
      new.sync_revision is distinct from old.sync_revision) then
    raise exception 'auto release and sync revision must be changed through a server transaction';
  end if;
  return new;
end;
$$;

drop trigger if exists children_protect_server_fields on connected_families.children;
create trigger children_protect_server_fields
before update on connected_families.children
for each row execute function connected_families.protect_child_server_fields();

create or replace function connected_families.assignment_block_reason(row_ connected_families.lesson_assignments)
returns text
language plpgsql
immutable
set search_path = connected_families, pg_temp
as $$
declare
  policy_kind text := row_.destination_policy ->> 'kind';
  provider text := row_.destination_policy ->> 'provider';
  destination text := row_.destination_policy ->> 'url';
  destination_host text;
begin
  if coalesce((row_.eligibility_snapshot ->> 'contentExists')::boolean, false) = false then return 'content-missing'; end if;
  if coalesce((row_.eligibility_snapshot ->> 'withdrawn')::boolean, false) then return 'content-withdrawn'; end if;
  if coalesce((row_.eligibility_snapshot ->> 'editorialApproved')::boolean, false) = false then return 'editorial-not-approved'; end if;
  if coalesce((row_.eligibility_snapshot ->> 'laneAllows')::boolean, false) = false then return 'lane-mismatch'; end if;
  if row_.content_note_acknowledged_at is null or
     coalesce((row_.eligibility_snapshot ->> 'contentNotesAcknowledged')::boolean, false) = false then
    return 'content-notes-unacknowledged';
  end if;
  if coalesce((row_.eligibility_snapshot ->> 'appVersionCompatible')::boolean, false) = false then return 'app-version-incompatible'; end if;
  if policy_kind = 'listen-together' then return null; end if;
  if policy_kind <> 'approved-exact' then return 'destination-policy-invalid'; end if;
  if provider not in ('spotify', 'apple-music', 'youtube-music', 'youtube') then return 'destination-provider-invalid'; end if;
  if destination !~ '^https://[^/]+/' and destination !~ '^https://[^/]+$' then return 'destination-url-invalid'; end if;
  destination_host := lower(substring(destination from '^https://([^/:?#]+)'));
  if (provider = 'spotify' and destination_host <> 'open.spotify.com') or
     (provider = 'apple-music' and destination_host <> 'music.apple.com') or
     (provider = 'youtube-music' and destination_host <> 'music.youtube.com') or
     (provider = 'youtube' and destination_host <> 'www.youtube.com') then
    return 'destination-host-invalid';
  end if;
  if (provider = 'spotify' and destination !~ '^https://open\.spotify\.com/track/[^/?#]+') or
     (provider = 'apple-music' and
       (destination !~ '^https://music\.apple\.com/[^?#]+/(song|album)/' or
        (destination ~ '^https://music\.apple\.com/[^?#]+/album/' and destination !~ '[?&]i=[^&#]+'))) or
     (provider in ('youtube-music', 'youtube') and destination !~ '^https://(music|www)\.youtube\.com/watch\?[^#]*v=') then
    return 'destination-is-not-an-exact-recording';
  end if;
  if coalesce(row_.destination_policy ->> 'trackLabel', '') = '' or
     coalesce(row_.destination_policy ->> 'approvedBy', '') = '' or
     coalesce(row_.destination_policy ->> 'approvedAt', '') = '' then
    return 'destination-approval-incomplete';
  end if;
  return null;
end;
$$;

create or replace function connected_families.bump_child_revision(p_child_id uuid)
returns integer
language sql
security definer
set search_path = connected_families, pg_temp
as $$
  update connected_families.children
  set sync_revision = sync_revision + 1
  where id = p_child_id
  returning sync_revision;
$$;

create or replace function connected_families.reconcile_active_assignment_internal(
  p_child_id uuid,
  p_explicit_release_now boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare
  child_ connected_families.children;
  active_ connected_families.lesson_assignments;
  first_ connected_families.lesson_assignments;
  reason_ text;
  release_reason_ text;
begin
  select * into child_ from connected_families.children where id = p_child_id for update;
  if not found then raise exception 'unknown child'; end if;

  select * into active_ from connected_families.lesson_assignments
    where child_id = p_child_id and state = 'active' limit 1;
  if found then
    return jsonb_build_object('active', to_jsonb(active_), 'activated', null, 'blockReason', null,
      'syncRevision', child_.sync_revision);
  end if;

  if not p_explicit_release_now and not child_.auto_release_next then
    return jsonb_build_object('active', null, 'activated', null, 'blockReason', null,
      'syncRevision', child_.sync_revision);
  end if;
  if not p_explicit_release_now and
     not coalesce((select ff.auto_release_enabled from connected_families.feature_flags ff where ff.id = true), false) then
    return jsonb_build_object('active', null, 'activated', null, 'blockReason', 'auto-release-disabled',
      'syncRevision', child_.sync_revision);
  end if;

  select * into first_ from connected_families.lesson_assignments
    where child_id = p_child_id and state = 'queued'
    order by queue_position, approved_at, id limit 1 for update;
  if not found then
    return jsonb_build_object('active', null, 'activated', null, 'blockReason', null,
      'syncRevision', child_.sync_revision);
  end if;

  reason_ := connected_families.assignment_block_reason(first_);
  if reason_ is not null then
    if first_.block_reason is distinct from reason_ then
      update connected_families.lesson_assignments
        set block_reason = reason_, revision = revision + 1 where id = first_.id returning * into first_;
      child_.sync_revision := connected_families.bump_child_revision(p_child_id);
    end if;
    return jsonb_build_object('active', null, 'activated', null, 'blockReason', reason_,
      'syncRevision', child_.sync_revision);
  end if;

  release_reason_ := case when p_explicit_release_now then 'manual' else 'automatic' end;
  update connected_families.lesson_assignments
    set state = 'active', released_at = now(), release_reason = release_reason_,
        block_reason = null, revision = revision + 1
    where id = first_.id and state = 'queued' returning * into active_;
  child_.sync_revision := connected_families.bump_child_revision(p_child_id);

  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (child_.family_id, auth.uid(), release_reason_ || '_lesson_released',
      jsonb_build_object('assignment_id', active_.id, 'child_id', p_child_id));

  return jsonb_build_object('active', to_jsonb(active_), 'activated', to_jsonb(active_), 'blockReason', null,
    'syncRevision', child_.sync_revision);
end;
$$;

create or replace function connected_families.reconcile_active_assignment(
  p_child_id uuid,
  p_explicit_release_now boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare fam uuid;
begin
  fam := connected_families.caregiver_family_id_for_child(p_child_id);
  if p_explicit_release_now and not connected_families.is_family_caregiver(fam) then
    raise exception 'only a caregiver can release now';
  end if;
  if not connected_families.is_family_caregiver(fam) and
     not connected_families.is_active_device_for_child(p_child_id) then
    raise exception 'not authorized for this child';
  end if;
  return connected_families.reconcile_active_assignment_internal(p_child_id, p_explicit_release_now);
end;
$$;

create or replace function connected_families.approve_assignment(
  p_child_id uuid,
  p_collection_id text,
  p_lesson_id text,
  p_content_version text,
  p_destination_policy jsonb,
  p_eligibility_snapshot jsonb
)
returns connected_families.lesson_assignments
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare
  fam uuid;
  position_ integer;
  result_ connected_families.lesson_assignments;
  reason_ text;
begin
  fam := connected_families.caregiver_family_id_for_child(p_child_id);
  if not connected_families.is_family_caregiver(fam) then raise exception 'not authorized for this child'; end if;
  if nullif(trim(p_collection_id), '') is null or nullif(trim(p_lesson_id), '') is null or
     nullif(trim(p_content_version), '') is null then raise exception 'content reference is incomplete'; end if;

  perform 1 from connected_families.children where id = p_child_id for update;
  select coalesce(max(queue_position), -1) + 1 into position_
    from connected_families.lesson_assignments where child_id = p_child_id and state = 'queued';

  insert into connected_families.lesson_assignments
    (child_id, collection_id, lesson_id, content_version, queue_position, state,
     destination_policy, eligibility_snapshot, content_note_acknowledged_at, approved_at, approved_by)
  values
    (p_child_id, p_collection_id, p_lesson_id, p_content_version, position_, 'queued',
     case when p_destination_policy ->> 'kind' = 'approved-exact'
       then p_destination_policy || jsonb_build_object('approvedAt', now(), 'approvedBy', auth.uid()::text)
       else p_destination_policy end,
     p_eligibility_snapshot, now(), now(), auth.uid())
  returning * into result_;

  reason_ := connected_families.assignment_block_reason(result_);
  if reason_ is not null then
    update connected_families.lesson_assignments set block_reason = reason_ where id = result_.id returning * into result_;
  end if;
  perform connected_families.bump_child_revision(p_child_id);
  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'lesson_approved', jsonb_build_object('assignment_id', result_.id, 'child_id', p_child_id));
  -- Approval is a reconcile trigger. With auto-release enabled and no active lesson, the newly
  -- approved first eligible item becomes active immediately; with auto-release off this is a no-op.
  perform connected_families.reconcile_active_assignment_internal(p_child_id, false);
  return result_;
end;
$$;

create or replace function connected_families.set_auto_release_and_reconcile(
  p_child_id uuid,
  p_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare fam uuid; result_ jsonb;
begin
  fam := connected_families.caregiver_family_id_for_child(p_child_id);
  if not connected_families.is_family_caregiver(fam) then raise exception 'not authorized for this child'; end if;
  if p_enabled and not coalesce((select ff.auto_release_enabled from connected_families.feature_flags ff where ff.id = true), false) then
    raise exception 'automatic release is temporarily disabled';
  end if;
  update connected_families.children
    set auto_release_next = p_enabled, sync_revision = sync_revision + 1 where id = p_child_id;
  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'auto_release_changed', jsonb_build_object('child_id', p_child_id, 'enabled', p_enabled));
  if p_enabled then result_ := connected_families.reconcile_active_assignment_internal(p_child_id, false);
  else result_ := jsonb_build_object('active', null, 'activated', null, 'blockReason', null,
    'syncRevision', (select sync_revision from connected_families.children where id = p_child_id));
  end if;
  return result_;
end;
$$;

create or replace function connected_families.reorder_assignment(
  p_assignment_id uuid,
  p_direction integer
)
returns void
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare target_ connected_families.lesson_assignments; neighbor_ connected_families.lesson_assignments; fam uuid;
begin
  if p_direction not in (-1, 1) then raise exception 'direction must be -1 or 1'; end if;
  select * into target_ from connected_families.lesson_assignments where id = p_assignment_id for update;
  if not found or target_.state <> 'queued' then return; end if;
  fam := connected_families.caregiver_family_id_for_child(target_.child_id);
  if not connected_families.is_family_caregiver(fam) then raise exception 'not authorized for this child'; end if;
  if p_direction = -1 then
    select * into neighbor_ from connected_families.lesson_assignments
      where child_id = target_.child_id and state = 'queued' and queue_position < target_.queue_position
      order by queue_position desc limit 1 for update;
  else
    select * into neighbor_ from connected_families.lesson_assignments
      where child_id = target_.child_id and state = 'queued' and queue_position > target_.queue_position
      order by queue_position limit 1 for update;
  end if;
  if not found then return; end if;
  update connected_families.lesson_assignments set queue_position = neighbor_.queue_position, revision = revision + 1 where id = target_.id;
  update connected_families.lesson_assignments set queue_position = target_.queue_position, revision = revision + 1 where id = neighbor_.id;
  perform connected_families.bump_child_revision(target_.child_id);
end;
$$;

create or replace function connected_families.transition_assignment(
  p_assignment_id uuid,
  p_action text,
  p_continue boolean default false,
  p_replace_active boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare target_ connected_families.lesson_assignments; existing_ connected_families.lesson_assignments; fam uuid; result_ jsonb; child_id_ uuid;
begin
  select child_id into child_id_ from connected_families.lesson_assignments where id = p_assignment_id;
  if not found then raise exception 'assignment not found'; end if;
  perform 1 from connected_families.children where id = child_id_ for update;
  select * into target_ from connected_families.lesson_assignments where id = p_assignment_id for update;
  fam := connected_families.caregiver_family_id_for_child(target_.child_id);
  if not connected_families.is_family_caregiver(fam) then raise exception 'not authorized for this child'; end if;

  if p_action in ('skip', 'withdraw') and target_.state in ('queued', 'active') then
    update connected_families.lesson_assignments
      set state = case when p_action = 'skip' then 'skipped' else 'withdrawn' end,
          block_reason = null, revision = revision + 1 where id = target_.id;
  elsif p_action = 'reopen' and target_.state = 'completed' then
    select * into existing_ from connected_families.lesson_assignments
      where child_id = target_.child_id and state = 'active' limit 1 for update;
    if found and not p_replace_active then raise exception 'another assignment is active'; end if;
    if existing_.id is not null then
      update connected_families.lesson_assignments
        set state = 'queued', queue_position = -1, released_at = null, release_reason = null, revision = revision + 1
        where id = existing_.id;
    end if;
    update connected_families.lesson_assignments
      set state = 'active', completed_at = null, released_at = now(), release_reason = 'manual',
          block_reason = null, revision = revision + 1 where id = target_.id;
  else
    raise exception 'invalid assignment transition';
  end if;

  perform connected_families.bump_child_revision(target_.child_id);
  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'lesson_' || p_action, jsonb_build_object('assignment_id', target_.id, 'child_id', target_.child_id));
  if p_continue and p_action in ('skip', 'withdraw') then
    result_ := connected_families.reconcile_active_assignment_internal(target_.child_id, true);
  else
    result_ := jsonb_build_object('active', null, 'activated', null, 'blockReason', null,
      'syncRevision', (select sync_revision from connected_families.children where id = target_.child_id));
  end if;
  return result_;
end;
$$;

create or replace function connected_families.complete_assignment(
  p_assignment_id uuid,
  p_client_mutation_id text
)
returns jsonb
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare
  child_id_ uuid; membership_ connected_families.device_memberships;
  target_ connected_families.lesson_assignments; reconciliation_ jsonb; revision_ integer;
begin
  if nullif(trim(p_client_mutation_id), '') is null then raise exception 'client mutation id required'; end if;
  select child_id into child_id_ from connected_families.lesson_assignments where id = p_assignment_id;
  if child_id_ is null then raise exception 'assignment not found'; end if;
  select * into membership_ from connected_families.device_memberships
    where child_id = child_id_ and auth_user_id = auth.uid() and status = 'active' for update;
  if not found then raise exception 'active listener membership required'; end if;

  if exists (select 1 from connected_families.mutation_receipts
    where device_membership_id = membership_.id and client_mutation_id = p_client_mutation_id) then
    select * into target_ from connected_families.lesson_assignments where id = p_assignment_id;
    return jsonb_build_object('completed', case when target_.state = 'completed' then to_jsonb(target_) else null end,
      'replayed', true, 'reconciliation', null);
  end if;

  perform 1 from connected_families.children where id = child_id_ for update;
  select * into target_ from connected_families.lesson_assignments where id = p_assignment_id for update;
  if target_.state <> 'active' then raise exception 'assignment is not active'; end if;
  update connected_families.lesson_assignments
    set state = 'completed', completed_at = now(), revision = revision + 1
    where id = p_assignment_id returning * into target_;
  revision_ := connected_families.bump_child_revision(child_id_);
  reconciliation_ := connected_families.reconcile_active_assignment_internal(child_id_, false);
  insert into connected_families.mutation_receipts (device_membership_id, client_mutation_id, result_digest)
    values (membership_.id, p_client_mutation_id, encode(extensions.digest(target_.id::text || ':' || revision_::text, 'sha256'), 'hex'));
  update connected_families.device_memberships set last_seen_at = now() where id = membership_.id;
  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (membership_.family_id, auth.uid(), 'lesson_completed',
      jsonb_build_object('assignment_id', target_.id, 'child_id', child_id_));
  return jsonb_build_object('completed', to_jsonb(target_), 'replayed', false, 'reconciliation', reconciliation_);
end;
$$;

create or replace function connected_families.save_crate_entry(
  p_client_mutation_id text,
  p_payload jsonb
)
returns connected_families.crate_entries
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare membership_ connected_families.device_memberships; receipt_ connected_families.mutation_receipts; result_ connected_families.crate_entries;
begin
  select * into membership_ from connected_families.device_memberships
    where auth_user_id = auth.uid() and status = 'active' for update;
  if not found then raise exception 'active listener membership required'; end if;
  select * into receipt_ from connected_families.mutation_receipts
    where device_membership_id = membership_.id and client_mutation_id = p_client_mutation_id;
  if found then
    select * into result_ from connected_families.crate_entries where id = receipt_.result_digest::uuid;
    return result_;
  end if;
  if nullif(trim(p_payload ->> 'title'), '') is null or nullif(trim(p_payload ->> 'artist'), '') is null then
    raise exception 'crate title and artist required';
  end if;
  insert into connected_families.crate_entries
    (child_id, title, artist, track_id, unit_id, collection_id, why, moment, note,
     source_assignment_id, created_by)
  values
    (membership_.child_id, trim(p_payload ->> 'title'), trim(p_payload ->> 'artist'),
     nullif(p_payload ->> 'trackId', ''), nullif(p_payload ->> 'unitId', ''),
     nullif(p_payload ->> 'collectionId', ''),
     array(select jsonb_array_elements_text(coalesce(p_payload -> 'why', '[]'::jsonb))),
     p_payload ->> 'moment', nullif(p_payload ->> 'note', ''),
     nullif(p_payload ->> 'sourceAssignmentId', '')::uuid, auth.uid())
  returning * into result_;
  insert into connected_families.mutation_receipts (device_membership_id, client_mutation_id, result_digest)
    values (membership_.id, p_client_mutation_id, result_.id::text);
  update connected_families.device_memberships set last_seen_at = now() where id = membership_.id;
  perform connected_families.bump_child_revision(membership_.child_id);
  return result_;
end;
$$;

create or replace function connected_families.save_family_reflection(
  p_client_mutation_id text,
  p_payload jsonb
)
returns connected_families.reflections
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare membership_ connected_families.device_memberships; receipt_ connected_families.mutation_receipts; result_ connected_families.reflections;
begin
  select * into membership_ from connected_families.device_memberships
    where auth_user_id = auth.uid() and status = 'active' for update;
  if not found then raise exception 'active listener membership required'; end if;
  select * into receipt_ from connected_families.mutation_receipts
    where device_membership_id = membership_.id and client_mutation_id = p_client_mutation_id;
  if found then
    select * into result_ from connected_families.reflections where id = receipt_.result_digest::uuid;
    return result_;
  end if;
  if nullif(p_payload ->> 'lessonId', '') is null then raise exception 'lesson reference required'; end if;
  insert into connected_families.reflections
    (child_id, assignment_id, collection_id, lesson_id, feelings, body, visibility, created_by)
  values
    (membership_.child_id, nullif(p_payload ->> 'assignmentId', '')::uuid,
     nullif(p_payload ->> 'collectionId', ''), p_payload ->> 'lessonId',
     array(select jsonb_array_elements_text(coalesce(p_payload -> 'feelings', '[]'::jsonb))),
     nullif(p_payload ->> 'text', ''), 'family', auth.uid())
  returning * into result_;
  insert into connected_families.mutation_receipts (device_membership_id, client_mutation_id, result_digest)
    values (membership_.id, p_client_mutation_id, result_.id::text);
  update connected_families.device_memberships set last_seen_at = now() where id = membership_.id;
  perform connected_families.bump_child_revision(membership_.child_id);
  return result_;
end;
$$;

create or replace function connected_families.record_assignment_progress(
  p_assignment_id uuid,
  p_stage text,
  p_client_mutation_id text
)
returns connected_families.lesson_progress
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare membership_ connected_families.device_memberships; receipt_ connected_families.mutation_receipts; result_ connected_families.lesson_progress; child_id_ uuid;
begin
  if p_stage not in ('briefing', 'listen', 'notice', 'talk', 'crate') then raise exception 'unknown lesson stage'; end if;
  select child_id into child_id_ from connected_families.lesson_assignments
    where id = p_assignment_id and state in ('active', 'completed');
  if child_id_ is null then raise exception 'visible assignment required'; end if;
  select * into membership_ from connected_families.device_memberships
    where child_id = child_id_ and auth_user_id = auth.uid() and status = 'active' for update;
  if not found then raise exception 'active listener membership required'; end if;
  select * into receipt_ from connected_families.mutation_receipts
    where device_membership_id = membership_.id and client_mutation_id = p_client_mutation_id;
  if found then
    select * into result_ from connected_families.lesson_progress where id = receipt_.result_digest::uuid;
    return result_;
  end if;
  insert into connected_families.lesson_progress (assignment_id, stage, acknowledged_at, last_activity_at)
    values (p_assignment_id, p_stage, now(), now()) returning * into result_;
  insert into connected_families.mutation_receipts (device_membership_id, client_mutation_id, result_digest)
    values (membership_.id, p_client_mutation_id, result_.id::text);
  update connected_families.device_memberships set last_seen_at = now() where id = membership_.id;
  perform connected_families.bump_child_revision(child_id_);
  return result_;
end;
$$;

create or replace function connected_families.touch_device_membership(p_platform text, p_app_version text)
returns connected_families.device_memberships
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare result_ connected_families.device_memberships;
begin
  update connected_families.device_memberships
    set last_seen_at = now(), platform = p_platform, app_version = p_app_version
    where auth_user_id = auth.uid() and status = 'active' returning * into result_;
  return result_;
end;
$$;

create or replace function connected_families.unlink_this_device()
returns void
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
begin
  update connected_families.device_memberships
    set status = 'revoked', revoked_at = now()
    where auth_user_id = auth.uid() and status = 'active';
end;
$$;

create or replace function connected_families.export_connected_family()
returns jsonb
language plpgsql
stable
security definer
set search_path = connected_families, pg_temp
as $$
declare fam uuid;
begin
  select family_id into fam from connected_families.family_members where auth_user_id = auth.uid();
  if fam is null then raise exception 'caregiver family required'; end if;
  return jsonb_build_object(
    'exportedAt', now(),
    'family', (select to_jsonb(f) from connected_families.families f where f.id = fam),
    'children', coalesce((select jsonb_agg(to_jsonb(c)) from connected_families.children c where c.family_id = fam), '[]'::jsonb),
    'deviceMemberships', coalesce((select jsonb_agg(to_jsonb(d)) from connected_families.device_memberships d where d.family_id = fam), '[]'::jsonb),
    'assignments', coalesce((select jsonb_agg(to_jsonb(a)) from connected_families.lesson_assignments a join connected_families.children c on c.id = a.child_id where c.family_id = fam), '[]'::jsonb),
    'crateEntries', coalesce((select jsonb_agg(to_jsonb(e)) from connected_families.crate_entries e join connected_families.children c on c.id = e.child_id where c.family_id = fam), '[]'::jsonb),
    'reflections', coalesce((select jsonb_agg(to_jsonb(r)) from connected_families.reflections r join connected_families.children c on c.id = r.child_id where c.family_id = fam), '[]'::jsonb)
  );
end;
$$;

create or replace function connected_families.import_local_family(
  p_child_id uuid,
  p_idempotency_key text,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare
  fam uuid;
  existing_ jsonb;
  item_ jsonb;
  collection_ text;
  lesson_ text;
  imported_crate integer := 0;
  imported_reflections integer := 0;
  imported_completed integer := 0;
  result_ jsonb;
begin
  fam := connected_families.caregiver_family_id_for_child(p_child_id);
  if not connected_families.is_family_caregiver(fam) then raise exception 'not authorized for this child'; end if;
  if nullif(trim(p_idempotency_key), '') is null then raise exception 'idempotency key required'; end if;
  perform 1 from connected_families.children where id = p_child_id for update;
  select result into existing_ from connected_families.local_import_receipts
    where child_id = p_child_id and idempotency_key = p_idempotency_key;
  if existing_ is not null then return existing_ || jsonb_build_object('replayed', true); end if;

  for item_ in select value from jsonb_array_elements(coalesce(p_payload -> 'crate', '[]'::jsonb)) loop
    insert into connected_families.crate_entries
      (child_id, title, artist, track_id, unit_id, collection_id, why, moment, note, created_by, created_at)
    values
      (p_child_id, trim(item_ ->> 'title'), trim(item_ ->> 'artist'), nullif(item_ ->> 'trackId', ''),
       nullif(item_ ->> 'unitId', ''), nullif(item_ ->> 'collectionId', ''),
       array(select jsonb_array_elements_text(coalesce(item_ -> 'why', '[]'::jsonb))),
       item_ ->> 'moment', nullif(item_ ->> 'note', ''), auth.uid(),
       coalesce(nullif(item_ ->> 'addedAt', '')::timestamptz, now()));
    imported_crate := imported_crate + 1;
  end loop;

  for item_ in select value from jsonb_array_elements(coalesce(p_payload -> 'reflections', '[]'::jsonb)) loop
    insert into connected_families.reflections
      (child_id, collection_id, lesson_id, feelings, body, visibility, created_by, created_at)
    values
      (p_child_id, coalesce(nullif(item_ ->> 'collectionId', ''), 'core-v1'), item_ ->> 'lessonId',
       array(select jsonb_array_elements_text(coalesce(item_ -> 'feelings', '[]'::jsonb))),
       nullif(item_ ->> 'text', ''), 'family', auth.uid(),
       coalesce(nullif(item_ ->> 'createdAt', '')::timestamptz, now()));
    imported_reflections := imported_reflections + 1;
  end loop;

  for item_ in select value from jsonb_array_elements(coalesce(p_payload -> 'explored', '[]'::jsonb)) loop
    collection_ := split_part(item_ #>> '{}', ':', 1);
    lesson_ := substring(item_ #>> '{}' from char_length(collection_) + 2);
    if lesson_ = '' then lesson_ := collection_; collection_ := 'core-v1'; end if;
    if not exists (
      select 1 from connected_families.lesson_assignments
      where child_id = p_child_id and collection_id = collection_ and lesson_id = lesson_ and state = 'completed'
    ) then
      insert into connected_families.lesson_assignments
        (child_id, collection_id, lesson_id, content_version, queue_position, state, destination_policy,
         content_note_acknowledged_at, approved_at, approved_by, released_at, release_reason, completed_at)
      values
        (p_child_id, collection_, lesson_, 'imported', -1, 'completed', '{"kind":"listen-together"}',
         now(), now(), auth.uid(), now(), 'manual', now());
      imported_completed := imported_completed + 1;
    end if;
  end loop;

  perform connected_families.bump_child_revision(p_child_id);
  result_ := jsonb_build_object('crateEntries', imported_crate, 'reflections', imported_reflections,
    'completedLessons', imported_completed, 'replayed', false);
  insert into connected_families.local_import_receipts (child_id, idempotency_key, result)
    values (p_child_id, p_idempotency_key, result_);
  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'local_family_imported',
      jsonb_build_object('child_id', p_child_id, 'crate_entries', imported_crate,
        'reflections', imported_reflections, 'completed_lessons', imported_completed));
  return result_;
end;
$$;

revoke all on function connected_families.reconcile_active_assignment(uuid, boolean) from public;
revoke all on function connected_families.approve_assignment(uuid, text, text, text, jsonb, jsonb) from public;
revoke all on function connected_families.set_auto_release_and_reconcile(uuid, boolean) from public;
revoke all on function connected_families.reorder_assignment(uuid, integer) from public;
revoke all on function connected_families.transition_assignment(uuid, text, boolean, boolean) from public;
revoke all on function connected_families.complete_assignment(uuid, text) from public;
revoke all on function connected_families.save_crate_entry(text, jsonb) from public;
revoke all on function connected_families.save_family_reflection(text, jsonb) from public;
revoke all on function connected_families.record_assignment_progress(uuid, text, text) from public;
revoke all on function connected_families.touch_device_membership(text, text) from public;
revoke all on function connected_families.unlink_this_device() from public;
revoke all on function connected_families.export_connected_family() from public;
revoke all on function connected_families.import_local_family(uuid, text, jsonb) from public;

grant execute on function connected_families.reconcile_active_assignment(uuid, boolean) to authenticated;
grant execute on function connected_families.approve_assignment(uuid, text, text, text, jsonb, jsonb) to authenticated;
grant execute on function connected_families.set_auto_release_and_reconcile(uuid, boolean) to authenticated;
grant execute on function connected_families.reorder_assignment(uuid, integer) to authenticated;
grant execute on function connected_families.transition_assignment(uuid, text, boolean, boolean) to authenticated;
grant execute on function connected_families.complete_assignment(uuid, text) to authenticated;
grant execute on function connected_families.save_crate_entry(text, jsonb) to authenticated;
grant execute on function connected_families.save_family_reflection(text, jsonb) to authenticated;
grant execute on function connected_families.record_assignment_progress(uuid, text, text) to authenticated;
grant execute on function connected_families.touch_device_membership(text, text) to authenticated;
grant execute on function connected_families.unlink_this_device() to authenticated;
grant execute on function connected_families.export_connected_family() to authenticated;
grant execute on function connected_families.import_local_family(uuid, text, jsonb) to authenticated;
