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

- `families`, `family_members`, `children`, `device_memberships`, `pairing_challenges`: fully live,
  with RLS and RPCs (Phase 2 scope).
- `lesson_assignments`, `lesson_progress`, `crate_entries`, `reflections`, `mutation_receipts`,
  `device_push_tokens`, `family_audit_events`: schema + RLS only. No app code reads or writes these
  yet — assignments/crate/reflections still run on the Phase 1 in-memory fixture repository
  (`src/data/ConnectedFamilyRepository.ts`). Wiring real sync through these tables, including the
  `reconcile_active_assignment`/`complete_assignment` transactions, is Phase 3/4 work per
  `docs/CONNECTED_FAMILIES_PLAN.md`.
- `feature_flags`: a seeded singleton row (`pairing_enabled`, `auto_release_enabled`), read-only
  from the app. Flip it from the dashboard/service role, not from app code.

## Pairing RPCs

`create_pairing_challenge`, `claim_pairing_challenge` (by challenge id — used by the Phase 1
fixture-parity path), `claim_pairing_challenge_by_code` (by code only — what the real app's QR/
manual-entry flow actually uses, so a listener device never needs to know a challenge UUID),
`approve_pairing_challenge`, `reject_pairing_challenge`, `cancel_pairing_challenge`,
`revoke_device_membership`, `my_active_device_membership` (how a listener discovers which child
it's bound to after approval), `create_family`, `delete_family`,
`cleanup_expired_pairing_challenges` (not scheduled — no `pg_cron` in this instance; call manually
or wire to a cron job later).

Verified end to end against the live instance (two separate Supabase sessions — one email+password
caregiver, one anonymous listener — standing in for two physical devices): family/child creation,
cross-family RLS isolation, pairing by challenge id and by code, wrong-code/rate-limit/expiry paths,
approval, device revocation, and reuse-after-approval all behave as specified. Not verified this
session: the caregiver email-OTP sign-in screen itself (this instance's SMTP isn't wired to
anything real, so `signInWithOtp` fails immediately — configure real SMTP, or a local mail-catcher,
to test it), and QR **scanning** specifically (needs a fresh native build + a real camera; QR
**generation** is plain SVG and works in the web preview).
