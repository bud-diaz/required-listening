-- Streaming Redesign Phase 9: caregiver-curated music collections shared with one connected
-- child, visible to that child's listener device only while the caregiver keeps sharing turned
-- on for them. Mirrors the post-0007 standard: RPC-only writes, no direct insert/update/delete
-- grant, mutation receipts are unnecessary here because every write is caregiver-authored on an
-- online admin screen (same shape as approve_assignment/set_auto_release_and_reconcile, not the
-- listener-device/offline-outbox shape of save_crate_entry).
--
-- Deliberately out of scope: listening history. No part of this app currently produces a real
-- observable listening event (Phase 8 kept playback an external hyperlink handoff with no
-- completion signal, and the Phase 3 development mock is dev-only) — there is nothing honest to
-- sync yet. A future phase adds a listening_history table once a real source exists.
set search_path = connected_families, public;

alter table connected_families.feature_flags
  add column if not exists shared_library_enabled boolean not null default true;

alter table connected_families.children
  add column if not exists share_music_library boolean not null default true;

create table if not exists connected_families.shared_music_collections (
  -- The client's own stable local collection id (e.g. "collection:abc123"). Using it as the
  -- primary key makes sharing/updating idempotent without a mutation-receipt table.
  id text primary key,
  child_id uuid not null references connected_families.children (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  artwork_key text not null check (artwork_key in ('signal', 'grid', 'sun', 'waves')),
  -- Ordered array of flat display snapshots: {entityType, catalogId, trackVersionId, title,
  -- artist, monogram}. Never the full local SavedMusicItem (no addedAt/unavailableAt bookkeeping,
  -- no re-derivable educationalReferences) — only what the listener needs to render the row.
  items jsonb not null default '[]'::jsonb,
  created_by uuid not null references auth.users (id),
  revision integer not null default 0,
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists shared_music_collections_child_id_idx
  on connected_families.shared_music_collections (child_id);

alter table connected_families.shared_music_collections enable row level security;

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
    )
  );
-- No insert/update/delete policy: every write goes through the RPCs below.

grant select on connected_families.shared_music_collections to authenticated;

create or replace function connected_families.save_shared_music_collection(
  p_child_id uuid,
  p_collection_id text,
  p_name text,
  p_artwork_key text,
  p_items jsonb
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
begin
  if not coalesce((select ff.shared_library_enabled from connected_families.feature_flags ff where ff.id = true), false) then
    raise exception 'sharing collections is temporarily disabled';
  end if;
  fam := connected_families.caregiver_family_id_for_child(p_child_id);
  if not connected_families.is_family_caregiver(fam) then raise exception 'not authorized for this child'; end if;
  if nullif(trim(p_collection_id), '') is null then raise exception 'collection id required'; end if;
  if nullif(trim(p_name), '') is null then raise exception 'collection name required'; end if;
  if p_artwork_key not in ('signal', 'grid', 'sun', 'waves') then raise exception 'unknown artwork key'; end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then raise exception 'items must be a json array'; end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 300 then raise exception 'too many items in a shared collection'; end if;

  select * into existing_ from connected_families.shared_music_collections where id = p_collection_id for update;
  if found and connected_families.caregiver_family_id_for_child(existing_.child_id) <> fam then
    -- A client-generated id colliding across families should never let one family's caregiver
    -- overwrite another family's row.
    raise exception 'collection id is not available';
  end if;

  insert into connected_families.shared_music_collections
    (id, child_id, name, artwork_key, items, created_by)
  values
    (p_collection_id, p_child_id, trim(p_name), p_artwork_key, coalesce(p_items, '[]'::jsonb), auth.uid())
  on conflict (id) do update set
    child_id = excluded.child_id,
    name = excluded.name,
    artwork_key = excluded.artwork_key,
    items = excluded.items,
    revision = connected_families.shared_music_collections.revision + 1,
    updated_at = now(),
    deleted_at = null
  returning * into result_;

  perform connected_families.bump_child_revision(p_child_id);
  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'music_collection_shared',
      jsonb_build_object('child_id', p_child_id, 'collection_id', p_collection_id,
        'item_count', jsonb_array_length(coalesce(p_items, '[]'::jsonb))));
  return result_;
end;
$$;

create or replace function connected_families.unshare_music_collection(p_collection_id text)
returns void
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare
  row_ connected_families.shared_music_collections;
  fam uuid;
begin
  select * into row_ from connected_families.shared_music_collections where id = p_collection_id for update;
  if not found then return; end if;
  fam := connected_families.caregiver_family_id_for_child(row_.child_id);
  if not connected_families.is_family_caregiver(fam) then raise exception 'not authorized for this child'; end if;
  update connected_families.shared_music_collections
    set deleted_at = now(), revision = revision + 1, updated_at = now()
    where id = p_collection_id;
  perform connected_families.bump_child_revision(row_.child_id);
  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'music_collection_unshared',
      jsonb_build_object('child_id', row_.child_id, 'collection_id', p_collection_id));
end;
$$;

create or replace function connected_families.set_child_music_library_sharing(
  p_child_id uuid,
  p_enabled boolean
)
returns connected_families.children
language plpgsql
security definer
set search_path = connected_families, pg_temp
as $$
declare fam uuid; result_ connected_families.children;
begin
  fam := connected_families.caregiver_family_id_for_child(p_child_id);
  if not connected_families.is_family_caregiver(fam) then raise exception 'not authorized for this child'; end if;
  update connected_families.children
    set share_music_library = p_enabled, sync_revision = sync_revision + 1
    where id = p_child_id
    returning * into result_;
  insert into connected_families.family_audit_events (family_id, actor_auth_user_id, event_type, metadata)
    values (fam, auth.uid(), 'music_library_sharing_changed',
      jsonb_build_object('child_id', p_child_id, 'enabled', p_enabled));
  return result_;
end;
$$;

revoke all on function connected_families.save_shared_music_collection(uuid, text, text, text, jsonb) from public;
revoke all on function connected_families.unshare_music_collection(text) from public;
revoke all on function connected_families.set_child_music_library_sharing(uuid, boolean) from public;
grant execute on function connected_families.save_shared_music_collection(uuid, text, text, text, jsonb) to authenticated;
grant execute on function connected_families.unshare_music_collection(text) to authenticated;
grant execute on function connected_families.set_child_music_library_sharing(uuid, boolean) to authenticated;

-- Extend family export parity (matches the existing crateEntries/reflections shape).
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
    'reflections', coalesce((select jsonb_agg(to_jsonb(r)) from connected_families.reflections r join connected_families.children c on c.id = r.child_id where c.family_id = fam), '[]'::jsonb),
    'sharedMusicCollections', coalesce((select jsonb_agg(to_jsonb(s)) from connected_families.shared_music_collections s join connected_families.children c on c.id = s.child_id where c.family_id = fam and s.deleted_at is null), '[]'::jsonb)
  );
end;
$$;
