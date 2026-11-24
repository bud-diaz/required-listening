-- Schema/table grants. RLS policies (migration 0003) still gate which rows are visible/writable;
-- these GRANTs only control which operations are possible at all for a given Postgres role.
set search_path = connected_families, public;

grant usage on schema connected_families to anon, authenticated;

grant select, insert, update on connected_families.families to authenticated;
grant select on connected_families.family_members to authenticated;
grant select, insert, update on connected_families.children to authenticated;
grant select, update on connected_families.device_memberships to authenticated;
grant select on connected_families.pairing_challenges to authenticated;
grant select, insert, update on connected_families.lesson_assignments to authenticated;
grant select on connected_families.lesson_progress to authenticated;
grant select, insert, update on connected_families.crate_entries to authenticated;
grant select, insert, update on connected_families.reflections to authenticated;
grant select on connected_families.mutation_receipts to authenticated;
grant select on connected_families.device_push_tokens to authenticated;
grant select on connected_families.family_audit_events to authenticated;
grant select on connected_families.feature_flags to anon, authenticated;

alter default privileges in schema connected_families grant select on tables to authenticated;

insert into connected_families.feature_flags (id, pairing_enabled, auto_release_enabled)
  values (true, true, true)
  on conflict (id) do nothing;
