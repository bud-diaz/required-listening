# Handoff

> **Keep this file current.** Update it in the same commit as any change: refresh **Current state**,
> add a line to the top of **Log**, and rewrite **Next step**. Anyone (person or agent) picking up the
> work should be able to start from here without reading the whole history.

Plan of record: [`docs/APP_PLAN.md`](docs/APP_PLAN.md) · Connected Families:
[`docs/CONNECTED_FAMILIES_PLAN.md`](docs/CONNECTED_FAMILIES_PLAN.md) · Source guide:
`docs/Required_Listening_11-5.pdf`

---

## Current state

**Phase:** Phase 2 (full-catalog conversion). Installed and visually verified on a real iPhone; lesson
content and overall publication status for the original 10 routes are author-approved and unchanged.
The 909-page unit catalog import still produced 60 additional strict draft routes (skipping eight
overlaps with the existing curriculum), but as of 2026-11-18 those routes are **no longer seeded into
the app** in either development or production — `src/content/index.ts`'s `RAW_UNITS` seeds only the
10 approved units, and the route directory/Home carousel show exactly those 10. The 60 catalog-drafts
files remain on disk as unseeded, strict-schema-valid source material for Lesson Packs (covered by a
standalone test), to be bundled into further packs the same way Pack 01 and Pack 02 were.
Unverified tracks publish only behind a repeated parent-preview requirement.
The app display name is **Listening Required**; the book/curriculum title remains *Required Listening*.
Phase 0 (product, rights and safety decisions) and the byline are still open and need the author.
**Connected Families: Phase 0 is resolved and Phase 1 (local-only domain model, repository, store,
and route shells) is implemented and verified in-browser.** The plan keeps one app and preserves the
current account-free local mode while adding authenticated Grown-up and child-scoped Listener modes,
two-device pairing, per-child approved queues, exactly one active lesson, completed lessons and crate,
an optional default-off automatic release setting enforced by an idempotent server transaction, and
release-blocking cross-OS support in both iOS caregiver → Android listener and Android caregiver → iOS
listener directions.
See `docs/CONNECTED_FAMILIES_PLAN.md` for the full plan and `docs/CONNECTED_FAMILIES_PHASE0.md` for
the resolved audience/age floor, reflection-visibility default, caregiver recovery method, retention
period, support contact, feature-flag mechanism, and threat model. Phase 2's real backend/auth/pairing
still needs a qualified privacy/store review against the actual schema before it ships — Phase 0 here
is a design-time decision record, not that review. **No cloud child data or backend exists yet** —
everything below is local/in-memory only, scoped to one app process.
Implemented: `src/domain/connected-family.ts` (roles, device mode, child profile, device membership,
pairing-challenge lifecycle with expiry/rate-limit/claim/approve), `src/domain/assignments.ts` (the
full `queued/active/completed/skipped/withdrawn` state machine, the pure auto-release reconciliation
selector mirroring the planned `reconcile_active_assignment`/`complete_assignment` transactions,
idempotent completion via a mutation-id set, and `resolveListenerAssignmentAccess` guarding listener
direct/notification links), `src/domain/assignment-content.ts` (eligibility/content lookup against
the real catalog), `src/domain/capabilities.ts` (threaded into `LessonFlow` as an optional prop so
Listener mode can't open an unapproved provider destination), an in-memory
`ConnectedFamilyRepository`, and `useConnectedFamilyStore`. Route shells: `/connect` and
`/connect/pair` (opt-in entry from Grown-up Settings, plus a one-device demo of the pairing
lifecycle — generate code → claim → explicit caregiver approval, since there's no second physical
device or Universal Links yet), `/caregiver/children` (+ `[childId]`, `queue`, `devices`, `preview`),
and `/listener/(tabs)` (Now/Completed/My Crate) plus `/listener/lesson/[assignmentId]` for guarded
direct links. New assignments default to a "listen together" destination; approving an exact provider
link is deferred to Phase 3 per the plan.
**Verified by actually running the app in a browser**, not just typecheck/lint/tests: full
caregiver→pairing→listener flow (create family/child, approve a lesson, manual release, auto-release
toggle-then-approve releasing immediately, pairing wrong-code/retry/approve, listener completing a
lesson, Completed-tab replay, crate add). This found and fixed two real bugs: an Expo Router route
collision (`[childId].tsx` beside a `[childId]/` directory caused an infinite remount loop) and
unstable zustand selectors (`?? []` fresh-array fallbacks broke `useSyncExternalStore`'s equality
check, same failure mode) — both are exactly the kind of bug `npx tsc`/`expo lint`/`vitest` cannot
catch. Also found and fixed a correctness gap against the plan: `setAutoRelease`,
`approveAndAddAssignment`, `skipAssignment`, and `withdrawAssignment` now all trigger reconciliation
afterward (previously only `completeAssignment` did), matching the plan's full trigger list for
`reconcile_active_assignment`.
69 new tests across `tests/assignments.test.ts` (45), `tests/connected-family.test.ts` (12),
`tests/connected-family-repository.test.ts` (6), and `tests/connected-family-store.test.ts` (6) —
272 total, up from 203 pre-Connected-Families; `npx tsc --noEmit`, `npx expo lint`, and both web/iOS
`expo export` all pass with the new routes bundled in.
Not yet built from Phase 1: cross-device Universal Links, the exact-destination approval UI, and
the full `LessonFlow` reuse for Listener mode (Listener currently renders lesson content read-only
via a separate `AssignmentLessonCard`, not the shared `LessonFlow` component, since wiring
`LessonFlow`'s local-family-coupled reflection/explored-state logic through a child-scoped data
source is a larger refactor than Phase 1's scope — flagged for Phase 3).

**Phase 2 (real Supabase backend, auth, and QR pairing) is now live against the user's local
self-hosted Supabase instance** (`/home/bud/supabase`, the official self-host docker-compose stack —
not a per-project `supabase start`). Scope was deliberately narrowed to match the plan's own Phase
2/3 split: family/child/device-membership/pairing are fully real; assignments/crate/reflections
stay on the Phase 1 in-memory fixture until Phase 3 wires their sync (see `supabase/README.md`).
- **Schema**: a dedicated `connected_families` Postgres schema (not `public`), so it coexists safely
  with whatever other apps already use this shared instance. Six migrations under
  `supabase/migrations/` (no Supabase CLI involved — applied directly via `docker exec supabase-db
  psql`): the full proposed table set, RLS policies on every table (separate select/insert/update/
  delete policies, a partial unique index enforcing one active assignment per child), and RPCs for
  family creation/deletion and the complete pairing lifecycle (create/claim-by-id/claim-by-code/
  approve/reject/cancel/revoke/cleanup).
- **Two real cross-instance issues found and fixed**, not just my own code: (1) enabling anonymous
  auth (`ENABLE_ANONYMOUS_USERS=true`, needed for listener-device identities) is a global GoTrue
  setting on this shared instance, confirmed with the user before flipping it; (2) an unrelated
  app's existing `public.handle_new_user()` trigger inserted into its own `profiles` table (NOT NULL
  email) on every new `auth.users` row, which broke anonymous sign-in — patched to skip emailless
  users, confirmed with the user first since it touches another project's function.
- **A real secret-exposure incident**: an early `sed` edit to the shared instance's `.env` triggered
  the harness's own "file changed externally" notification, which dumped the *entire* file —
  including `POSTGRES_PASSWORD`, `JWT_SECRET`, `SERVICE_ROLE_KEY`, the private EC signing key, and
  several other secrets — into this session's context/transcript. Flagged to the user immediately;
  they chose to continue without rotating (local-only instance). Consider rotating
  (`utils/generate-keys.sh` / `utils/add-new-auth-keys.sh` in `/home/bud/supabase`, then `docker
  compose up -d`) if this transcript is stored anywhere that's a concern.
- **Client**: `@supabase/supabase-js`, `react-native-url-polyfill`, `expo-secure-store` (session
  storage, chunked — see `src/data/secure-store-adapter.ts` — since a session can exceed one
  Keychain entry's safe size), `react-native-svg` + `react-native-qrcode-svg` (QR generation),
  `expo-camera` (QR scanning). `EXPO_PUBLIC_SUPABASE_URL`/`EXPO_PUBLIC_SUPABASE_ANON_KEY` live in
  `.env` (gitignored; `.env.example` has placeholders) and are safe to ship (publishable anon key).
  `src/stores/connected-family-store.ts` branches on whether those env vars are present: real
  backend (`src/services/connected-family-backend.ts`) when configured, Phase 1 fixture otherwise
  (`vitest` never sets them, so all 272 existing tests kept passing unmodified) — and the backend
  module is imported *dynamically* inside the store, not statically, because a static import
  transitively pulls in `react-native`/`expo-secure-store`, which breaks under Vitest's plain-node
  environment (Flow syntax it can't parse). Caregiver auth is email OTP
  (`src/app/connect/sign-in.tsx`); listener auth is anonymous sign-in, triggered automatically on
  first claim attempt.
- **Real QR pairing**: `/connect/pair` (caregiver: pick a child, generate a code, see it rendered as
  both text and a QR via `react-native-qrcode-svg`, poll the challenge's status every 2.5s, approve/
  reject once claimed) and `/connect/join` (listener: scan via `expo-camera`'s `CameraView` or type
  the code by hand, claim by code alone — no challenge UUID needed, since `claim_pairing_challenge_by_code`
  looks it up by hash — then "I've been approved, continue" re-discovers its own child binding via
  `my_active_device_membership()` rather than trusting anything client-side).
- **Verified against the live instance**, not a mock: two separate Supabase sessions (one real
  email+password-authenticated caregiver standing in for OTP, one genuinely anonymous listener)
  exercised family/child creation, cross-family RLS isolation (0 rows, confirmed by also checking
  the DB directly — an RLS-blocked UPDATE returns success with 0 rows affected, not a thrown error,
  which the first test run surfaced as a false "bug"), pairing by both challenge-id and by-code,
  wrong-code/rate-limit/expiry/reuse-after-approval paths, device approval, and revocation. In the
  browser: `/connect` correctly reports "Backed by your Supabase project," `/connect/sign-in`
  surfaces a clear error instead of hanging (this instance's SMTP isn't wired to anything real),
  `/connect/join`'s anonymous sign-in and wrong-code error path both ran for real (confirmed 3 real
  anonymous `auth.users` rows afterward), and `/connect/pair`'s non-caregiver guard renders
  correctly.
- **Not verified this session** (both require things outside this sandbox, flagged the same way
  prior native-only features were): the caregiver email-OTP screen end-to-end (needs real SMTP or a
  local mail-catcher — this instance has neither configured), and QR **scanning** specifically
  (needs a fresh native build and a real camera; QR *generation* is plain SVG/web-safe and was
  confirmed to bundle and the scan-permission gate to render without crashing).
**Lesson Packs Phase 2 is complete and live in production.** Pack 01 — The Soul Foundation bundles
its five requested units (per `docs/req_packs.md`); Pack 02 — The New Wave bundles catalog-drafts
units 11–15 (Drake, Future, The Weeknd, Young Thug, Wale) in their existing catalog order — its
title/theme/summary were drafted copy since this grouping doesn't match any `docs/req_packs.md`
pack. bud-diaz reviewed and approved all 10 source units across both packs on 2026-11-18: every
adapted Notice/Talk/Activity prompt moved to `approved-adaptation`, and each pack's own
`review.status` is `approved` (reviewedBy `bud-diaz`). Track clean-version status was intentionally
left `unverified` throughout — that's a valid, schema-legal steady state (caregiver preview required
before every provider search), not an approval blocker. **Both packs now ship with
`developmentOnly: false`** and are deployed to `paperweighthq.com` — `catalog.v1.json` and both
`pack.json` manifests are live and verified byte-exact/SHA-256-exact against production (via
[paperweight-systems-web#17](https://github.com/bud-diaz/paperweight-systems-web/pull/17) and
[#18](https://github.com/bud-diaz/paperweight-systems-web/pull/18), the latter re-publishing both
manifests after the `developmentOnly` flip changed their bytes/hash). `npm run pack:build` rebuilds
every pack and upserts each one's entry in `src/content/packs/catalog.remote.v1.json` by `packId`
without disturbing others. **On-device verification against production is complete** (2026-11-20, on
"CJ's iPhone 2" running a fresh EAS development build with `expo-crypto`/`expo-file-system`
compiled in): fresh install of both packs, offline launch, a failed download cleanly retried, and
removal/reinstall reconnecting prior explored/reflection state. Pack-activated routes were also
confirmed live on Home and the Artist Directory. Lesson Packs Phase 2 is fully closed; Phase 3 is not
planned yet.
Native lesson-pack modules are loaded on demand so the previously installed development client can
still boot and use bundled content; remote pack downloads require a fresh native build containing
Expo Crypto and Expo FileSystem.

**Lesson continuation reminders are implemented locally.** The device-local 24-hour inactivity nudge
is enabled by default, but the app waits until the family marks its first lesson explored before
requesting the operating system's notification permission. The caregiver can independently turn the
nudge off in Grown-up Settings.
Recurring reminders remain optional, with selected weekdays and morning/afternoon/evening times.
Notification taps deep-link to the same next unfinished route/lesson as Home (or its required
briefing). There is no in-app inactivity toast. Schedules are rebuilt as progress changes, canceled
when disabled or when family data is deleted, and never request a push token or upload activity.
`expo-notifications` is configured with remote notifications disabled, so a fresh native
development/release build is required before on-device reminder testing; older clients still boot
because notification loading is guarded.

**Signed build installed and verified on-device**
- Device "CJ's iPhone 2" (UDID `00008110-000974400A23A01E`) is registered on the Apple team
  (6PA43G2WVX, Rolling Woods Media, LLC — same team/credentials used for the `/4lake` project;
  `xtool auth status` and EAS both authenticate against it).
- `expo-dev-client` was added as a dependency so the EAS `development` profile's dev client works.
  Committed in `a9bc012` along with `ITSAppUsesNonExemptEncryption`.
- EAS build `849aa32e-564a-4ed7-95ce-7311e07a2208` (`eas build --platform ios --profile development
  --non-interactive --wait`) and installed via `xtool install --usb --udid
  00008110-000974400A23A01E <path-to-ipa>`. Rebuild with the same `eas build` command if a fresh
  `.ipa` is needed — device credentials are already provisioned, no re-registration required.
- The Sound Traffic System worktree was built as EAS development build
  `26580b41-dc6d-452d-a184-72e680075f34` and installed successfully over USB on 2026-11-11. The
  author completed the on-device visual walkthrough and approved the direction on 2026-11-11.
  VoiceOver, Dynamic Type, keyboard-clearance, and destructive-flow checks are still pending.
- Dev client connects to Metro (`npx expo start --dev-client`) via manual LAN URL entry
  (`<host-LAN-IP>:8081`) when Bonjour auto-discovery hides the server.
- The currently installed development client predates the Phase 2 `expo-crypto` dependency. A static
  import originally caused an `ExpoCrypto` startup error; the on-demand import fix lets that client
  boot from Metro. Rebuild the native client before testing remote pack verification.
- On-device walkthrough (2026-11-05): onboarding, a lesson's Listen step, and the provider-link
  hand-off (confirmation sheet → "Open <Provider>" → search opens in the external app) all
  confirmed working by the author.

**What works**
- Expo SDK 58 + Expo Router app; routes in `src/app/`.
- SDK 58 dependencies are aligned with Expo's compatibility map; `expo-doctor@1.21.8` passes all
  20 project checks.
- Sound Traffic System visual identity across Home, route directory, unit hub, lesson stages, crate,
  onboarding, settings and About. Briefing is yellow; Listen blue; Notice orange; Talk green; Crate red.
- Launcher, Android adaptive/themed, and web favicon assets now use the supplied yellow-and-black
  hand-and-cassette artwork; the original 1254px source is preserved under `docs/`.
- Reusable signage components live in `src/ui/signage/`, including the accessible four-way lesson
  placard, route badges, sign panels/buttons, record signs, context notes and stage-safe screens.
- Setup for grown-ups (nickname, emoji avatar, listening lane, allowed music services, content note).
  Spotify and Apple Music remain the defaults; YouTube Music and regular YouTube are separate,
  optional providers.
- Initial setup now flows into a persistent three-page Field Manual gate covering “Intro,” “A Note
  on This Guide,” and “We're not archiving careers.” Existing installs see it once after updating,
  completed families skip it thereafter, and protected routes prevent direct-link bypasses.
- Home with a cross-unit route carousel and Family Replay; the card starts on the first unfinished
  artist and supports horizontal swipes plus accessible previous/next controls across the 10 core
  routes plus any installed-pack artist with at least one lesson in the family's Lesson Plan (see
  `src/domain/routes.ts`). Artist Directory shows the same combined route list. Home's action row is
  Artist directory / My crate / Family replay; Lesson Plan and Lesson Packs entry points moved to
  About (see below).
- All 10 unit hubs use a persistent three-step briefing gate: families explicitly check off the
  artist/why page, passed-down track + Younger Listener picks, and unit briefing before checkpoints
  unlock. Locked lesson deep links return to the briefing; unlocked hubs retain review links to all
  three sections.
- Lesson flow: Read → Listen → Notice → Talk (feelings + saved thought) → Crate (add song, mark
  explored), with one persistent five-step navigation strip; the duplicate compact stage strip was
  removed after on-device review, and the remaining strip uses a consistent black outer border.
  After a lesson is marked explored, its Crate stage offers a next-lesson button unless it is the
  last lesson visible on the family's current lane. Completing every lane-visible lesson reveals
  both the optional Final Project and the next-route action; the final route returns to the Artist
  Directory instead.
- Each route now has an optional Final Project workspace with one private saved response (up to
  3,000 characters), optional multi-select early/later track picks, and a next-route action. The
  workspace remains available only while the route is complete for the family's current lane.
- My Crate (Build Your Own Crate steps 1–3, duplicate check, private share via share sheet). When a
  lesson supplies a song, the add form shows only that selection and a “Choose a different guide
  song” action instead of forcing the family to scroll through the full catalog.
- About tab with the guide's front matter (no byline); every Field Manual section is an accessible,
  independently collapsible accordion that starts closed. Sections follow Intro → A Note on This
  Guide → We're not archiving careers → To my son. The Get the Guide panel follows the accordions;
  its side-by-side Paperweight-logo and book-icon buttons link to the Paperweight Required Listening
  page and requested Amazon search. Of the three placeholder slots beneath them, the first is now a
  live Lesson Plan button (shows the count of distinct artists with a planned lesson, not lesson
  count) linking to `/plan`; the other two remain disabled future-link placeholders. Lesson Packs
  stays reachable from the Lesson Plan screen's "Browse lesson packs" button.
- Grown-up settings: change lane/providers, export data, delete all.
- Outbound links open a provider *search* after a confirmation sheet; hosts are exactly allow-listed.
  Every unverified track is labeled “Parent preview required,” and that warning repeats before every
  search because results can change. No verification choice is stored and no audio is hosted.
- Storage: Expo SQLite on iOS/Android; browser storage on the web preview. Unit briefing
  acknowledgements and Final Project responses persist, export, survive older snapshots, and clear
  with Delete All.
- Lesson Packs Phases 1 and 2 are implemented end to end. Pack 01 — The Soul Foundation is generated
  from Al Green, Teddy Pendergrass, Ronald Isley, Frankie Beverly & Maze, and Chaka Khan as five
  sections / 50 ordered lessons. The first-party catalog uses only `https://paperweighthq.com`, caches
  successful checks for 24 hours, enforces size/app/editorial gates, downloads through a temporary
  cache file on native, verifies SHA-256 before strict parsing, and atomically preserves the prior
  installed version through failed updates. Browse/detail UI includes refresh, progress, retry,
  update, offline fallback, storage, and removal states. Installed packs work fully offline and feed
  the ordered Lesson Plan and existing five-stage lesson flow. Pack 1 and the short demo remain
  development-only pending editorial approval and host deployment.
- Canonical copy-ready content templates live in `docs/content-templates/` for standalone lesson
  blocks, 10-lesson core units, and flexible lesson packs. Their README is the required authoring and
  review checklist. Tests parse every template against the live strict schemas, which now reject
  undeclared fields, unsafe younger-lane tracks, missing caregiver context, duplicate IDs, broken
  references, misnumbered lessons, and approval records that still contain adapted draft prompts.
- The full `docs/Unit-catalog.pdf` source and reproducible `scripts/import-unit-catalog.mjs` importer
  produce one strict JSON file per new route under `src/content/artists/catalog-drafts/`, a static
  import index, and a consecutive 70-route catalog without changing the existing 10 units. The import preserves source page ranges, keeps
  new reviews in draft, marks provider versions unverified, normalizes the four 9/11-lesson
  exceptions to 10 lessons, and gives six units without named younger picks an explicit caregiver-
  selected instrumental fallback. `docs/UNIT_CATALOG_IMPORT.md` records the audit queue.
- EAS project `29bd2171-ae38-4f5e-b974-cb451d0339ab` is linked to the `bud-diaz` account. `eas.json`
  defines an internal-distribution iOS development-client profile.
- ESLint is configured (`eslint.config.js`); JSX copy and schema type/value declarations lint cleanly.
- The lesson-pack architecture, completed local vertical slice, and remaining verified-download work
  are documented in `docs/LESSON_PACKS_PLAN.md`.

**Content status**

| Item | Status |
| --- | --- |
| Unit 1 Chief Keef (`src/content/artists/01-chief-keef.v1.json`) | Approved 2026-11-07 by bud-diaz |
| Units 2–10 (`src/content/artists/remaining-units.v1.ts`) | All 90 lessons and overall units approved 2026-11-12 by bud-diaz; unverified tracks require parent preview |
| Full catalog import (`src/content/artists/catalog-drafts/`) | 60 units / 600 lessons; strict-schema valid; unseeded (not part of the live app). 10 (Al Green, Teddy Pendergrass, Ronald Isley, Frankie Beverly & Maze, Chaka Khan, Drake, Future, The Weeknd, Young Thug, Wale) reviewed/approved via Packs 01–02; their own `review.status` field stays `draft` by design (a build-time tripwire, not a publication gate — see Pack build pipeline). 50 remain draft, awaiting further packs |
| Pack 01 — The Soul Foundation | 5 source units / 50 lessons bundled; strict-schema and digest valid; reviewed and approved 2026-11-18 by bud-diaz; **live in production** at paperweighthq.com |
| Pack 02 — The New Wave | 5 source units (units 11–15) / 50 lessons bundled; strict-schema and digest valid; reviewed and approved 2026-11-18 by bud-diaz; **live in production** at paperweighthq.com |
| Front matter, Build Your Crate | Draft: needs author review |

All 10 units and their lane-appropriate tracks now appear in production. Units 2–10 record lesson
approval separately from their overall unit review; their app-specific Notice/Talk prompts are marked
`approved-adaptation`. An `unverified` selection is not represented as clean: it carries
`requiresCaregiverPreview`, and the app asks a grown-up to preview the exact provider result every time.

**Units 2–10 review resolution (2026-11-12)**
- bud-diaz reviewed and approved the lesson content across all nine newly converted units.
- Every app-specific Notice/Talk prompt moved from `adapted` to `approved-adaptation`, preserving
  provenance without implying that the wording came directly from the PDF.
- Overall unit status is `approved`. Track-version judgment stays with the caregiver: unverified
  tracks remain visibly flagged in track rows and again before every outbound provider search.

**Unit 1 review resolution (2026-11-07)**
- All 19 `adapted` Notice/Talk prompts approved as drafted; `source` flipped to `"guide"`.
- 5 tracks (Earned It, Everyday, John Madden, Kay Kay, Kobe) had `cleanVersionStatus: "unverified"`
  — the author had not actually checked a streaming service for a clean edit, so rather than
  claim one exists, these were set to `explicit` (same treatment as the unit's other explicit
  tracks). Earned It and Everyday were Younger Listener picks and moved to the guided lane as a
  result; the unit's Younger Listener picks are now just the two instrumentals
  (`love-sosa-instrumental`, `citgo-instrumental`).
- `review` set to `{"status": "approved", "reviewedAt": "2026-11-07", "reviewedBy": "bud-diaz"}`.
- Byline was **not** decided — `catalog.v1.json`'s `byline` stays `null`, unattributed, per the
  existing plan default.

**Checks (latest run 2026-11-24)**
- 2026-11-24 lesson reminders: `npm run lint`, `npx tsc --noEmit`, and `npm test` pass (203/203,
  including next-lesson targeting, briefing routing, reminder schedule validation, and exact 24-hour
  device-notification timing, default-on inactivity preference, and legacy combined-toggle migration).
  `npx expo config --type public` resolves the local-only notifications plugin;
  `npx expo install --check` reports dependencies current from the SDK 58 local compatibility map
  (network validation unavailable); web and iOS exports pass at 974 and 1,414 modules respectively.
- 2026-11-20 icon refresh: `npm run lint` and `npx tsc --noEmit` pass; `npx expo config --type
  public` resolves the new 1024px launcher icon, safely inset Android adaptive foreground, 432px
  themed-icon mask, and 48px web favicon.
- `npm run lint`: pass
- `npx tsc --noEmit`: pass
- `npm test` (Vitest): 189/189 pass, including Pack 1/Pack 2 assertions for `review.status: approved`
  and `developmentOnly: false`, a production-acceptance test for `validateDownloadedPack` (plus a
  test that a pack whose own manifest is still development-only/unapproved is still rejected even in
  production), a standalone strict-schema check of the 60 unseeded catalog-drafts units,
  `tests/routes.test.ts` coverage for core/pack route activation and planned-unit counting, all
  templates, catalog/digest guards, links, lane/review gates, and content references.
- `npm run pack:build`: pass; reproducibly (and idempotently — reruns produce byte-identical output)
  emits a 111,768-byte Pack 1 artifact and a 131,119-byte Pack 2 artifact, each with a matching
  SHA-256 catalog digest upserted into `catalog.remote.v1.json` by `packId`.
- **Production deployment verified directly against `paperweighthq.com`** (not just a Vercel preview):
  fetched `catalog.v1.json` and both `pack.json` manifests over HTTPS and confirmed byte count and
  SHA-256 match the generated artifacts exactly, with `developmentOnly: false` and
  `review.status: approved` in the live catalog.
- `npx expo export --platform web --output-dir /tmp/required-listening-routes-web`: pass; web bundles
  confirming Home, Artist Directory, and About still bundle cleanly with the new route logic.
- Browser-based visual verification was not possible this session: the connected Claude-in-Chrome
  browser is on a different host than this sandbox and cannot reach its localhost dev server. Typecheck,
  lint, tests, and export are the verification that ran; an on-device or same-host browser pass is
  still owed before shipping this UI change.
- `npx expo install --check`: pass against the local SDK compatibility map; network validation was
  unavailable in the sandbox, and dependencies are reported up to date.
- `npx expo config --type public`: pass; new launcher, adaptive, monochrome and favicon paths resolve.
- `npx expo export --platform web --output-dir /tmp/required-listening-about-icon-buttons-web`: pass;
  928 modules bundled, including the copied Paperweight brand-mark asset.
- `npx expo export --platform web --output-dir /tmp/required-listening-lesson-packs-web-final`: pass;
  936 modules bundled, including the new pack, plan, and pack-lesson routes.
- `npx expo export --platform web --output-dir /tmp/required-listening-pack-phase2-web`: pass; 1,028
  modules bundled, including Pack 1 and the verified Phase 2 catalog/download flow.
- `npx expo export --platform ios --output-dir /tmp/required-listening-pack-phase2-ios`: pass; 1,407
  modules bundled, including the SDK 58 FileSystem and Crypto download-verification path.
- `npx expo-doctor@latest` (`expo-doctor@1.21.8`): 20/20 checks pass.
- `npx expo export --platform web --output-dir /tmp/required-listening-field-manual-web`: pass; 926
  modules bundled.
- `npx expo export --platform ios --output-dir /tmp/required-listening-field-manual-ios`: pass;
  generated a 3.5 MB Hermes iOS bundle from 1,303 modules.
- EAS iOS development build `26580b41-dc6d-452d-a184-72e680075f34`: pass; signed with the active
  ad hoc profile and installed successfully on "CJ's iPhone 2" over USB.
- Headless Chromium mobile renders: onboarding and seeded Home at 390×844; Briefing + interactive
  placard at 390×844 and the 320×720 minimum target; new briefing gate at both target sizes; and the
  Final Project workspace at 390×844. The post-onboarding Field Manual gate was reviewed at 390×844,
  and the closed accordion list at both 390×844 and 320×720. No horizontal overflow or clipped
  primary controls in the reviewed captures.
- Programmatic contrast check: the intended body/heading pairings pass WCAG AA (ink on yellow 12.58,
  ink on orange 8.39, paper on blue 6.23, paper on green 5.51, paper on red 4.80).
- Last real-device check remains 2026-11-05 (pre-redesign): onboarding, a lesson's Listen step, and
  provider hand-off passed. The redesigned UI still needs an on-device visual/accessibility pass.

**Open decisions (need the author)**
1. Public byline: the PDF says "C. Roberts"; the plan says show none until confirmed. Set
   `byline` in `src/content/catalog.v1.json` once decided. Still `null`.
2. Phase 0 items in the plan §2: audience/age floor, rights, privacy, providers, business model.

**Known gaps / deliberate deviations**
- Routes live in `src/app/` (Expo SDK 58 convention) rather than `app/` as sketched in the plan.
- The concept-only listening focus wheel and conversation-route choices are intentionally omitted;
  the content schema has no approved options for them. Notice uses the allowed unsaved “I noticed
  something” acknowledgement instead of fabricated answers.
- No caregiver PIN, voice notes or annual crate snapshot yet (Phase 2).
- No Maestro E2E flow yet; the web walkthrough script is not committed.

---

## Next step

**Lesson Packs Phase 2 is fully closed. Connected Families Phase 0, Phase 1, and the core of Phase 2
(real Supabase backend, auth, RLS, and QR/manual pairing) are done and verified against the user's
live local instance. Reminder and accessibility verification remain required.**

1. ~~Review `docs/CONNECTED_FAMILIES_PLAN.md` Phase 0...~~ — done 2026-11-24, see
   `docs/CONNECTED_FAMILIES_PHASE0.md`.
2. ~~Build the Phase 1 local-only Connected Families slice...~~ — done 2026-11-24: assignment
   state machine, pairing lifecycle, protected caregiver/listener route shells, in-memory fixture
   repository/store, and 69 new tests, with two bugs (an Expo Router route collision and unstable
   zustand selectors) found and fixed by actually running the app in a browser.
3. ~~Start Phase 2: Supabase schema/RLS/RPCs, caregiver/anonymous-listener auth, real QR/manual
   pairing~~ — done 2026-11-24 against `/home/bud/supabase` (the user's shared self-hosted instance);
   see `supabase/README.md` and this file's Current State for what was built, two cross-project
   issues found and fixed, and a secret-exposure incident disclosed to the user. Scoped narrowly to
   family/child/device/pairing per the plan's own Phase 2/3 split — explicitly not done yet:
   - Caregiver email-OTP screen hasn't been verified end-to-end (needs real SMTP or a mail-catcher
     on the user's Supabase instance; the user chose to verify this themselves rather than have a
     local mail-catcher added this session).
   - QR **scanning** needs a fresh native development client (`expo-camera` is a new native module)
     and a real camera to verify on-device; QR *generation* is confirmed working (web-safe SVG).
   - Assignments/crate/reflections are still Phase 1's in-memory fixture, not synced through the
     new `lesson_assignments`/`crate_entries`/`reflections` tables (schema + RLS exist; no RPCs or
     client wiring yet) — that, plus `reconcile_active_assignment`/`complete_assignment` as real
     Postgres transactions, is Phase 3/4 per the plan.
   - The exact-destination approval UI (every new assignment still defaults to "listen together"),
     and whether Listener mode should reuse the shared `LessonFlow` component instead of the
     separate `AssignmentLessonCard` read-only view, remain open per the Phase 1 note below.
   - A qualified privacy/store review hasn't happened — required before marketing this or treating
     it as collecting real child-linked data, per `docs/CONNECTED_FAMILIES_PHASE0.md`.
4. Build a fresh native development client containing `expo-notifications`; on-device, verify the
   post-first-lesson permission grant/denial flows, weekday/time schedule replacement, foreground
   banner, 24-hour device-local inactivity notification, cold-start/deep-link routing, disable/delete
   cancellation, and Dynamic Type/VoiceOver on the reminder controls. The previously installed
   development client does not contain this module.
5. ~~Editorially review Pack 1 and Pack 2's source units~~ — done 2026-11-18: bud-diaz approved all
   10 source units (Al Green, Teddy Pendergrass, Ronald Isley, Frankie Beverly & Maze, Chaka Khan,
   Drake, Future, The Weeknd, Young Thug, Wale). Both packs' own `review.status` is `approved`.
6. ~~Deploy to paperweighthq.com~~ — done 2026-11-18: `catalog.v1.json` and both pack manifests are
   live at `/required-listening/packs/...` (hosted on the `paperweight-systems-web` Vercel project via
   [PR #17](https://github.com/bud-diaz/paperweight-systems-web/pull/17) and
   [PR #18](https://github.com/bud-diaz/paperweight-systems-web/pull/18)), with `developmentOnly:
   false` and `review.status: approved`.
7. ~~Test both packs' production download path on-device~~ — done 2026-11-20 on "CJ's iPhone 2" with
   a fresh EAS development build containing `expo-crypto`/`expo-file-system`: fresh install (both
   packs), offline launch, a failed download classified retryable and recovered via Retry, and
   removal/reinstall reconnecting prior explored/reflection state. Update-replacement wasn't
   exercised (neither pack has a v2 yet) — verify it the first time either pack actually ships one.
8. Continue bundling the remaining 50 catalog-drafts units (`docs/UNIT_CATALOG_IMPORT.md`) into further
   packs the same way, rather than re-adding them to `RAW_UNITS`; do not approve a unit until its
   lesson prompts and provider-version notes are reviewed.
9. Run VoiceOver, Dynamic Type, provider hand-off (including separate YouTube and YouTube Music
   choices), Home route swiping, the Field Manual and unit briefing gates, Final Project flow, Talk
   keyboard clearance, persistence, destructive-data checks, and the About icon-button rows at the
   320px minimum width on the registered iPhone.
10. Review remaining track spelling, search metadata, and safety lanes. Keep unverified tracks under
   the caregiver-preview policy; this audit no longer blocks approved units from publishing.
11. Decide the byline (see Open decisions) whenever convenient — it doesn't block curriculum use.
12. A `.github/workflows/release-app-store.yml` (EAS Build + Submit, modeled on modebi's App Store
   release action) was added 2026-11-20 but hasn't been run — it needs `EXPO_TOKEN`,
   `ASC_API_KEY_ID`, `ASC_API_ISSUER_ID`, and `ASC_API_KEY_P8_BASE64` set as repo secrets first (the
   last three may be reusable from modebi's, since both apps share Apple team `6PA43G2WVX`), and an
   App Store Connect app record must already exist for `com.requiredlistening.app` under that team.

---

## Log

Newest first. One line per commit: date, short hash once known, what changed.

- 2026-11-24: Implemented Connected Families Phase 2's core against the user's live local
  self-hosted Supabase instance (`/home/bud/supabase`, shared with other projects): a dedicated
  `connected_families` Postgres schema with six migrations (full proposed table set, RLS on every
  table, pairing/family RPCs including a claim-by-code path for QR/manual entry without exposing a
  challenge UUID), real caregiver email-OTP and anonymous-listener auth via `@supabase/supabase-js`
  with chunked SecureStore session persistence, and real QR pairing (`react-native-qrcode-svg` +
  `expo-camera`) replacing the single-process Phase 1 pairing demo. `useConnectedFamilyStore`
  branches on whether Supabase env vars are present (real backend vs. Phase 1 fixture), dynamically
  importing the backend module so Vitest's plain-node tests — which never see those env vars —
  keep passing unmodified. Found and fixed two cross-project issues on the shared instance (both
  confirmed with the user first): anonymous auth needed enabling globally, and an unrelated app's
  `handle_new_user()` trigger broke on emailless anonymous users. Also hit and disclosed a real
  secret-exposure incident (a harness file-change notification dumped the shared instance's `.env`
  secrets into this session's transcript) — user chose to continue without rotating. Verified end to
  end against the live instance (two real separate Supabase sessions standing in for two devices):
  family/child creation, RLS cross-family isolation, both pairing paths, wrong-code/expiry/reuse
  handling, approval, and revocation. Not verified: the OTP sign-in screen itself (no working SMTP
  on this instance; user will verify) and QR scanning (needs a fresh native build + real camera).
  Scoped narrowly to family/child/device/pairing per the plan's own Phase 2 vs. 3/4 split —
  assignments/crate/reflections remain on the Phase 1 fixture.
- 2026-11-24: Implemented Connected Families Phase 1 end to end: assignment state machine
  (`queued/active/completed/skipped/withdrawn`), pure auto-release reconciliation and idempotent
  completion mirroring the planned server transactions, pairing-challenge lifecycle (expiry, rate
  limit, claim, explicit caregiver approval), an in-memory `ConnectedFamilyRepository` and
  `useConnectedFamilyStore`, a `LessonCapabilities` object threaded into `LessonFlow`, and route
  shells for `/connect`, `/connect/pair`, `/caregiver/children` (+ child detail/queue/devices/preview),
  and `/listener/(tabs)` (Now/Completed/My Crate) plus a guarded `/listener/lesson/[assignmentId]`
  direct-link route. Added 69 tests (272 total). Then actually ran the app in a browser end to end
  (family/child creation, approve+release, auto-release, pairing including a wrong-code retry,
  listener completion, crate add) and found two real bugs neither typecheck/lint/tests caught: an
  Expo Router file+folder route collision causing an infinite remount loop, and unstable zustand
  selectors (`?? []` fresh-array fallbacks) breaking `useSyncExternalStore`'s equality check the same
  way. Fixed both, plus a correctness gap where only `completeAssignment` triggered reconciliation —
  `setAutoRelease`, `approveAndAddAssignment`, `skipAssignment`, and `withdrawAssignment` now do too,
  matching the plan's full trigger list. Re-verified the fixed flow in-browser before committing.
- 2026-11-24: Resolved Connected Families Phase 0 with the author: caregiver-directed audience with no
  child age floor, family-visible reflections for v1, email-OTP-only caregiver recovery, immediate
  hard delete on family deletion, a support contact, a server-read `feature_flags` kill-switch
  mechanism, and a threat-model table mapping each named threat to its mitigation and implementing
  phase. Wireframes and exact-destination policy were confirmed already covered by existing plan
  sections/Phase 1 implementation. Recorded in `docs/CONNECTED_FAMILIES_PHASE0.md`; updated the plan
  and this file to reflect Phase 0 as resolved for Phase 1's local-only scope (Phase 2 still needs a
  qualified privacy/store review before real backend/child data).
- 2026-11-24: Added the Connected Families implementation plan: one app with preserved local mode,
  authenticated Grown-up and child-scoped Listener modes, confirmed QR/code device pairing, per-child
  approved queues, one active lesson, completed archive and crate, exact provider-destination safety,
  offline/outbox behavior, Supabase/RLS schema, phased delivery and tests, plus a default-off automatic
  release setting implemented as an idempotent locked server transaction. Made cross-OS pairing and
  sync a release invariant, with physical-device coverage required for iOS parent → Android child and
  Android parent → iOS child.
- 2026-11-24: Added private lesson-continuation nudges: a device-local notification after 24
  hours without lesson activity (now enabled by default, with an independent caregiver off switch)
  plus optional recurring reminders with selected weekdays and time windows, current-next-lesson
  deep links, a permission request deferred until the first lesson is marked explored, permission
  recovery, automatic schedule refresh/cancellation, local-only notification configuration,
  backward-compatible persistence, and tests.
- 2026-11-20: Replaced the railroad-sign app icon with the supplied yellow-and-black hand-and-
  cassette artwork across the 1024px launcher icon, Android adaptive and themed icon layers, and web
  favicon; preserved the original 1254px JPEG in `docs/`.
- 2026-11-20: Added `.github/workflows/release-app-store.yml` (manual-dispatch EAS Build + Submit to
  App Store Connect), modeled on modebi's release-app-store.yml but adapted for a managed Expo
  project: no xcodegen/xcodebuild/altool, since EAS Build already code-signs on Expo's own
  infrastructure — the workflow only needs Node + eas-cli and an App Store Connect API key for EAS
  Submit (written to a temp file and validated the same way modebi's does, then patched into
  `eas.json`'s submit profile at runtime rather than committed). Not yet run; needs repo secrets.
- 2026-11-20: Verified Pack 1 and Pack 2's full production download path on-device on "CJ's iPhone 2"
  using a fresh EAS development build with `expo-crypto`/`expo-file-system` compiled in: fresh
  install of both packs, offline launch, a failed download recovered via Retry, and removal/reinstall
  reconnecting prior explored/reflection state by stable content reference. Also confirmed
  pack-activated routes appear live on Home and the Artist Directory once a pack's lesson is added to
  the Lesson Plan. This closes the Lesson Packs Phase 2 exit criterion.
- 2026-11-18: Deployed Pack 1 and Pack 2 to production. Found the site's Vercel project
  (`paperweight-systems-web`, Next.js, Git-connected to `bud-diaz/paperweight-systems-web`) and added
  `catalog.v1.json` plus both pack manifests under `public/required-listening/packs/` via
  [PR #17](https://github.com/bud-diaz/paperweight-systems-web/pull/17) (a direct push to `main` was
  blocked by the permission system as an unreviewed production deploy, so this went through a branch
  + PR instead); verified byte-exact/SHA-256-exact against the live production domain after merge.
  Flipped `developmentOnly: false` on both packs locally, which changes their hashed content (bytes/
  SHA-256), so rebuilt and re-published the updated manifests via
  [PR #18](https://github.com/bud-diaz/paperweight-systems-web/pull/18); verified again against
  production after that merge. Updated tests to match: the development-only-pack production gate is
  now tested with a mutated payload fixture instead of Pack 1/2, since those are genuinely
  production-approved now.
- 2026-11-18: bud-diaz reviewed and approved all 10 source units across Pack 1 (Al Green, Teddy
  Pendergrass, Ronald Isley, Frankie Beverly & Maze, Chaka Khan) and Pack 2 (Drake, Future, The
  Weeknd, Young Thug, Wale). Every adapted Notice/Talk/Activity prompt moved to
  `approved-adaptation`; both packs' `review.status` is now `approved` (`reviewedBy: bud-diaz`),
  while `developmentOnly` stays `true` pending deployment to `paperweighthq.com`. Track
  clean-version status was deliberately left `unverified` — a valid, schema-legal state requiring
  caregiver preview, not an approval blocker.
- 2026-11-18: Gave pack content its own artist routes: once a family adds any lesson from a pack
  section to their Lesson Plan, that artist now appears as a full route on Home's carousel and in
  the Artist Directory (`src/domain/routes.ts` unifies core units and activated pack sections).
  `PackSection` gained stable `number`/`monogram` fields (propagated from the source catalog-drafts
  unit) to support this. The About tab's Lesson Plan button now shows the count of distinct artists
  with a planned lesson instead of the raw lesson count. Added `tests/routes.test.ts`.
- 2026-11-18: Moved the Lesson Plan entry point from Home to the first of About's three placeholder
  slots (now a live button showing the plan's artist count) and removed the Lesson Packs button from
  Home; Lesson Packs stays reachable from the Lesson Plan screen's "Browse lesson packs" button.
- 2026-11-18: Unseeded the 60 catalog-drafts units from the live app (now only the 10 approved units
  appear in development and production), bundled catalog-drafts units 11–15 (Drake, Future, The
  Weeknd, Young Thug, Wale) as Pack 02 — The New Wave, generalized `npm run pack:build` and the
  catalog-entry writer to support multiple packs without clobbering each other, and added a
  standalone schema-validity test preserving regression coverage for the now-unseeded draft units.
- 2026-11-18: Deferred Expo Crypto loading until a remote pack is verified so older development
  clients no longer crash during route discovery; missing native pack modules now produce an
  actionable compatibility error while bundled content remains usable.
- 2026-11-18: Bundled Pack 01 — The Soul Foundation from its five requested catalog units and
  implemented Lesson Packs Phase 2: strict first-party catalog, 24-hour cache, capped temporary
  downloads, SHA-256/app/editorial verification, safe updates, retry/progress/offline/storage UI,
  reproducible artifacts, templates/docs, and failure-path tests.
- 2026-11-18: Converted the 909-page, 68-route unit catalog into 60 new strict draft JSON units while
  skipping eight approved overlaps and leaving the existing 10 units unchanged; appended the drafts
  as routes 11–70, added a reproducible importer and audit guide, preserved review/safety gates,
  and validated all 700 lessons against the live schemas.
- 2026-11-18: Added mandatory lesson, core-unit, and lesson-pack authoring templates with a review
  checklist; tightened the live schemas and tests to enforce safety, references, numbering,
  provenance, review state, and strict declared fields.
- 2026-11-18: Implemented Lesson Packs Phase 1 with namespaced progress migration, offline pack
  installation, an ordered persistent Lesson Plan, pack-aware lesson/crate/reflection flows,
  export/Delete All coverage, development-only fixture content, routes, and tests.
- 2026-11-18: Moved Get the Guide after the About accordions, replaced link copy with side-by-side
  Paperweight-logo and book-icon buttons, and added a three-slot placeholder row.
- 2026-11-18: Replaced app/adaptive/web icons with the supplied Listening Required railroad sign,
  reordered About front matter, added Paperweight and Amazon buttons, and documented a local-first
  lesson-pack and Lesson Plan architecture.
- 2026-11-12: Added a persistent three-page Field Manual gate after onboarding with protected-route
  enforcement, and converted every About section into an accessible closed-by-default accordion.
- 2026-11-12: Added a persistent three-page unit briefing gate, strict locked-lesson redirects,
  lane-aware route completion actions, an optional saved Final Project workspace, and next-route
  navigation; aligned Expo's three required SDK 58 patch versions and expanded coverage to 152 tests.
- 2026-11-12: Turned the Home route card into a swipeable 10-artist carousel with per-route
  progress/actions, accessible previous/next controls, stable card height, and a 320px adaptation.
- 2026-11-12: Added regular YouTube as a separate opt-in, exactly allow-listed search provider;
  published all author-approved units; replaced central track-verification blocking with repeated
  parent-preview warnings for every unverified selection.
- 2026-11-12: Recorded bud-diaz's approval of all lesson content in Units 2–10, added distinct
  approved-adaptation provenance for app-written prompts; the follow-up caregiver-preview policy
  then cleared those units for production without making unsupported clean-version claims.
- 2026-11-11: Collapsed the full guide-track catalog on lesson-originated crate forms; the selected
  song appears immediately with an explicit option to choose a different guide track.
- 2026-11-11: Added a lane-aware “Proceed to next lesson” action after marking a lesson explored;
  it skips restricted checkpoints and stays hidden on the final visible lesson.
- 2026-11-11: Made the remaining five-step lesson navigation strip use a black outer border on
  every colored stage.
- 2026-11-11: Removed the duplicate compact lesson-stage strip seen on every non-Briefing screen;
  the complete Briefing/Listen/Notice/Talk/Crate navigation remains.
- 2026-11-11: Converted Units 2–10 into structured in-app drafts (90 new lessons), integrated all
  10 units with the Sound Traffic flows, added every-lane coverage, blocked draft tracks from
  production crate search, and expanded content-contract coverage to the full 100-lesson guide.
- 2026-11-11: Author approved the Sound Traffic System visual direction after an on-device pass;
  detailed accessibility and persistence checks remain pending.
- 2026-11-11: Built the current Sound Traffic System worktree as signed EAS iOS development build
  `26580b41-dc6d-452d-a184-72e680075f34` and installed it successfully on "CJ's iPhone 2" over USB.
- 2026-11-11: Repaired the interrupted npm install, aligned seven Expo packages with the current
  SDK 58 compatibility map, and restored clean Expo Doctor (20/20), lint, typecheck, test, and iOS
  bundle checks.
- 2026-11-11: Implemented the Sound Traffic System visual overhaul from the design handoff and
  concept sheet while preserving filtering, provider safety, reflection/crate persistence and the
  manual explored state; added reusable signage primitives and the five-stage lesson environments.
- 2026-11-11: Renamed the app display name to Listening Required and replaced iOS, Android, and web launcher icons with the supplied traffic-sign artwork; the book title remains Required Listening.
- 2026-11-11: Added the interactive-mobile-app implementation plan artifact under `.hermes/plans/`.
- 2026-11-07: Unit 1 (Chief Keef) approved by the author. All adapted prompts kept as drafted;
  5 tracks with unverified clean status reclassified as explicit rather than assumed clean (two
  moved out of the Younger Listener picks as a result); `review.status` set to `approved`.
- 2026-11-05 `89131a3`: Installed the dev build on "CJ's iPhone 2" via `xtool install` and
  verified onboarding, a lesson's Listen step, and the provider-link hand-off on-device.
- 2026-11-05 `a9bc012`: Added `expo-dev-client`, built a signed iOS development `.ipa` via EAS
  (build `849aa32e-564a-4ed7-95ce-7311e07a2208`) using the already-registered "CJ's iPhone 2"
  device on the Rolling Woods Media, LLC Apple team.
- 2026-11-05 `284bc16`: Linked the EAS iOS development-build profile, added ESLint, and passed lint, type,
  test, Expo diagnostics, and iOS JS-bundle export.
- 2026-11-05: Added this HANDOFF.md.
- 2026-11-05 `2dcb0cc`: Phase 1 prototype: Expo app, content schema, Chief Keef draft unit,
  lanes, provider links, local storage, tests, PDF draft extractor.
- 2026-11-05 `feacee1`: Plan expanded on `main` (outbound links only in v1, review gate, byline held).
- 2026-11-05 `b49fa79`: First app plan added (merged in PR #1).
