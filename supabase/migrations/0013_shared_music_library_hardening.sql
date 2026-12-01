-- Streaming Redesign Phase 10 hardening: a local collection may be shared independently with
-- multiple children, writes use optimistic revisions, listener visibility obeys the feature kill
-- switch, and the server validates the flat item snapshots instead of trusting client JSON.
set search_path = connected_families, public;

alter table connected_families.shared_music_collections
  drop constraint if exists shared_music_collections_pkey;
alter table connected_families.shared_music_collections
  add primary key (child_id, id);

create or replace function connected_families.is_valid_shared_music_item(item_ jsonb)
returns boolean
language sql
immutable
set search_path = pg_catalog
as $$
  select jsonb_typeof(item_) = 'object'
    and item_ ?& array['entityType', 'catalogId', 'trackVersionId', 'title', 'artist', 'monogram']
    and item_ - array['entityType', 'catalogId', 'trackVersionId', 'title', 'artist', 'monogram'] = '{}'::jsonb
    and item_->>'entityType' in ('artist', 'track', 'release')
    and jsonb_typeof(item_->'catalogId') = 'string'
    and char_length(item_->>'catalogId') between 1 and 200
    and jsonb_typeof(item_->'title') = 'string'
    and char_length(item_->>'title') between 1 and 300
    and jsonb_typeof(item_->'artist') = 'string'
    and char_length(item_->>'artist') <= 300
    and (
      (item_->>'entityType' = 'track'
        and jsonb_typeof(item_->'trackVersionId') = 'string'
        and char_length(item_->>'trackVersionId') between 1 and 240)
      or
      (item_->>'entityType' <> 'track' and item_->'trackVersionId' = 'null'::jsonb)
    )
    and (
      item_->'monogram' = 'null'::jsonb
      or (jsonb_typeof(item_->'monogram') = 'string' and char_length(item_->>'monogram') between 1 and 3)
    );
$$;

drop policy if exists shared_music_collections_select
  on connected_families.shared_music_collections;
create policy shared_music_collections_select on connected_families.shared_music_collections
  for select using (
    connected_families.is_family_caregiver(connected_families.caregiver_family_id_for_child(child_id))
    or (
      deleted_at is null
      and connected_families.is_active_device_for_child(child_id)
      and coalesce(
        (select c.share_music_library from connected_families.children c where c.id = child_id),
        false
      )
      and coalesce(
        (select ff.shared_library_enabled from connected_families.feature_flags ff where ff.id = true),
        false
      )
    )
  );

drop function if exists connected_families.save_shared_music_collection(uuid, text, text, text, jsonb);
create or replace function connected_families.save_shared_music_collection(
  p_child_id uuid,
  p_collection_id text,
  p_name text,
  p_artwork_key text,
  p_items jsonb,
  p_expected_revision integer default null
)
returns connected_families.shared_music_collections
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare
  fam uuid;
  existing_ connected_families.shared_music_collections;
  result_ connected_families.shared_music_collections;
  items_ jsonb := coalesce(p_items, '[]'::jsonb);
begin
  if not coalesce((select ff.shared_library_enabled from connected_families.feature_flags ff where ff.id = true), false) then
    raise exception 'sharing collections is temporarily disabled';
  end if;
  fam := connected_families.caregiver_family_id_for_child(p_child_id);
  if not connected_families.is_family_caregiver(fam) then raise exception 'not authorized for this child'; end if;
  if nullif(trim(p_collection_id), '') is null or char_length(p_collection_id) > 200 then
    raise exception 'invalid collection id';
  end if;
  if nullif(trim(p_name), '') is null or char_length(trim(p_name)) > 60 then raise exception 'invalid collection name'; end if;
  if p_artwork_key not in ('signal', 'grid', 'sun', 'waves') then raise exception 'unknown artwork key'; end if;
  if jsonb_typeof(items_) <> 'array' then raise exception 'items must be a json array'; end if;
  if jsonb_array_length(items_) > 300 then raise exception 'too many items in a shared collection'; end if;
  if octet_length(items_::text) > 262144 then raise exception 'shared collection payload is too large'; end if;
  if exists (select 1 from jsonb_array_elements(items_) item where not connected_families.is_valid_shared_music_item(item)) then
    raise exception 'invalid shared music item';
  end if;

  select * into existing_
  from connected_families.shared_music_collections
  where child_id = p_child_id and id = p_collection_id
  for update;

  if found and existing_.deleted_at is null then
    -- An exact retry is a no-op, so a response lost in transit can be replayed safely.
    if existing_.name = trim(p_name) and existing_.artwork_key = p_artwork_key and existing_.items = items_ then
      return existing_;
    end if;
    if p_expected_revision is null or p_expected_revision <> existing_.revision then
      raise exception 'stale shared collection revision';
    end if;
    update connected_families.shared_music_collections
      set name = trim(p_name), artwork_key = p_artwork_key, items = items_,
          revision = revision + 1, updated_at = now()
      where child_id = p_child_id and id = p_collection_id
      returning * into result_;
  elsif found then
    if p_expected_revision is not null then raise exception 'stale shared collection revision'; end if;
    update connected_families.shared_music_collections
      set name = trim(p_name), artwork_key = p_artwork_key, items = items_, created_by = auth.uid(),
          revision = revision + 1, deleted_at = null, updated_at = now()
      where child_id = p_child_id and id = p_collection_id
      returning * into result_;
  else
    if p_expected_revision is not null then raise exception 'stale shared collection revision'; end if;
    insert into connected_families.shared_music_collections
      (id, child_id, name, artwork_key, items, created_by)
    values (p_collection_id, p_child_id, trim(p_name), p_artwork_key, items_, auth.uid())
    returning * into result_;
  end if;

  perform connected_families.bump_child_revision(p_child_id);
  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'music_collection_shared',
      jsonb_build_object('child_id', p_child_id, 'collection_id', p_collection_id,
        'item_count', jsonb_array_length(items_), 'revision', result_.revision));
  return result_;
end;
$$;

drop function if exists connected_families.unshare_music_collection(text);
create or replace function connected_families.unshare_music_collection(
  p_child_id uuid,
  p_collection_id text,
  p_expected_revision integer
)
returns void
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare
  row_ connected_families.shared_music_collections;
  fam uuid;
begin
  fam := connected_families.caregiver_family_id_for_child(p_child_id);
  if not connected_families.is_family_caregiver(fam) then raise exception 'not authorized for this child'; end if;
  select * into row_ from connected_families.shared_music_collections
    where child_id = p_child_id and id = p_collection_id for update;
  if not found or row_.deleted_at is not null then return; end if;
  if p_expected_revision <> row_.revision then raise exception 'stale shared collection revision'; end if;
  update connected_families.shared_music_collections
    set deleted_at = now(), revision = revision + 1, updated_at = now()
    where child_id = p_child_id and id = p_collection_id;
  perform connected_families.bump_child_revision(p_child_id);
  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'music_collection_unshared',
      jsonb_build_object('child_id', p_child_id, 'collection_id', p_collection_id));
end;
$$;

-- Compatibility for an already-installed Phase 9 client. It is safe while that local collection
-- has one active child target; once it has multiple targets the old request is ambiguous and fails
-- closed with an upgrade prompt instead of unsharing the wrong child.
create or replace function connected_families.unshare_music_collection(p_collection_id text)
returns void
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare
  row_ connected_families.shared_music_collections;
  matches_ integer;
  child_id_ uuid;
begin
  select count(*), min(child_id::text)::uuid
    into matches_, child_id_
  from connected_families.shared_music_collections s
  where s.id = p_collection_id
    and s.deleted_at is null
    and connected_families.is_family_caregiver(connected_families.caregiver_family_id_for_child(s.child_id));
  if matches_ = 0 then return; end if;
  if matches_ > 1 then raise exception 'update the app to choose which child to stop sharing with'; end if;
  select * into row_ from connected_families.shared_music_collections
    where child_id = child_id_ and id = p_collection_id;
  perform connected_families.unshare_music_collection(child_id_, p_collection_id, row_.revision);
end;
$$;

revoke all on function connected_families.is_valid_shared_music_item(jsonb) from public;
revoke all on function connected_families.save_shared_music_collection(uuid, text, text, text, jsonb, integer) from public;
revoke all on function connected_families.unshare_music_collection(uuid, text, integer) from public;
revoke all on function connected_families.unshare_music_collection(text) from public;
grant execute on function connected_families.save_shared_music_collection(uuid, text, text, text, jsonb, integer) to authenticated;
grant execute on function connected_families.unshare_music_collection(uuid, text, integer) to authenticated;
grant execute on function connected_families.unshare_music_collection(text) to authenticated;
