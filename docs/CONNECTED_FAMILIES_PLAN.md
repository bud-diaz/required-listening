# Connected Families Plan

## Status and recommendation

**Phases 0–6 are implemented in code as of 2026-11-24.** Phase 0's decisions live in
`docs/CONNECTED_FAMILIES_PHASE0.md`; Phase 1's local domain/role shells remain as the no-backend
fixture; Phase 2's auth, RLS, pairing, SQLite cache/outbox and foreground sync are live against the
local Supabase instance; Phases 3/4 use locked, idempotent Postgres transactions for the
child-scoped queue, manual/automatic release, completion, progress, crate, family-visible
reflections, import/export/delete, and device unlink; Phase 5 adds allow-listed operational
monitoring (scheduled cleanup via `pg_cron`), accessibility/keyboard/motion hardening, and the
pilot runbook. **Phase 6 adds multiple caregivers per family**: an owner/caregiver role
distinction (exactly one owner at all times), email-addressed invitations a caregiver accepts on
their next sign-in, equal day-to-day access to every child for every caregiver, and
owner-only invite/remove/transfer/delete — see `supabase/README.md`'s "Multi-caregiver RPCs" and
migration `0010_multi_caregiver.sql`. Multiple *children* per family needed no new work: the
schema was always child-scoped, not family-single-child, and Phase 3/4's own tests already proved
isolation across sibling children.

This is **implementation-complete, not public-release-complete**. The qualified privacy/store review,
website association-file deployment, fresh native build, real camera/OTP verification, offline app-
restart QA, accessibility pass, and the release-blocking two-physical-device cross-OS matrix remain
external acceptance gates, so Phase 5's release exit is not yet signed off. Phase 5's optional remote
notifications remain off because foreground sync is correct and no pilot evidence justifies the extra
token/credential/delivery surface. Migration 0008, the Phase 5 SQL suite, accessibility/keyboard
hardening and `docs/CONNECTED_FAMILIES_PILOT_RUNBOOK.md` cover the implementable pilot work. Per this
plan's own sequencing, the pilot should still run with one caregiver before onboarding a second —
Phase 6 makes that possible, it doesn't mean it should happen on day one of a real pilot.

Build **one app** with three operating modes:

- **Local family mode** preserves the current account-free, shared-device experience.
- **Grown-up mode** gives an authenticated caregiver the full catalog, packs, lesson planning,
  provider preview, child profiles, connected-device management, and release controls.
- **Listener mode** binds an installation to one child profile and exposes only the current released
  lesson, completed lessons, and that child's crate.

Connected Families must remain opt-in. Existing installs continue to work without an account or
network connection. A child does not need an email address, phone number, exact birth date, or public
profile.

Connected Families is **cross-platform by contract**. A caregiver on iOS can manage a listener on
Android, and a caregiver on Android can manage a listener on iOS. Pairing, authorization, queue state,
automatic release, progress, completed lessons, reflections, and crate sync must use platform-neutral
server contracts; no family relationship may depend on Apple Family Sharing, Google Play families,
iCloud, Google Drive, local network discovery, or a same-platform account.

The first connected-family pilot should support one caregiver and one child device while the schema,
authorization rules, and navigation support multiple children from the beginning. Add additional
caregivers only after revocation, recovery, and audit behavior are proven.

## Product rules

These rules are invariants, not presentation details:

1. There is at most one `active` lesson assignment per child.
2. A child can read only their active assignment and their own completed assignments.
3. Adding a lesson to a child's queue is an explicit caregiver approval action.
4. Auto-release is off by default and can release only an already approved, eligible queue item.
5. The server, not either device, is authoritative for assignment state and auto-release.
6. A child cannot change lane, providers, approval state, queue order, auto-release, or device access.
7. Client-side route guards improve UX, but database authorization enforces access.
8. Local family mode remains complete and useful if Connected Families is never enabled.
9. Removing an assignment does not erase a completed reflection or crate entry.
10. No public profiles, social graph, messaging, rankings, behavioral advertising, or child-location
    data are introduced.
11. Every connected-family workflow must behave the same for iOS caregiver → Android listener,
    Android caregiver → iOS listener, and same-OS pairs.

Use **Grown-up** and **Listener** in product copy. Use `caregiver` and `child` in domain and database
names.

## Experience

### Existing-install upgrade

Do not force account creation during an update. Add a **Connect family devices** panel to Grown-up
Settings with two choices:

- **Keep this family on this device** — no behavior or data change.
- **Set up Connected Families** — authenticate a caregiver, create a family, and optionally import the
  current nickname, avatar, lane, progress, reflections, and crate into a child profile.

Before importing, show counts and explain that the current data represents one family rather than a
proven individual child. The caregiver chooses which new child profile receives it. Give the import an
idempotency key so a retry cannot duplicate crate entries or reflections.

### Caregiver setup and pairing

1. The caregiver signs in with a recoverable adult-owned method, initially email OTP or magic link.
2. They create a family and a child profile containing only nickname, avatar, listening lane, allowed
   providers, and release preferences.
3. On **Devices**, they choose **Connect a listener device**.
4. The server creates a single-use pairing challenge containing a high-entropy secret, a short expiry,
   and the intended child ID. Store only its hash on the server.
5. Show both a QR code and a manually entered code. The QR can open the existing
   `required-listening` app scheme; add Universal Links/App Links before public release so the same
   HTTPS link has an install/web fallback.
6. On the second installation, **Connect to my grown-up** creates an anonymous authenticated device
   identity and submits the challenge.
7. The caregiver sees the pending device name and confirmation phrase, then explicitly approves it.
   The pairing secret alone never activates family access.
8. The server creates an active child-device membership scoped to that one child. The listener app
   syncs its active/completed assignments and crate.

Pairing challenges should expire after ten minutes, allow one successful claim, be rate-limited, and
be invalidated when the caregiver cancels or creates a replacement. Never put a family ID, child ID,
nickname, or authorization token in a manually typed code.

QR payloads and manual codes must be OS-neutral. Universal Links and Android App Links are entry
points to the same server challenge, not separate pairing systems, and manual entry must always remain
available when one OS does not hand the link to the installed app correctly.

### Caregiver surface

The caregiver keeps the current full app and gains:

- A child switcher and per-child status.
- **Up next** with the active lesson, completion state, and last successful device sync.
- An approved queue derived from the existing Lesson Plan concepts.
- **Approve & add**, reorder, release now, replace, skip, withdraw, and reopen actions.
- Per-child lane, providers, exact track-destination approvals, and auto-release control.
- Connected devices with last seen, pending, active, and revoked states.
- A **Preview as listener** action that uses the same selector and UI as Listener mode without changing
  the caregiver device's membership.
- Export, unlink this device, revoke another device, and delete the connected family.

### Listener surface

Use a deliberately small three-tab shell:

- **Now** — the one active lesson, or a waiting screen if none is released.
- **Completed** — completed assignments in reverse completion order; they remain read-only/replayable.
- **My Crate** — the child's own crate and allowed add/edit flow.

Do not expose Artist Directory, Lesson Packs, Lesson Plan, Grown-up Settings, provider controls, or
unreleased lesson routes. Use assignment IDs in listener URLs rather than raw content IDs. A direct or
notification link must fetch the assignment, verify that it belongs to the device's child, and confirm
that its state is `active` or `completed` before rendering.

When the active lesson is completed:

- With auto-release off, show **You're caught up — your grown-up will send the next lesson.**
- With auto-release on and an eligible approved lesson queued, sync and replace the completed lesson
  with the newly active lesson.
- If offline, record completion locally and show a neutral syncing/waiting state. Do not reveal a
  cached queued lesson before the server activates it.

### Reflection visibility

The first connected release should sync reflections as **family-visible** and say so directly beside
the save action: **Saved for you and your grown-up.** Do not present a response as private and then
upload it to the caregiver. A later child-only option should remain device-local and must explain that
it will not be backed up or visible on another device.

Crate entries, lesson completion, and active-assignment status are caregiver-visible.

## Provider and content safety

There are two distinct approvals:

- **Editorial approval** says a lesson may ship in the app.
- **Caregiver approval** assigns that lesson to one child under that child's lane and provider policy.

The current app opens provider searches whose results can change and repeats **Parent preview
required** before every unverified search. That policy cannot safely become an unattended child-device
link. Listener mode therefore uses this release contract:

- The lesson itself can be released after lane and content-note approval.
- An external Listen button is available only when the assignment contains a caregiver-approved,
  exact provider destination for the intended recording/version.
- A search-result URL is never an approved child destination.
- If no exact destination is approved, the lesson remains usable but the Listen stage says to listen
  together with a grown-up; it does not open a provider.
- Store provider, canonical URL/URI, track/version label, approval time, approving caregiver, and the
  content version on the assignment.
- Continue exact host allow-listing. A destination that no longer passes validation is disabled rather
  than replaced with a fresh search.
- Store a web/canonical destination as the approval authority. Optional iOS and Android app-specific
  deep links may improve handoff, but they are derived launch choices and must fall back to the same
  approved HTTPS destination; one platform's custom scheme must never be the only approved target.

This controls what Listening Required offers. It does not control what a child can browse after
leaving for Spotify, Apple Music, YouTube Music, or YouTube. Explain that operating-system and provider
parental controls remain separate.

An assignment is eligible for activation only when:

- Its content and collection versions still exist and pass the app's strict schemas.
- Editorial review is approved and the content has not been withdrawn.
- The lesson is allowed on the child's current lane.
- The caregiver has acknowledged the current content notes.
- Its minimum app version is compatible with the listener device.
- Its Listen-stage policy is explicit: approved exact destination or grown-up-together/no-link.

If the first queued item becomes ineligible, auto-release stops at that item and alerts the caregiver.
It must not silently skip ahead to a later lesson.

## Assignment and auto-release model

### States

Each per-child assignment has one of these states:

```text
queued ────────────────→ active ────────────────→ completed
   │                       │                           │
   ├────────→ withdrawn    ├────────→ skipped         └──→ reopened by caregiver
   └────────→ skipped      └────────→ withdrawn              (becomes active only if
                                                            no other active lesson)
```

- `queued`: approved by a caregiver but not visible to the child.
- `active`: the single current lesson visible to the child.
- `completed`: visible in Completed and no longer the current lesson.
- `skipped`: intentionally removed from the child's path; not visible to the child.
- `withdrawn`: blocked because approval was revoked or content was withdrawn; not visible to the
  child after its next successful authorization sync.

Use a partial unique database index on `child_id where status = 'active'` to enforce one active lesson
even under concurrent requests.

### Auto-release setting

Store `auto_release_next` per child, default `false`. The caregiver-facing toggle copy should be:

> Automatically release the next approved lesson when this listener completes the current one.

Turning it on explains that only lessons already in **Approved queue** can be released. If there is no
active lesson and the queue is non-empty, the confirmation names the lesson that will be released
immediately. Turning it off never removes the current active lesson; it only prevents the following
release.

The server calls one `reconcile_active_assignment(child_id)` transaction after any event that could
open the active slot:

- The active assignment is completed.
- Auto-release is turned on.
- A lesson is approved and queued while no lesson is active.
- The caregiver skips or withdraws the active lesson and explicitly chooses to continue.

The transaction must:

1. Lock the child/release-preferences row.
2. Return the existing active assignment if one exists.
3. Stop if auto-release is off unless the request is an explicit **Release now**.
4. Select the first queue item by stable position.
5. Revalidate its lane, content version, editorial state, content-note acknowledgement, destination
   policy, and listener app compatibility.
6. If eligible, transition exactly that row from `queued` to `active`, recording server time and the
   release reason (`manual` or `automatic`).
7. If ineligible, leave it queued, write a caregiver-visible block reason, and activate nothing.
8. Return the authoritative completed and active rows plus the child's new sync revision.

Completing a lesson uses `complete_assignment(assignment_id, client_mutation_id)`. It locks the same
child row, treats repeated mutation IDs as the same operation, completes the assignment once, invokes
reconciliation, and returns the new state. This is what prevents a double tap, offline replay, or two
devices from releasing two lessons.

Queue reorder is allowed around an active lesson but never changes the active lesson. A lane change
revalidates the queue and shows affected items before saving; it does not silently withdraw an active
lesson. Reopening a completed lesson requires no current active lesson or an explicit caregiver choice
to replace the current one.

### Offline behavior

- Cache the active lesson and completed archive in SQLite for offline reading.
- Write child-created progress, crate changes, and completion to an ordered local outbox with stable
  client mutation IDs.
- On reconnect, upload the outbox, then pull the authoritative assignment revision.
- A completion made offline can trigger auto-release only when the server receives it. The listener
  stays on the syncing/waiting state until then.
- A remote revoke or withdrawal cannot erase already cached bytes from an offline phone instantly.
  Enforce it at the next successful sync and show caregivers the device's last-seen time. Do not claim
  instantaneous offline revocation.
- Conflicting crate edits use record revisions and explicit merge behavior; never silently discard a
  child's note. Assignment transitions remain server-authoritative and do not use last-write-wins.

## Technical architecture

### Backend

Use the Supabase option already anticipated in `docs/APP_PLAN.md`:

- Supabase Auth for caregiver identities and anonymous child-device identities.
- Postgres for family membership, child profiles, assignment queues, progress, crate, reflections,
  pairing challenges, device membership, and mutation receipts.
- Row Level Security on every exposed table.
- Postgres functions/RPC for pairing claim/approval, device revocation, completion, manual release,
  auto-release reconciliation, reorder, and destructive family deletion.
- Realtime or foreground polling only as delivery mechanisms; neither is the authority. Begin with
  foreground/pull-to-refresh sync and add private Realtime subscriptions after correctness is proven.

The publishable client key can ship in the app; a secret/service key must never ship in any build.
Administrative operations run only in trusted server functions. Security-definer functions must set a
safe search path, authorize `auth.uid()` explicitly, expose only the minimum operation, and have policy
tests.

Supabase/Postgres is the shared cross-OS authority. Do not use iCloud/CloudKit, Google Drive/Firebase
device backup, platform family accounts, or push-notification delivery as the sync transport. Native
secure storage contains only that installation's credentials; all durable family relationships and
revisions live behind the platform-neutral API.

Anonymous Supabase users still use the authenticated database role. Every child-device policy must
therefore verify an active device membership and child ID rather than trusting the role name or an
`is_anonymous` claim alone. Rate-limit anonymous account creation and pairing claims, and clean up
expired, never-paired anonymous identities.

### Proposed server schema

All IDs are UUIDs unless the existing stable content reference is named.

| Table | Important fields and constraints |
| --- | --- |
| `families` | `id`, `created_by`, timestamps, deletion state |
| `family_members` | `family_id`, `auth_user_id`, `role`; unique membership; caregiver-only writes |
| `children` | `family_id`, nickname, avatar, lane, providers, `auto_release_next`, `sync_revision` |
| `device_memberships` | `auth_user_id`, `family_id`, `child_id`, device label, status, last seen, revoked at; child identity is scoped to one child |
| `pairing_challenges` | child, secret hash, confirmation phrase, expiry, claim/approval timestamps, attempts; never return the stored hash |
| `lesson_assignments` | child, `collection_id`, `lesson_id`, content version, queue position, state, approval/release/completion metadata, destination policy, row revision |
| `lesson_progress` | assignment, stage acknowledgements, explored time, last activity, row revision |
| `crate_entries` | child, existing crate fields, source assignment/content reference, creator, revision, deleted-at tombstone |
| `reflections` | child, assignment/content reference, existing response fields, `visibility`, revision, deleted-at tombstone |
| `mutation_receipts` | device membership + client mutation ID + result digest; unique pair for idempotency |
| `device_push_tokens` | membership, token hash/encrypted token, platform, enabled/revoked timestamps; add only with remote notifications |
| `family_audit_events` | security/release events only: pair, approve/revoke device, approve/release/withdraw lesson, setting changes; no reflection text |
| `shared_music_collections` | *(Streaming Redesign Phase 9, added after this plan's own phases)* child, caregiver-authored name/artwork/ordered item snapshots, revision, soft-delete; `children.share_music_library` is the per-child listener-visibility toggle. RPC-only writes, no mutation-receipt idempotency (caregiver-authored, not listener/offline). See `supabase/README.md`'s "Shared music library RPCs". |

Index every RLS membership lookup and child foreign key. Use separate policies for select, insert,
update, and delete. Add a database test proving a listener in Family A cannot enumerate or mutate any
Family B row, any sibling child row, assignment approval fields, or caregiver settings.

### Local architecture

Keep `FamilyRepository` as the durable local/offline interface; do not replace every store action with
network calls. Add:

```text
src/domain/connected-family.ts       # roles, membership, child profile contracts
src/domain/assignments.ts            # state machine, eligibility, selectors
src/data/ConnectedFamilyRepository.ts
src/data/sqlite-sync-repository.ts   # cache, revisions, outbox, mutation receipts
src/services/auth-session.ts
src/services/family-sync.ts
src/services/pairing.ts
src/stores/session-store.ts
src/stores/connected-family-store.ts
src/features/caregiver/...
src/features/listener/...
supabase/migrations/...
supabase/tests/...
```

The current local family store continues to back local mode. Connected mode uses the same lesson and
crate domain components, adapted to a child-scoped repository. Never place networking, auth, or role
checks inside content components.

Install dependencies only when implementation reaches them, using SDK 58's required command:

```bash
npx expo install @supabase/supabase-js react-native-url-polyfill expo-secure-store
```

Verify the actual compatibility list before installation. Supabase's current Expo quickstart may use
Expo SQLite or AsyncStorage for session persistence; for production native builds, implement and test
a SecureStore-backed session adapter. SecureStore is for credentials, not the family database or
irreplaceable records. Because native secure stores can reject large values, test real session sizes
and use bounded chunking with atomic metadata if one session exceeds a safe per-entry size. On sign-out
or revocation, delete every chunk and the index. Keep the web preview local-only until a separately
reviewed web-session strategy exists.

### Routing

SDK 58 Expo Router supports nested protected routes and `redirectTo`, which the app already uses.
Extend the root session state to distinguish:

```text
unconfigured | local-family | caregiver | pending-listener | listener | revoked
```

Use unique caregiver and listener route paths and share view components outside `src/app/`. Do not
create two role-specific route files that resolve to the same URL. Expo's route protection is a
client-side navigation boundary, not server authorization.

Suggested routes:

```text
src/app/connect/index.tsx
src/app/connect/pair.tsx
src/app/caregiver/children/index.tsx
src/app/caregiver/children/[childId].tsx
src/app/caregiver/children/[childId]/queue.tsx
src/app/caregiver/children/[childId]/devices.tsx
src/app/listener/(tabs)/index.tsx
src/app/listener/(tabs)/completed.tsx
src/app/listener/(tabs)/crate.tsx
src/app/listener/lesson/[assignmentId].tsx
```

### Notifications

Auto-release must work without push notifications. The child sees a newly released lesson on the next
foreground sync or refresh, and the caregiver sees completion the same way.

After the core pilot is stable, remote notifications can provide:

- Caregiver: **A listener finished a lesson.**
- Listener: **Your next lesson is ready.**

Use generic lock-screen copy with no nickname, artist, track, reflection, or content-note detail. The
notification payload carries only an opaque assignment/event ID, which is authorized after the app
opens. Register tokens per device membership and invalidate them on revoke/sign-out.

The current `expo-notifications` configuration explicitly disables remote notifications. Enabling
them requires updating `app.json`, credentials, server delivery, permission copy, a fresh native build,
and physical-device tests. Do not combine that native change with the first database migration.
Device-local continuation reminders in Listener mode target only the active assignment and cancel when
the listener is waiting.

Notification delivery is an enhancement, never a sync requirement. APNs and FCM tokens are separate
per-device delivery endpoints mapped to the same membership/event model, so an Android completion can
notify an iOS caregiver and an iOS completion can notify an Android caregiver without changing the
assignment transaction.

## Authorization matrix

| Capability | Local family | Caregiver | Listener |
| --- | ---: | ---: | ---: |
| Browse built-in routes and installed packs | Yes | Yes | No |
| Install/update packs | Yes | Yes | No |
| Manage a child's approved queue | N/A | Yes | No |
| Change lane/providers/auto-release | Yes | Yes | No |
| View current released lesson | Yes | Preview | Own child only |
| View completed lessons | Yes | Per child | Own child only |
| Mark current lesson complete | Yes | Preview only | Own active assignment |
| Read/write crate | Yes | Per child | Own child only |
| Read family-visible reflections | Yes | Per child | Own child only |
| Pair/revoke devices | No account | Yes | No |
| Export/delete cloud family data | Local data | Yes | No |

## Delivery plan

### Phase 0 — decisions, threat model, and prototype contract (resolved 2026-11-24)

- ~~Confirm the connected audience/age floor, family-visible reflection copy, caregiver recovery
  method, data-retention period, support contact, and deletion promise.~~ Done — see
  `docs/CONNECTED_FAMILIES_PHASE0.md`.
- Get qualified privacy/store review before collecting child-linked cloud data or marketing the app as
  child-directed. **Still required before Phase 2 ships** — Phase 0's decisions are a design-time
  record, not that review.
- ~~Write a short threat model covering stolen pairing codes, stolen child devices, token extraction,
  cross-family reads, queue tampering, offline revocation, and abusive anonymous-account creation.~~
  Done — see the threat-model table in `docs/CONNECTED_FAMILIES_PHASE0.md`.
- ~~Create wireframes for caregiver child/queue/device screens and the three listener tabs.~~ Skipped
  deliberately: Phase 1's actual route shells against fixture data serve this purpose instead.
- Finalize the exact-destination policy; do not ship unattended provider searches. Already specified
  in this document's "Provider and content safety" section; no changes needed.
- ~~Define feature flags and a server-side kill switch...~~ Mechanism chosen (a small
  `feature_flags` row read at foreground/sync) — see `docs/CONNECTED_FAMILIES_PHASE0.md`. Exact table
  design happens in Phase 2.

Exit: product/privacy decisions are signed off, the release contract is approved, and no open decision
can change the schema's ownership model. **Met for Phase 1's local-only scope** — Phase 2 must still
re-verify against a qualified privacy/store review before any real backend collects child-linked data.

### Phase 1 — domain model and role shells, still local

- Add strict schemas for device mode, child profiles, assignments, queue positions, release eligibility,
  destination approval, sync revisions, and outbox mutations.
- Implement and exhaustively test the assignment state machine and pure auto-release selector.
- Split route shells with protected navigation while continuing to use local fixture data.
- Build caregiver queue/device mock screens and Listener Now/Completed/Crate against an in-memory
  connected repository.
- Reuse the existing `LessonFlow`, but pass an explicit capability object so Listener mode cannot open
  unapproved destinations, change content, or navigate to the catalog.

Exit: one binary can switch between fixture caregiver/listener roles, direct links are guarded, and all
auto-release edge cases pass without a backend.

### Phase 2 — backend, auth, pairing, and authorization

- Create Supabase local development configuration and committed migrations.
- Add caregiver auth, anonymous listener-device auth, native session persistence, recovery, sign-out,
  and revoked-session handling.
- Create the proposed schema, grants, RLS policies, transactional RPCs, pairing rate limits, and cleanup
  jobs.
- Implement QR/manual pairing with caregiver confirmation and device revocation.
- Add pgTAP/RLS tests using at least two families, two children in one family, a revoked device, and an
  expired/reused challenge.
- Add SQLite caches, outbox, foreground sync, retry/backoff, and migration/import preview.

Exit: a caregiver can pair and revoke a second physical installation, and the child device cannot read
any unassigned or sibling data even with hand-written API requests.

**Implementation status:** Complete in code. SQLite snapshots/outbox upload mutations in order before
pulling the authoritative revision, listener sessions rehydrate after restart, revoked membership
changes route mode, and local-family import is previewed and idempotent. Native/offline acceptance
testing remains under the release gates below.

### Phase 3 — manual release vertical slice

- Convert the current Lesson Plan UI into a child-scoped approved queue while preserving local mode.
- Support core and installed-pack content references with pinned versions.
- Add content-note acknowledgement and exact-destination/no-link approval per assignment.
- Implement Approve & add, reorder, Release now, complete, waiting, completed archive, skip, withdraw,
  and reopen.
- Sync child progress, crate entries, and clearly family-visible reflections.
- Add export/delete/unlink flows covering both local cache and cloud records.
- Exercise the complete flow on two physical devices with airplane mode and app restarts.
- Exercise the vertical slice in both cross-OS directions: iOS caregiver → Android listener and
  Android caregiver → iOS listener.

Exit: with auto-release off, a parent can manually release exactly one lesson; the child completes it,
sees it in Completed, keeps their crate, and waits until the parent manually releases another.

**Implementation status:** Complete in code and in rollback-only multi-identity Postgres tests. The UI
supports core and installed-pack references, exact-recording or listen-together approval, every
assignment transition, family-visible reflections, stage progress, crate sync, export/delete/unlink,
and caregiver preview. The two-device/cross-OS physical acceptance run remains outstanding.

### Phase 4 — automatic release

- Add the per-child setting, confirmation copy, and queue preview.
- Implement `complete_assignment` and `reconcile_active_assignment` as idempotent locked transactions.
- Surface blocked-first-item reasons and never skip them silently.
- Reconcile offline completion, simultaneous caregiver actions, repeated taps, and stale assignment
  revisions.
- Update listener local reminders when active assignment changes.
- Add audit events for setting changes and automatic/manual releases.

Exit: with the setting on, completing one lesson activates exactly the first eligible approved lesson;
with it off, none is activated. This remains true under concurrent and replayed requests.

**Implementation status:** Complete in code and database tests. Postgres locks the child row, the
partial unique index enforces one active lesson, mutation receipts make replays idempotent, the first
blocked queue item never gets skipped, audit events cover releases/settings, and the server-side kill
switch can disable automatic release. Physical concurrency/offline acceptance remains outstanding.

### Phase 5 — pilot hardening and optional remote notifications

- Add generic remote notifications only if pilot families need immediate cross-device awareness.
- Complete VoiceOver/TalkBack, Dynamic Type, reduced-motion, keyboard, 320px-width, and offline-state QA.
- Run dependency, RLS, pairing, token/revocation, export/deletion, backup/restore, and native upgrade tests.
- Add privacy-respecting operational monitoring for sync failures, pairing failures, and blocked releases;
  never log reflection/crate text, pairing secrets, tokens, or child nicknames.
- Pilot with trusted caregiver/child pairs and measure task success and support burden, not child
  engagement pressure.

Exit: release/privacy review is complete, two-device acceptance tests pass, account deletion is
verified, and the server kill switches are documented and tested.

**Implementation status:** In-repository hardening is complete. Migration 0008 adds write-only,
allow-listed operational monitoring with no free-form payloads and family-delete cascade; the client
reports categorical sync/pairing/blocked-release outcomes and queues offline sync failures without
capturing user content. Connected screens now expose headings/selection states and descriptive pairing
code/QR labels to assistive technology, avoid scale motion, and use cross-platform keyboard avoidance.
The Phase 5 SQL suite tests monitoring privacy, cross-family reads, revoked writes, hard deletion and
both server kill switches. The pilot runbook defines aggregate-only monitoring, incident controls,
the physical two-device matrix, accessibility/offline/upgrade checks, and isolated full-database
backup/restore procedure. Remote push remains off pending actual pilot need. The external exit remains
open until the qualified review, trusted-family pilot, physical iOS/Android matrix, deletion check and
isolated backup/restore drill are performed and signed off.

### Phase 6 — multiple children and caregivers (done 2026-11-24)

- ~~Expose multiple child profiles using the already child-scoped schema.~~ Already true before
  this phase — every table was keyed by `child_id`, not family-single-child, and Phase 3/4's own
  tests already exercised two/three children in one family with no cross-child leakage.
- ~~Add invitations for a second permanent caregiver with explicit family-owner approval.~~ Done:
  `create_family_invitation`/`accept_family_invitation` — the owner's act of inviting *is* the
  explicit approval; acceptance requires the invited email to match the caller's own verified,
  non-anonymous email, and that identity to not already belong to a family.
- ~~Define whether all caregivers have equal queue/device/deletion power or introduce owner/
  caregiver distinctions.~~ Decided: exactly one `owner` per family at all times (a partial unique
  index enforces this), who alone can invite, remove, transfer, or delete; every caregiver
  (including the owner) has equal day-to-day power over every child.
- ~~Add transfer/recovery rules; never let a child-device identity promote itself.~~ Done:
  `transfer_family_ownership` (owner-only, target must already be an accepted caregiver),
  `remove_caregiver`, `leave_family` (owner must transfer first). `create_family` and
  `accept_family_invitation` both reject an anonymous (listener-device) identity outright via
  `assert_not_anonymous()`.

Exit: each child has independent lane, queue, active assignment, auto-release preference, completed
archive, crate, reflections, and devices, with no cross-child leakage. **Met** — proven by
`supabase/tests/connected_multi_caregiver.sql` (rollback-only, run against the live local instance)
and the pre-existing Phase 3/4 sibling-isolation tests.

## Required tests

### Domain and database

- Auto-release off/on, empty queue, no active lesson, one/many queued lessons.
- First queue item ineligible because of lane, content withdrawal, app version, notes, or destination.
- Toggle on with no active lesson, toggle off with an active lesson, reorder around active.
- Duplicate completion mutation, simultaneous completion requests, and simultaneous manual release.
- Skip/withdraw/reopen and lane changes without creating two active assignments.
- Content/pack update keeps pinned assignments resolvable or blocks with an actionable reason.
- RLS isolation across families, sibling children, revoked devices, anonymous identities, and every CRUD
  operation—not just reads.
- Pairing expiry, wrong code, rate limit, reuse, caregiver rejection, cancellation, and claim race.

### Sync and offline

- Complete offline, restart, reconnect, upload once, and receive one next assignment.
- Parent revokes/replaces while the child is offline; next sync removes access without erasing unrelated
  completed/crate data.
- Out-of-order and retried crate/reflection mutations preserve content and surface real conflicts.
- Fresh install, app upgrade from local-only schema, sign-out, account recovery, device replacement,
  and cloud deletion.
- No network at launch still opens the last authorized active/completed cache with an honest last-sync
  state.

### UI and end to end

- Local family mode is unchanged when Connected Families is disabled.
- Listener direct links cannot open queued, skipped, withdrawn, other-child, or unknown assignments.
- Caregiver preview uses listener capabilities and cannot accidentally complete the real assignment.
- External provider actions are absent without an exact approved destination.
- Two-device Maestro/manual flows cover pairing, manual release, automatic release, waiting, completion,
  crate, revoke, export, and delete.
- The complete two-device matrix runs with iOS caregiver → Android listener, Android caregiver → iOS
  listener, iOS → iOS, and Android → Android. The two cross-OS directions are release-blocking; same-OS
  pairs may use a smaller regression pass after the first full certification.
- Notification taps reauthorize assignment access instead of trusting payload content.

## Release gates and definition of done

Connected Families is ready for a public release only when:

- Local family mode still passes all existing tests and works without an account.
- Every cloud table has reviewed grants, RLS, indexes, and cross-family tests.
- One-active-assignment and idempotent auto-release are enforced by Postgres constraints/transactions.
- Child devices receive no child email, exact birth date, public profile, unapproved lesson, changing
  provider search, or secret/service key.
- Reflection visibility is explicit before save.
- Pair, revoke, export, unlink, recover, and delete work on physical iOS and Android devices.
- Pairing, sync, manual release, automatic release, completion, and crate/reflection propagation pass
  on physical devices in both iOS caregiver → Android listener and Android caregiver → iOS listener
  directions.
- Offline limitations, especially non-instant revocation and network-required next release, are stated
  honestly in the UI.
- App Store/Google Play disclosures and the privacy policy match the actual SDK and server behavior.
- `npm run lint`, `npx tsc --noEmit`, `npm test`, `npx expo-doctor`, native exports, RLS tests, and the
  two-device acceptance suite pass.

## Documentation references checked for this plan

- Expo SDK 58 reference: <https://docs.expo.dev/versions/v58.0.0/>
- Expo Router protected routes: <https://docs.expo.dev/router/advanced/protected/>
- Expo linking: <https://docs.expo.dev/linking/into-your-app/>
- Expo SecureStore SDK 58: <https://docs.expo.dev/versions/v58.0.0/sdk/securestore/>
- Expo push notifications: <https://docs.expo.dev/push-notifications/overview/>
- Supabase Auth for React Native: <https://supabase.com/docs/guides/auth/quickstarts/react-native>
- Supabase anonymous sign-ins: <https://supabase.com/docs/guides/auth/auth-anonymous>
- Supabase Row Level Security: <https://supabase.com/docs/guides/database/postgres/row-level-security>
