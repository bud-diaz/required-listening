-- Row Level Security for every table. Policies are split by operation (plan: "Use separate
-- policies for select, insert, update, and delete"). Helper functions are SECURITY DEFINER so
-- they can read membership rows regardless of the caller's own row visibility, but they only
-- ever return a boolean — never row data — so they can't be used to exfiltrate anything.
set search_path = connected_families, public;

create or replace function connected_families.is_family_caregiver(fam uuid)
returns boolean
language sql
stable
security definer
set search_path = connected_families, pg_temp
as $$
  select exists (
    select 1 from connected_families.family_members fm
    where fm.family_id = fam and fm.auth_user_id = auth.uid()
  );
$$;

create or replace function connected_families.is_active_device_for_child(cid uuid)
returns boolean
language sql
stable
security definer
set search_path = connected_families, pg_temp
as $$
  select exists (
    select 1 from connected_families.device_memberships dm
    where dm.child_id = cid and dm.auth_user_id = auth.uid() and dm.status = 'active'
  );
$$;

create or replace function connected_families.caregiver_family_id_for_child(cid uuid)
returns uuid
language sql
stable
security definer
set search_path = connected_families, pg_temp
as $$
  select c.family_id from connected_families.children c where c.id = cid;
$$;

revoke all on function connected_families.is_family_caregiver(uuid) from public;
revoke all on function connected_families.is_active_device_for_child(uuid) from public;
revoke all on function connected_families.caregiver_family_id_for_child(uuid) from public;
grant execute on function connected_families.is_family_caregiver(uuid) to authenticated;
grant execute on function connected_families.is_active_device_for_child(uuid) to authenticated;
grant execute on function connected_families.caregiver_family_id_for_child(uuid) to authenticated;

-- families ------------------------------------------------------------------
alter table connected_families.families enable row level security;

create policy families_select on connected_families.families
  for select using (connected_families.is_family_caregiver(id));

create policy families_insert on connected_families.families
  for insert with check (created_by = auth.uid());

create policy families_update on connected_families.families
  for update using (connected_families.is_family_caregiver(id));

-- No delete policy: family deletion goes through delete_family() (security definer, audited).

-- family_members --------------------------------------------------------------
alter table connected_families.family_members enable row level security;

create policy family_members_select on connected_families.family_members
  for select using (
    connected_families.is_family_caregiver(family_id) or auth_user_id = auth.uid()
  );
-- No insert/update/delete policy: membership rows are only ever written by create_family().

-- children --------------------------------------------------------------------
alter table connected_families.children enable row level security;

create policy children_select on connected_families.children
  for select using (
    connected_families.is_family_caregiver(family_id) or connected_families.is_active_device_for_child(id)
  );

create policy children_insert on connected_families.children
  for insert with check (connected_families.is_family_caregiver(family_id));

create policy children_update on connected_families.children
  for update using (connected_families.is_family_caregiver(family_id));
-- Deliberately no update path for the device role: a child cannot change lane, providers,
-- avatar, nickname, or auto_release_next (plan invariant #6).

-- device_memberships ------------------------------------------------------------
alter table connected_families.device_memberships enable row level security;

create policy device_memberships_select on connected_families.device_memberships
  for select using (
    connected_families.is_family_caregiver(family_id) or auth_user_id = auth.uid()
  );

create policy device_memberships_update on connected_families.device_memberships
  for update using (connected_families.is_family_caregiver(family_id));
-- No insert policy: memberships are only created by approve_pairing_challenge().
-- No delete policy: revocation is a status update, not a row deletion.

-- pairing_challenges --------------------------------------------------------------
alter table connected_families.pairing_challenges enable row level security;

create policy pairing_challenges_select on connected_families.pairing_challenges
  for select using (
    connected_families.is_family_caregiver(connected_families.caregiver_family_id_for_child(child_id))
    or claimed_by_auth_user_id = auth.uid()
  );
-- No insert/update/delete policy: the whole lifecycle goes through security-definer RPCs so
-- expiry, attempt limits, and status transitions can't be bypassed by a direct write.

-- lesson_assignments ------------------------------------------------------------
alter table connected_families.lesson_assignments enable row level security;

create policy lesson_assignments_select on connected_families.lesson_assignments
  for select using (
    connected_families.is_family_caregiver(connected_families.caregiver_family_id_for_child(child_id))
    or (connected_families.is_active_device_for_child(child_id) and state in ('active', 'completed'))
  );

create policy lesson_assignments_insert on connected_families.lesson_assignments
  for insert with check (
    connected_families.is_family_caregiver(connected_families.caregiver_family_id_for_child(child_id))
  );

create policy lesson_assignments_update on connected_families.lesson_assignments
  for update using (
    connected_families.is_family_caregiver(connected_families.caregiver_family_id_for_child(child_id))
  );
-- Completion-by-listener is a Phase 3/4 RPC (complete_assignment, security definer), not a
-- direct update grant, so a child-scoped device has no write policy on this table yet.

-- lesson_progress ------------------------------------------------------------
alter table connected_families.lesson_progress enable row level security;

create policy lesson_progress_select on connected_families.lesson_progress
  for select using (
    connected_families.is_family_caregiver(connected_families.caregiver_family_id_for_child(
      (select la.child_id from connected_families.lesson_assignments la where la.id = assignment_id)
    ))
    or connected_families.is_active_device_for_child(
      (select la.child_id from connected_families.lesson_assignments la where la.id = assignment_id)
    )
  );

-- crate_entries ------------------------------------------------------------
alter table connected_families.crate_entries enable row level security;

create policy crate_entries_select on connected_families.crate_entries
  for select using (
    connected_families.is_family_caregiver(connected_families.caregiver_family_id_for_child(child_id))
    or connected_families.is_active_device_for_child(child_id)
  );

create policy crate_entries_insert on connected_families.crate_entries
  for insert with check (
    created_by = auth.uid()
    and (
      connected_families.is_family_caregiver(connected_families.caregiver_family_id_for_child(child_id))
      or connected_families.is_active_device_for_child(child_id)
    )
  );

create policy crate_entries_update on connected_families.crate_entries
  for update using (
    created_by = auth.uid()
    or connected_families.is_family_caregiver(connected_families.caregiver_family_id_for_child(child_id))
  );

-- reflections ------------------------------------------------------------
alter table connected_families.reflections enable row level security;

create policy reflections_select on connected_families.reflections
  for select using (
    visibility = 'family' and (
      connected_families.is_family_caregiver(connected_families.caregiver_family_id_for_child(child_id))
      or connected_families.is_active_device_for_child(child_id)
    )
  );

create policy reflections_insert on connected_families.reflections
  for insert with check (
    created_by = auth.uid() and connected_families.is_active_device_for_child(child_id)
  );

create policy reflections_update on connected_families.reflections
  for update using (created_by = auth.uid());

-- mutation_receipts ------------------------------------------------------------
alter table connected_families.mutation_receipts enable row level security;

create policy mutation_receipts_select on connected_families.mutation_receipts
  for select using (
    exists (
      select 1 from connected_families.device_memberships dm
      where dm.id = device_membership_id and dm.auth_user_id = auth.uid()
    )
  );

-- device_push_tokens ------------------------------------------------------------
alter table connected_families.device_push_tokens enable row level security;

create policy device_push_tokens_select on connected_families.device_push_tokens
  for select using (
    exists (
      select 1 from connected_families.device_memberships dm
      where dm.id = device_membership_id and dm.auth_user_id = auth.uid()
    )
  );

-- family_audit_events ------------------------------------------------------------
alter table connected_families.family_audit_events enable row level security;

create policy family_audit_events_select on connected_families.family_audit_events
  for select using (connected_families.is_family_caregiver(family_id));
-- No device access: audit events are caregiver-visible only (plan: "family_audit_events").
-- No insert/update/delete policy: written only by security-definer RPCs.

-- feature_flags ------------------------------------------------------------
alter table connected_families.feature_flags enable row level security;

create policy feature_flags_select on connected_families.feature_flags
  for select using (true);
-- No write policy: flipped only via the dashboard/service role, never by the app.
