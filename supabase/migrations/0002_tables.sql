-- Core tables from docs/CONNECTED_FAMILIES_PLAN.md's "Proposed server schema".
-- Phase 2 scope: families/children/device_memberships/pairing_challenges are fully live.
-- lesson_assignments/lesson_progress/crate_entries/reflections/mutation_receipts/
-- device_push_tokens/family_audit_events are schema-only here (RLS included) — their
-- read/write RPCs land in Phase 3/4 when the app actually syncs through them.
set search_path = connected_families, public;

create table if not exists connected_families.families (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists connected_families.family_members (
  family_id uuid not null references connected_families.families (id) on delete cascade,
  auth_user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'caregiver' check (role = 'caregiver'),
  created_at timestamptz not null default now(),
  primary key (family_id, auth_user_id),
  -- Pilot scope (plan Phase 1/2): one caregiver belongs to exactly one family.
  -- Revisit when Phase 6 adds multiple caregivers per family.
  unique (auth_user_id)
);
create index if not exists family_members_family_id_idx on connected_families.family_members (family_id);

create table if not exists connected_families.children (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references connected_families.families (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 24),
  avatar text not null check (char_length(avatar) >= 1),
  lane text not null check (lane in ('younger', 'guided', 'full')),
  providers text[] not null check (array_length(providers, 1) > 0),
  auto_release_next boolean not null default false,
  sync_revision integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists children_family_id_idx on connected_families.children (family_id);

-- One auth identity (an anonymous Supabase user, one per device) binds to at most one child.
create table if not exists connected_families.device_memberships (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users (id) on delete cascade,
  family_id uuid not null references connected_families.families (id) on delete cascade,
  child_id uuid not null references connected_families.children (id) on delete cascade,
  device_label text not null check (char_length(device_label) between 1 and 60),
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (auth_user_id)
);
create index if not exists device_memberships_child_id_idx on connected_families.device_memberships (child_id);
create index if not exists device_memberships_family_id_idx on connected_families.device_memberships (family_id);

-- The server stores only a hash of the human-entered code, never the raw value.
create table if not exists connected_families.pairing_challenges (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references connected_families.children (id) on delete cascade,
  code_hash text not null,
  confirmation_phrase text not null,
  status text not null default 'pending'
    check (status in ('pending', 'claimed', 'approved', 'rejected', 'cancelled', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  claimed_by_auth_user_id uuid references auth.users (id),
  claimed_at timestamptz,
  approved_at timestamptz,
  attempts integer not null default 0
);
create index if not exists pairing_challenges_child_id_idx on connected_families.pairing_challenges (child_id);
create index if not exists pairing_challenges_claimed_by_idx
  on connected_families.pairing_challenges (claimed_by_auth_user_id);

create table if not exists connected_families.lesson_assignments (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references connected_families.children (id) on delete cascade,
  collection_id text not null,
  lesson_id text not null,
  content_version text not null,
  queue_position integer not null,
  state text not null check (state in ('queued', 'active', 'completed', 'skipped', 'withdrawn')),
  destination_policy jsonb not null,
  content_note_acknowledged_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references auth.users (id),
  released_at timestamptz,
  release_reason text check (release_reason in ('manual', 'automatic')),
  completed_at timestamptz,
  block_reason text,
  revision integer not null default 0
);
create index if not exists lesson_assignments_child_id_idx on connected_families.lesson_assignments (child_id);
-- Plan invariant #1: at most one active assignment per child, enforced even under concurrency.
create unique index if not exists lesson_assignments_one_active_per_child
  on connected_families.lesson_assignments (child_id) where (state = 'active');

create table if not exists connected_families.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references connected_families.lesson_assignments (id) on delete cascade,
  stage text,
  acknowledged_at timestamptz,
  last_activity_at timestamptz,
  revision integer not null default 0
);
create index if not exists lesson_progress_assignment_id_idx on connected_families.lesson_progress (assignment_id);

create table if not exists connected_families.crate_entries (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references connected_families.children (id) on delete cascade,
  title text not null,
  artist text not null,
  track_id text,
  collection_id text,
  why text[] not null,
  moment text not null,
  note text,
  source_assignment_id uuid references connected_families.lesson_assignments (id),
  created_by uuid not null references auth.users (id),
  revision integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists crate_entries_child_id_idx on connected_families.crate_entries (child_id);

create table if not exists connected_families.reflections (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references connected_families.children (id) on delete cascade,
  assignment_id uuid references connected_families.lesson_assignments (id),
  feelings text[] not null default '{}',
  body text,
  visibility text not null default 'family' check (visibility in ('family', 'private')),
  created_by uuid not null references auth.users (id),
  revision integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists reflections_child_id_idx on connected_families.reflections (child_id);

create table if not exists connected_families.mutation_receipts (
  device_membership_id uuid not null references connected_families.device_memberships (id) on delete cascade,
  client_mutation_id text not null,
  result_digest text,
  created_at timestamptz not null default now(),
  primary key (device_membership_id, client_mutation_id)
);

create table if not exists connected_families.device_push_tokens (
  id uuid primary key default gen_random_uuid(),
  device_membership_id uuid not null references connected_families.device_memberships (id) on delete cascade,
  token_hash text not null,
  platform text not null check (platform in ('ios', 'android')),
  enabled boolean not null default true,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists device_push_tokens_membership_idx
  on connected_families.device_push_tokens (device_membership_id);

create table if not exists connected_families.family_audit_events (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references connected_families.families (id) on delete cascade,
  actor_auth_user_id uuid references auth.users (id),
  event_type text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists family_audit_events_family_id_idx on connected_families.family_audit_events (family_id);

-- Server-read kill switch (docs/CONNECTED_FAMILIES_PHASE0.md). Singleton row.
create table if not exists connected_families.feature_flags (
  id boolean primary key default true check (id),
  pairing_enabled boolean not null default true,
  auto_release_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
