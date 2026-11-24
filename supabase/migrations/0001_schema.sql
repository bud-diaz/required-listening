-- Connected Families Phase 2: dedicated schema, isolated from any other project sharing this
-- local Supabase instance. See docs/CONNECTED_FAMILIES_PLAN.md "Proposed server schema".
create schema if not exists connected_families;

comment on schema connected_families is
  'Required Listening: Connected Families (Grown-up/Listener) tables, RLS, and RPCs. '
  'Kept out of public so this can share a local Supabase instance with other projects.';
