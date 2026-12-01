-- Run after migrations with:
-- docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < this-file
-- The test is structural and rolls back. Cross-identity request tests live in the app-level
-- Supabase acceptance script because they require real GoTrue JWTs.
begin;

do $$
declare
  table_name_ text;
  function_name_ text;
  definition_ text;
begin
  foreach table_name_ in array array[
    'families', 'family_members', 'children', 'device_memberships', 'pairing_challenges',
    'lesson_assignments', 'lesson_progress', 'crate_entries', 'reflections', 'mutation_receipts',
    'device_push_tokens', 'family_audit_events', 'feature_flags', 'local_import_receipts',
    'operational_events', 'shared_music_collections'
  ] loop
    if not exists (
      select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'connected_families' and c.relname = table_name_ and c.relrowsecurity
    ) then raise exception 'RLS is not enabled on %', table_name_; end if;
  end loop;

  if not exists (
    select 1 from pg_indexes where schemaname = 'connected_families'
      and indexname = 'lesson_assignments_one_active_per_child'
      and indexdef ilike '%where (state = ''active''%'
  ) then raise exception 'one-active-assignment partial unique index is missing'; end if;

  if has_table_privilege('authenticated', 'connected_families.lesson_assignments', 'INSERT') or
     has_table_privilege('authenticated', 'connected_families.lesson_assignments', 'UPDATE') then
    raise exception 'authenticated can bypass assignment RPCs with direct writes';
  end if;

  if has_table_privilege('authenticated', 'connected_families.crate_entries', 'INSERT') or
     has_table_privilege('authenticated', 'connected_families.reflections', 'INSERT') then
    raise exception 'authenticated can bypass idempotent child-data RPCs';
  end if;

  if has_table_privilege('authenticated', 'connected_families.shared_music_collections', 'INSERT') or
     has_table_privilege('authenticated', 'connected_families.shared_music_collections', 'UPDATE') or
     has_table_privilege('authenticated', 'connected_families.shared_music_collections', 'DELETE') then
    raise exception 'authenticated can bypass the shared-collection sharing RPCs with direct writes';
  end if;

  foreach function_name_ in array array[
    'reconcile_active_assignment', 'approve_assignment', 'set_auto_release_and_reconcile',
    'reorder_assignment', 'transition_assignment', 'complete_assignment', 'save_crate_entry',
    'save_family_reflection', 'touch_device_membership', 'unlink_this_device', 'export_connected_family',
    'import_local_family', 'record_assignment_progress', 'record_operational_event',
    'save_shared_music_collection', 'unshare_music_collection', 'set_child_music_library_sharing'
  ] loop
    select pg_get_functiondef(p.oid) into definition_
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'connected_families' and p.proname = function_name_ limit 1;
    if definition_ is null then raise exception 'missing RPC %', function_name_; end if;
    if definition_ not ilike '%security definer%' then raise exception 'RPC % is not SECURITY DEFINER', function_name_; end if;
    if definition_ not ilike '%set search_path%' then raise exception 'RPC % has no safe search path', function_name_; end if;
  end loop;

  if has_table_privilege('authenticated', 'connected_families.operational_events', 'SELECT') or
     has_table_privilege('authenticated', 'connected_families.operational_events', 'INSERT') then
    raise exception 'authenticated can read or directly write operational monitoring rows';
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'connected_families' and table_name = 'operational_events'
      and column_name in ('metadata', 'payload', 'message', 'nickname', 'token', 'pairing_code', 'body')
  ) then raise exception 'operational monitoring has a free-form or sensitive column'; end if;
end $$;

rollback;
