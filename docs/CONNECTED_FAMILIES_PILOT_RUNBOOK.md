# Connected Families Phase 5 pilot runbook

## Scope and release status

Phase 5 hardening is implemented in the repository, but a public release still requires the human
and physical-device checks below. Do not interpret a passing automated suite as a privacy review or
as proof that an iOS/Android handoff works on real devices.

Remote push notifications remain **off** for the first pilot. Foreground sync and the visible Retry
control are sufficient for correctness, and no pilot evidence currently justifies adding APNs/FCM
credentials, token collection, another delivery processor, or lock-screen traffic. Reconsider only
if trusted pilot families report that opening the app to refresh is a meaningful task failure. If
enabled later, use only the two generic messages specified in the plan, require Expo Push access-token
security, register tokens per device, and invalidate them on revoke/unlink.

## Privacy-preserving monitoring

Migration `0008_pilot_hardening.sql` records only these categorical fields:

- actor role: caregiver, listener, or unbound;
- event: sync, pairing, or blocked release;
- outcome and an allow-listed reason code;
- platform, bounded app version, family ID, authenticated actor ID, and timestamp.

There is deliberately no metadata/payload/message column. The client converts errors to allow-listed
codes before upload, and the RPC converts unknown values to `unknown`. Never add reflection or crate
text, pairing secrets, push tokens, child nicknames, content titles, provider URLs, or raw exception
messages. Duplicate events from the same actor are limited to one per five-minute bucket. Family
deletion cascades its monitoring rows. `cleanup_operational_events()` removes rows older than 30
days and is now scheduled daily at 03:00 via `pg_cron` (migration `0009_cron_cleanup.sql`; this
instance's Postgres image already had `pg_cron` preloaded, so no container restart was needed).
Expired pairing challenges are cleaned up the same way, every 15 minutes. Confirm both are actually
firing with `select * from cron.job_run_details order by start_time desc limit 10;`.

Use aggregate queries only during the pilot:

```sql
select date_trunc('day', created_at) as day,
       event_type, outcome, reason_code, platform, count(*)
from connected_families.operational_events
where created_at >= now() - interval '7 days'
group by 1, 2, 3, 4, 5
order by 1 desc, 2, 3, 4, 5;
```

Do not export actor IDs for product analytics. Investigate support burden from aggregate failures and
voluntary caregiver reports, not child engagement, streaks, time-on-task, or lesson frequency.

## Kill switches

The app reads these flags during pairing and every sync, and the RPCs enforce them independently of
the UI:

```sql
-- Inspect
select pairing_enabled, auto_release_enabled
from connected_families.feature_flags where id;

-- Stop new pairings while leaving already-paired read/sync access intact.
update connected_families.feature_flags set pairing_enabled = false where id;

-- Stop enabling/performing automatic release. Manual release remains available.
update connected_families.feature_flags set auto_release_enabled = false where id;

-- Restore after the incident is understood.
update connected_families.feature_flags
set pairing_enabled = true, auto_release_enabled = true where id;
```

Record who changed a production flag and why in the operator incident log. Never expose flag writes
to the app's authenticated role.

## Automated verification

Apply migrations, then run all rollback-only database suites:

```bash
for file in supabase/migrations/*.sql; do
  docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$file"
done

for file in supabase/tests/*.sql; do
  docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$file"
done

npx tsc --noEmit
npx expo lint
npm test
npx --yes expo-doctor@1.21.8
npx expo export --platform web --output-dir /tmp/required-listening-phase5-web
npx expo export --platform ios --output-dir /tmp/required-listening-phase5-ios
npx expo export --platform android --output-dir /tmp/required-listening-phase5-android
```

Before each pilot build, also run `npm audit --omit=dev`. Do not accept a forced fix that changes the
Expo SDK major version; review the transitive advisory and either take an SDK-compatible patch or
record the risk.

## Physical two-device matrix

Use fresh native builds. Manual code entry must pass even if Universal/App Link association is not yet
deployed. The two cross-OS rows are release-blocking.

| Caregiver | Listener | Required |
| --- | --- | --- |
| iOS | Android | Release-blocking |
| Android | iOS | Release-blocking |
| iOS | iOS | First-pilot regression |
| Android | Android | First-pilot regression |

For each row:

1. Sign in by caregiver email OTP; create a child; verify no child email or exact birth date appears.
2. Pair by QR, reject once, generate a replacement, pair again, verify the confirmation phrase, approve.
3. Queue two lessons; verify exact-link and listen-together variants; release the first manually.
4. Confirm queued/skipped/withdrawn/other-child direct links do not render on Listener.
5. Complete offline, force-quit, reopen offline, verify the honest pending state, reconnect, and confirm
   exactly one completion and exactly one next active lesson with automatic release on.
6. Save a reflection and crate entry offline; restart/reconnect; verify one copy and family visibility.
7. Revoke while Listener is offline; verify cached active/completed work remains until reconnect, then
   access changes to revoked without exposing queued work.
8. Export; inspect that it contains the promised family data and no pairing secret/token. Unlink the
   device and verify its session/cache are cleared.
9. Delete the family; query every connected table by the former family/child IDs and verify zero rows.
10. Tap a local reminder and verify the assignment is reauthorized. Remote push is not part of v1.

## Accessibility and layout pass

Run at 320 logical pixels wide and the largest supported text setting on both platforms:

- traverse every Connected Families control with VoiceOver and TalkBack;
- confirm page/panel headings, checkbox state, disabled state, errors, pairing code, and QR description;
- verify focus order follows visual order and destructive confirmations do not trap focus;
- verify the keyboard never hides OTP, pairing, nickname, provider URL, reflection, or crate fields;
- verify controls wrap rather than overflow, have at least 48-point targets, and remain usable without
  relying on color alone;
- enable Reduce Motion and confirm Connected Families has no autonomous or scale animation;
- verify offline, waiting-to-sync, blocked-release, and revoked states are announced and remain legible.

## Upgrade and backup/restore

Test an upgrade from the last production build, not only a clean install. Preserve local-family data,
install the Phase 5 build over it, opt into Connected Families, import once, restart, and verify the
SQLite snapshot/outbox schema opens without data loss.

The Supabase instance is shared with unrelated apps, so backup/restore certification must use the
operator's full encrypted Postgres backup in an isolated restore environment. Do not restore over the
live instance and do not copy only `connected_families`: its foreign keys intentionally reference
`auth.users`. In the isolated restore, verify row counts and hashes for every Connected Families table,
then exercise caregiver export, Listener sync, revocation, and hard deletion. Record the backup ID,
restore target, timestamps, and result outside the database; never put child data in this repository.

## Privacy/store review packet

Give the reviewer:

- `docs/CONNECTED_FAMILIES_PHASE0.md` and `docs/CONNECTED_FAMILIES_PLAN.md`;
- migrations `0001`–`0008`, all SQL test results, and this runbook;
- actual App Store/Google Play disclosures and privacy-policy text;
- the exported-data sample with synthetic fixtures only;
- confirmation that remote push and behavioral analytics are disabled;
- retention/deletion, support, recovery, anonymous-auth, provider-handoff, and monitoring behavior.

Phase 5 exits only after that review, the physical matrix, deletion verification, and isolated
backup/restore drill are signed off.
