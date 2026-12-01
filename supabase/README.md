# Connected Families — Supabase backend (Phase 2)

This is **not** a Supabase-CLI-managed project (no `supabase start`). It targets the user's
existing self-hosted Supabase stack at `/home/bud/supabase` (the official `supabase/supabase`
docker-compose setup), which may be shared with other, unrelated apps. Everything here lives in
its own `connected_families` Postgres schema specifically so it can coexist safely.

## Applying migrations

There is no CLI wired up (`supabase` CLI isn't installed and this isn't a CLI-managed local
project). Apply migrations in order directly against the running Postgres container:

```bash
for f in supabase/migrations/*.sql; do
  docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$f"
done
```

Migrations are plain, idempotent-where-reasonable SQL (`create table if not exists`, `create or
replace function`). Re-running them is safe except for things that already exist with different
definitions (policies, mainly — `create policy` isn't `or replace`; drop and recreate by hand if a
policy's definition needs to change).

## One-time instance configuration

Two changes to the shared stack's `/home/bud/supabase/.env` were required (then `docker compose up
-d` in that directory to apply):

- `ENABLE_ANONYMOUS_USERS=true` — listener devices authenticate as anonymous Supabase users, scoped
  to one child at pairing time. This is a global GoTrue setting; if this instance serves other apps,
  confirm they're fine with anonymous sign-ins being enabled before touching it again.
- `PGRST_DB_SCHEMAS=public,graphql_public,connected_families` — exposes this schema to PostgREST.

**Cross-project collision found and fixed:** this instance already had a `public.handle_new_user()`
trigger (from an unrelated app) that inserts into `public.profiles` on every new `auth.users` row,
with `profiles.email` `NOT NULL`. Anonymous users have no email, so every anonymous sign-in failed
with "Database error creating anonymous user" until that trigger was patched to skip the insert
when `new.email is null`. The fix is backward-compatible for that other app (real signups still get
a profile row exactly as before) — see git history for the exact change, since it isn't part of
this project's own migrations (it modifies another app's function).

## Schema layout

- `families`, `family_members`, `children`, `device_memberships`, `pairing_challenges`: live, with
  RLS, feature-flag enforcement, and pairing/device RPCs.
- `lesson_assignments`, `lesson_progress`, `crate_entries`, `reflections`, `mutation_receipts`,
  `family_audit_events`, and `local_import_receipts`: live and wired to the app. Migration 0007
  makes content writes RPC-only, implements locked/idempotent manual and automatic release,
  completion, reorder/skip/withdraw/reopen, progress, crate/reflection mutations, device touch and
  unlink, caregiver export/delete, and idempotent local-family import.
- `device_push_tokens`: reserved only. Remote notifications remain deliberately disabled; foreground
  sync and pull-to-refresh are sufficient for correctness.
- `feature_flags`: a seeded singleton row (`pairing_enabled`, `auto_release_enabled`), read-only
  from the app. Flip it from the dashboard/service role, not from app code.
- `operational_events`: Phase 5 allow-listed monitoring for sync, pairing and blocked-release
  outcomes. It has no free-form payload/message column, no client read/direct-write grant, five-minute
  duplicate suppression, family-delete cascade, and a service-role 30-day cleanup RPC. See
  `docs/CONNECTED_FAMILIES_PILOT_RUNBOOK.md` before querying it.
- `family_invitations`: Phase 6 multi-caregiver invitations. `family_members.role` is now
  `'owner' | 'caregiver'` (a partial unique index enforces exactly one owner per family at all
  times); only the owner may invite, revoke an invitation, remove a caregiver, transfer ownership,
  or delete the family. Every caregiver has equal day-to-day power over every child. See "Multi-
  caregiver RPCs" below.
- `shared_music_collections`: Streaming Redesign Phase 9. A caregiver-curated, child-scoped music
  collection (name/artwork/ordered item snapshots) shared with one connected child's listener
  device. `children.share_music_library` (default `true`) is a per-child master toggle gating
  listener-side visibility only — it never hides anything from the child's own family's caregivers.
  RPC-only writes from day one (no direct insert/update/delete grant). See "Shared music library
  RPCs" below. Deliberately not built: listening history — nothing in the app yet produces a real
  observable listening event to sync.

## Pairing RPCs

`create_pairing_challenge`, `claim_pairing_challenge` (by challenge id — used by the Phase 1
fixture-parity path), `claim_pairing_challenge_by_code` (by code only — what the real app's QR/
manual-entry flow actually uses, so a listener device never needs to know a challenge UUID),
`approve_pairing_challenge`, `reject_pairing_challenge`, `cancel_pairing_challenge`,
`revoke_device_membership`, `my_active_device_membership` (how a listener discovers which child
it's bound to after approval), `create_family`, `delete_family`,
`cleanup_expired_pairing_challenges`. This instance's Postgres image already had `pg_cron` in
`shared_preload_libraries` (no container restart needed) — migration `0009_cron_cleanup.sql`
enables the extension and schedules both `cleanup_expired_pairing_challenges` (every 15 minutes)
and `cleanup_operational_events` (daily at 03:00) via `cron.schedule`, idempotently (re-running the
migration is a no-op if the named job already exists). Check `select * from cron.job` /
`cron.job_run_details` to confirm they're firing.

Verified end to end against the live instance (two separate Supabase sessions — one email+password
caregiver, one anonymous listener — standing in for two physical devices): family/child creation,
cross-family RLS isolation, pairing by challenge id and by code, wrong-code/rate-limit/expiry paths,
approval, device revocation, and reuse-after-approval all behave as specified. Not verified this
session: the caregiver email-OTP sign-in screen itself (this instance's SMTP isn't wired to
anything real, so `signInWithOtp` fails immediately — configure real SMTP, or a local mail-catcher,
to test it), and QR **scanning** specifically (needs a fresh native build + a real camera; QR
**generation** is plain SVG and works in the web preview).

## Multi-caregiver RPCs (Phase 6)

`create_family_invitation` (owner only; replaces any still-pending invitation to the same email),
`revoke_family_invitation` (owner only), `my_pending_invitations` (what a newly-signed-in caregiver
sees before deciding whether to create their own family — scoped to their own verified email via
`current_user_email()`), `accept_family_invitation` (fails if the caller already belongs to a
family, if the invitation doesn't match their email, or if they're anonymous), `list_family_caregivers`
(any caregiver can see the roster, including fellow caregivers' emails), `remove_caregiver` (owner
only, can't remove themselves), `transfer_family_ownership` (owner only, target must already be an
accepted caregiver), `leave_family` (non-owner only — the owner must transfer first). `create_family`
and `delete_family` were updated in this migration too: the former now rejects an anonymous caller
outright (`assert_not_anonymous()` — "never let a child-device identity promote itself" is a plan
invariant, not just an invitation-acceptance rule), and the latter now requires the owner role.

Verified end to end against the live instance (`supabase/tests/connected_multi_caregiver.sql`):
invite → a stranger can't even SELECT the invitation row (RLS hides it, not just a permission
error) → a stranger or an anonymous identity who somehow learned the id still can't accept it →
the genuinely invited caregiver accepts and immediately has equal access to every existing child →
a non-owner caregiver is rejected for invite/remove/delete → ownership transfer flips exactly one
owner at a time → the demoted former owner can leave → the new owner cannot leave without
transferring first.

## Shared music library RPCs (Streaming Redesign Phase 9)

`save_shared_music_collection` (caregiver only; upserts by the child-scoped client collection id,
uses optimistic revisions and exact-retry idempotency, bumps the child's `sync_revision`, validates
the flat snapshot payload, and is blocked by the `shared_library_enabled` kill switch),
`unshare_music_collection` (caregiver only; child-scoped optimistic soft-delete, still visible to
the caregiver, hidden from the listener), `set_child_music_library_sharing` (caregiver only; the
per-child master toggle). Unlike `save_crate_entry`/`save_family_reflection`, these have no
`client_mutation_id`/`mutation_receipts` idempotency: every write here is caregiver-authored on an
online admin screen, the same shape as `approve_assignment`/`set_auto_release_and_reconcile`, not
the listener-device/offline-outbox shape those two use. Migration 0013 changes the primary key to
`(child_id, id)`, so one local collection can be shared with multiple siblings independently and
unrelated families may safely generate the same local id without sharing a row.

Verified end to end against the live instance (`supabase/tests/shared_music_library.sql`): a shared
collection reaches the child it was shared with, not a sibling, not a different family's listener,
and not that family's own caregiver; turning the per-child toggle off hides it from the listener
without hiding it from the caregiver, and turning it back on restores access; the same local
collection remains shared with two siblings independently; exact replay is a no-op, current-revision
updates succeed, and stale writes fail; malformed/oversized items are rejected; revoked devices lose
access; unsharing one child's copy leaves the sibling's copy intact; and the kill switch blocks new
shares and hides existing ones from listener devices.

## Connected Families database tests

After applying all migrations, run all six rollback-only suites:

```bash
docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
  < supabase/tests/connected_content_contract.sql
docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
  < supabase/tests/connected_content_transactions.sql
docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
  < supabase/tests/connected_pilot_hardening.sql
docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
  < supabase/tests/connected_multi_caregiver.sql
docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
  < supabase/tests/shared_music_library.sql
docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
  < supabase/tests/unit_requests.sql
```

The first proves RLS/constraints/RPC-only grants and safe `SECURITY DEFINER` search paths. The second
uses two temporary `auth.users` identities and PostgREST-style JWT claim settings to prove listener
isolation, manual release, idempotent completion, exactly-one automatic release, replay-safe
crate/reflection/progress mutations, direct-write denial, and idempotent local-family import. It
also proves that approval triggers immediate activation when automatic release is already enabled.
The Phase 5 suite proves monitoring sanitization and write-only client access, cross-family isolation,
revoked-device denial, hard-deletion cascades, and server enforcement of both kill switches. The
Phase 6 suite proves the full multi-caregiver lifecycle — see "Multi-caregiver RPCs" above. The
Streaming Redesign Phase 9 suite proves shared-collection sibling/cross-family isolation, the
per-child sharing toggle, the id-collision guard, and the kill switch — see "Shared music library
RPCs" above. Every suite rolls its entire fixture back.
