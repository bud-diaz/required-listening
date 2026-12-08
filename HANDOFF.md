# Handoff

> **Keep this file current.** Update it in the same commit as any change: refresh **Current state**,
> add a line to the top of **Log**, and rewrite **Next step**. Anyone (person or agent) picking up the
> work should be able to start from here without reading the whole history.

Plan of record: [`docs/APP_PLAN.md`](docs/APP_PLAN.md) · Connected Families:
[`docs/CONNECTED_FAMILIES_PLAN.md`](docs/CONNECTED_FAMILIES_PLAN.md) · Source guide:
`docs/Required_Listening_11-5.pdf`

---

## Current state

**The native iOS app (`native/ListeningRequired`) is the primary target going forward (2026-12-04):**
future bug reports and feature work should presume `native/ListeningRequired`, not the Expo app in
`src/`, unless stated otherwise.

**Native: 5 bug fixes + 3 ported Expo features, not yet device-verified (2026-12-04):** on the
owner's explicit instruction, this round stops short of the CI build + `xtool install` device
checkout — more bugs may be folded in before that happens, so `swift test` (via a scratch
core-only package, same workaround as prior rounds since the real package's `swift test` also
tries to build the SwiftUI target) is the only verification run so far; all 17 core tests pass.
Bugs fixed: `UnitOverviewView`'s why/music/briefing checkbox no longer silently advances the
screen (checking it only acknowledges; a "Review why / music / briefing" link now lets you
re-open an already-complete unit's overview); `AppStore.providerSettings`/`lane` now round-trip
through `UserDefaults` via a new `SettingsStore` helper instead of resetting on every relaunch;
the Home tab's per-unit row now shows "N of M lessons" instead of a binary Explored/Not started,
so finishing one lesson visibly moves it (`Progress.exploredLessonCount`, new); grown-up sign-in's
ATS failure is fixed by pointing `Secrets.swift` at the real HTTPS Tailscale Funnel endpoint
instead of a stale plain-HTTP IP; dark mode now works — `LRTheme`'s "paper" tokens (warm
paper/activity paper/ink/secondary ink/divider/etc.) are adaptive `Color(light:dark:)` pairs and
the three forced `.preferredColorScheme(.light)` overrides are gone, while the already-dark
music-player "shell" (Home's content well, Now Playing, Artist/Collection, the tab bar, record-
sleeve artwork) stays fixed by design — first-pass dark hex values, flagged for an on-device
visual QA pass. Ported from Expo: a new `LRStageBanner` component gives `LessonDetailView` a
tappable Briefing/Listen/Notice/Talk/Crate banner (previously no progression UI existed per
lesson); the lesson header's back button now steps back one stage at a time instead of
immediately exiting the lesson, only dismissing from `.briefing`; and a brand-new first-run gate
(`AppGateView` → `OnboardingSetupView` → `FieldManualView`, all new files, real copy ported from
`src/app/welcome.tsx`'s content-notice and `src/content/front-matter.v1.json`'s three sections)
reproduces Expo's "For Grown-Ups" setup + required-reading gate, which the native app previously
had none of at all. All 4 new Swift files were registered in the hand-maintained
`project.pbxproj` (the recurring trap noted below).

**Native iOS App Store release workflow is working end to end (2026-12-04):**
`.github/workflows/release-native-ios.yml` archives the native target in Release configuration and
uploads it straight to App Store Connect (`xcodebuild -exportArchive` with `method:
app-store-connect` + `destination: upload`, Xcode 13+'s one-step export+upload). All original
prerequisites are resolved: the App Store Connect app record for `com.requiredlistening.app` under
team `6PA43G2WVX` exists (owner-created); `SUPABASE_URL` now points at
`https://potna.tail88a859.ts.net:8443` — an already-configured Tailscale Funnel on this machine,
proxying to the same self-hosted Supabase gateway (`http://127.0.0.1:8000`) the old private-LAN
address pointed at, verified to return identical responses, so it's a real public HTTPS endpoint,
not a new backend. **Builds 4 and 6 both uploaded and fully processed** (Apple's own emails
confirmed delivery, and Build 6's "completed processing... use this build for TestFlight testing or
submit it for distribution") — only a non-blocking iOS 26.5→27 SDK deprecation warning effective
April 2027.

Getting there (and then simplifying it) took six iterations against real CI runs, each informed by
the previous one's actual log output, not guessed blindly:
1. First run hung ~28 minutes trying to export/cache a "distribution identity" immediately after
   Archive. Added per-step `timeout-minutes` everywhere (no GNU coreutils on GitHub's macOS
   runners, so no `timeout` command to wrap individual commands with instead) so a repeat hang
   fails in minutes, not 28+.
2. A diagnostic step revealed the real design error: `xcodebuild archive` always signs with a
   **development** identity regardless of `-configuration Release` — the actual distribution
   signing only happens later, during `-exportArchive`. Reordered export before the
   identity-caching attempt.
3. Export then succeeded, but a different hang appeared: an unscoped `set-key-partition-list`
   across the whole keychain got stuck on an unrelated, non-certificate artifact of the
   ASC-API-key signing flow itself (`"Apple Development: Authentication Key User (...)"`).
4. The next run hit a *different* real blocker entirely: "Your account has reached the maximum
   number of certificates" — three prior runs had each minted their own fresh development identity
   for Archive (this workflow never imported the one `build-native-ios.yml` already caches). Fixed
   by importing `CI_SIGNING_P12_BASE64`/`CI_SIGNING_P12_PASSWORD` here too.
5. With Archive unblocked, the identity-caching step still failed — first on a guessed label
   ("Apple Distribution" alone isn't the real, full label), then on a silent `set -e` abort inside
   its own lookup pipeline (a filtered `-p codesigning` query plus `grep` returning "no match"
   aborted before the script's own error handling could report it clearly).
6. With a clean diagnostic finally in hand, the real answer came out: **there is no local "Apple
   Distribution" identity to cache at all.** `security find-identity` immediately after several
   successful uploads showed only the development identity — `-exportArchive`'s API-key-based
   distribution signing apparently never materializes a persistent local distribution certificate
   the way `xcodebuild archive`'s automatic signing does for development. The entire
   identity-caching mechanism (and the `CI_DISTRIBUTION_P12_BASE64`/`CI_DISTRIBUTION_P12_PASSWORD`
   secrets it would have needed) was removed as based on a false premise — there was never
   anything it needed to cache, and every run had already been uploading successfully regardless.

**Native Home/Browse/My Crate redesign + lesson-pack unit installs (2026-12-04):** still on
`feat/native-ios-streaming-redesign`. Home: a new rotating "Passed Down" transport card (one
canonical track per curriculum unit, auto-advancing ~6s while Home is the active tab, with working
rewind/fast-forward and a play button that opens the caregiver's preferred music-service search)
replaces the old static featured-track card and now sits above "Your Curriculum", which is
collapsible (5 shown, "Show all (N)"). Fixed a real bug: tapping a unit previously did nothing — the
row was appending to an orphaned, unbound `@State` navigation path instead of pushing onto the
ancestor `NavigationStack`; the whole curriculum nav flow now uses plain `NavigationLink`s +
`@Environment(\.dismiss)`, same pattern as `ArtistView`/`CollectionView`. Browse: the artist section
is renamed "Foundational Units", reordered above a new "Packs" section (replacing "Listening
Collections" there), both laid out as snapping horizontal carousels; a "Suggest an artist/unit" CTA
opens a full form wired to the real `submit_unit_request` RPC. My Crate: added short per-lane
descriptions, and fixed a second real bug — "Preferred provider" was a 100%-hardcoded "Ask each
time" string with no model behind it at all; it's now a real `ProviderSettings` model (per-service
enable/disable + a preferred pick, falling back to "Ask each time" if the preferred service gets
disabled). Packs are a lightweight port of Expo's `src/content/packs/*.v1.json` (bundled as app
resources, no remote-catalog refresh/signed-manifest/byte-tracked download) — tapping one opens a
detail screen listing its individual units, and installing a unit inserts it as a real
`SDUnit`/`SDLesson`/`SDTrack` via `PackCatalog.installUnit` (`Core/Persistence/PackMapper.swift`),
so it shows up in "Your Curriculum" immediately through the same `@Query` the 10 built-in units use.
Pack manifests don't carry the narrative fields built-in units have (`whyItMatters`,
`passedDownBlurb`, a final-project prompt with real early/later track options) — those are filled in
from the pack's own existing editorial copy (`section.summary`, the first lesson's `notice`,
`pack.centralLesson`) rather than invented per-unit, and the final-project option lists are left
empty (`FinalProjectView` already hides those rows when empty) — a deliberate simplification worth
a content-polish pass later, not a bug. Removed the one user-facing sentence naming the Expo app.
The hand-maintained `project.pbxproj` needed its own commit to register the new Swift
files/resources (it lists every source file explicitly; new files are invisible to `xcodebuild`
until added there, unlike the SwiftPM `Package.swift` targets which glob their directories) — this
is the one recurring trap for any future native file additions. Built and signed via the existing
`.github/workflows/build-native-ios.yml` on a macOS runner (triggered manually each round with `gh
workflow run`/`gh run watch`), downloaded the IPA artifact, and installed on "CJ's iPhone (2)" with
`xtool install` — this Linux sandbox can't compile the SwiftUI/SwiftData layer at all (stock Linux
Swift lacks both modules, and xtool's `actool`/`ibtool` are macOS Mach-O binaries with no emulation
layer installed here), so CI + on-device install was the only real compile/run signal available,
and several rounds of visual feedback (a `GeometryReader`-based layout bug in the new transport
card, carousel padding, blurb truncation) were only caught this way, not by any local build. The new
pure-logic types (`MusicProviders.swift`, `LessonPack.swift`, `UnitRequest.swift`,
`UnitRequestService.swift`) were verified via a scratch SwiftPM package plus seven new
`Tests/ListeningRequiredCoreTests/` cases before ever reaching CI. No VoiceOver/Dynamic Type pass or
design-rubric screenshot capture has been done on any of this.

**Standalone native SwiftUI showcase (2026-12-01):** branch
`feat/native-ios-streaming-redesign` adds `native/ListeningRequired`, a separate iOS 17 SwiftUI
target that now follows `docs/listening-required-native-design-spec.md` and the supplied six-screen
yellow/cream/asphalt reference without modifying Expo, Supabase, generated native directories, or the
existing TypeScript application. The visible shell is Home/Browse/My Crate, with Profile retained via
labeled account paths; Collection, Artist, Playback Options, the mini-player, and all five focused
Listen & Learn stages remain. Shared Canvas primitives generate six stable ID-derived record-sleeve
motifs and a sleeve/vinyl session composition; the old road-sign cards, rounded display face,
illustrative era/genre filters, and no-op playback chrome are gone. Runtime copy/counts remain derived
from the small approved Al Green/Chief Keef fixture. Release never fabricates transport or provider
progress; the deterministic no-audio transport remains Debug-only. The unrelated-lesson fallback was
also removed: an unmatched track cannot open the first sample lesson. xtool compiles, provisions, and
signs both Debug and Release arm64 iOS builds against iPhoneOS 27. The exact core sources pass 6 tests
in a temporary core-only Linux harness; the checked-in package's literal `swift test` still fails
before execution because its pre-existing manifest also compiles the SwiftUI target on Linux, where
`Combine` is unavailable. Evidence and deviations are in
`docs/native-redesign-evidence/IMPLEMENTATION_REPORT.md`. The signed Debug IPA is installed on
"CJ’s iPhone (2)" over USB and now packages the same verified 1024×1024 yellow hand-and-cassette icon
as the Expo app. Native screenshot/accessibility acceptance is still open; no capture has been
substituted for an actual on-device review.

**Showcase visual correction (2026-12-01):** the first streaming implementation had retained the
legacy yellow Sound Traffic shell and layered new catalog sections into it, so the installed app did
not resemble `docs/Listening Required App Showcase.png`. The principal showcase surfaces now use a
cream/dark/yellow music-product shell: Home, Explore, Artist, Now Playing, Crate, Profile, shared
abstract artwork, track rows, playback controls, and the bottom tab bar. The redesign continues to
use only real normalized catalog/route/library data; unverified era/genre browsing, downloads,
listening history, portraits, and release art remain absent rather than fabricated. Typecheck, lint,
355 Vitest tests, and fresh web/iOS exports pass. The registered Mac/iPhone Metro host was unreachable
at `10.0.0.141` during the final device handoff, so on-device visual confirmation of this correction
is still open.

**Phase:** Streaming Redesign Phases 4–9 are complete and Phase 10 release hardening is **in
progress**. The implementation audit and evidence matrix live in
`docs/streaming-redesign/PHASE_10_RELEASE_AUDIT.md`. The first hardening slice adds migration
`0013_shared_music_library_hardening.sql`, correcting Phase 9's global collection-id key so the same
local collection can remain shared independently with multiple children. It also adds exact-retry
idempotency, optimistic revisions, strict shared-item/payload validation, revoked-device coverage,
listener kill-switch enforcement, and separate update/unshare UI actions. Local saved-item identity,
duplicate quarantine, newer-SQLite-schema rejection, and atomic collection membership timestamps
were tightened too. Automated app checks,
web/iOS/Android exports, the shared-library suite, and the existing connected contract/transaction/
pilot/multi-caregiver/unit-request SQL suites pass (the unit-request suite first exposed a stale
local RPC signature; reapplying checked-in migration 0011 reconciled it). Physical devices, accessibility, EAS builds,
offline/auth/deep-link/upgrade/deletion/backup/pilot, privacy/store, and rights gates remain open, so
Phase 10 is not complete. Phase 8 closed with the owner's decision: the production "play" experience
stays an external hyperlink handoff to the family's own configured streaming service(s) — no
embedded Apple Music/Spotify SDK. Audience stays the plan default (caregiver-led, listener
assignment-only) and the business model is Free (no subscription/purchase/ads). Phase 9 keeps
independent listener catalog browsing **denied**, with one narrow caregiver-initiated exception: a
caregiver may share a specific local music-library collection with one connected child, per child,
shared by default, and that child's own listener device shows it read-only. Listening history sync
was requested but not built — nothing in the app, local or connected, produces a real observable
listening event yet, so there is nothing honest to sync. Listen keeps unfinished learning and
briefing gates first, then shows music
continuity only for real normalized guide tracks already saved in the educational Crate. Explore
leads with the existing curriculum and eligible installed packs, then primary curriculum artists;
proposed era/genre collections remain hidden because no verified fields support them. `/search`
queries only the current lane-filtered normalized catalog before a separately labeled, freshly warned
external provider search. Guarded `/artist/[artistId]`, `/track/[trackId]`, and `/album/[albumId]`
routes re-derive eligibility on entry, put Cultural Context/Required Listening high, link to existing
briefings, packs, scoped lessons, and final-project paths instead of adding a learning engine, and now
expose a Save/Like action backed by the Phase 6 library. Release profiles require verified metadata;
the current catalog has none, so release/date/art associations are honestly unavailable. All profile
art is monogram/owned abstract presentation.

Phase 6 adds a versioned local music library: `src/music/collections/schemas.ts` defines saved
artists/releases and liked tracks (exact `trackVersionId` plus a frozen display/educational-reference
snapshot), and ordered collections with four predefined abstract artwork options. Both repositories
(`SQLiteFamilyRepository` — transactional, foreign-key-checked, schema-version-gated migration — and
`SnapshotRepository`) persist it; `FamilyExport`/export/delete cover it, and an older export missing
the field parses with an empty library rather than failing. `useMusicLibraryStore` owns saved
items/collections and feeds saved tracks back into the catalog adapter as historical references, so a
liked recording that becomes unavailable (pack removed, lane change) renders an honest "no longer
verified" state instead of vanishing or pointing at a substituted recording. The Crate tab gained
**Your music** and **My collections** sections above the unchanged original educational Crate; new
routes `/crate/liked`, `/crate/saved`, `/crate/collection/new`, and `/crate/collection/[collectionId]`
cover create/rename/delete/reorder/add/remove and artwork selection. No shared-collection toggle,
Downloads, or Recently Played were built — those need Phase 9 server authority, an authorized offline
capability, and an observable play-history source respectively, none of which exist yet.

Phase 7 connects `LessonFlow`'s Listen stage to that same single playback session instead of adding a
second one. `src/music/playback/from-content-track.ts`'s `developmentMockItemForLessonTrack` derives
a lesson track's exact catalog identity with the same identity functions the normalized adapter uses
(never a guessed or placeholder id), and returns `null` for a track outside the current eligible
catalog. In development builds only, each song/instrumental track in the Listen stage gets a
"▶ Play in this app (dev mock)" action beside the unchanged "Open Music ↗" provider search; pressing
it calls `usePlaybackStore.play()` — the same store `/player` already used — with the real track's
title/artist and an `educationalRef` back to the lesson, then opens `/player`. The row live-updates to
"▸ Playing/Open in this app (dev mock) →" when that track-version is the store's active item. No
production "play" action was added: real eligibility requires an approved-exact destination, and no
catalog `TrackVersion` has one yet (same Phase 2 finding as ever), so a real-provider button would
always show "blocked" — consistent with this project's standing rule to hide an affordance that can
never currently succeed rather than show it disabled. Briefing, Notice, Talk, and Crate are
byte-for-byte unchanged; the separate listener shell's `AssignmentLessonCard`/`ListenAction` (which
already opens a real approved-exact URL via raw `Linking.openURL`) was deliberately left alone —
folding it into the shared playback session is a Phase 9 listener-authority decision, not Phase 7's.

The separate assignment-only listener shell remains unchanged and has no browse/search/profile/
player/provider/library authority. Phase 3's one non-persistent playback owner and exact-destination
contract are unchanged; changing provider search results never enter playback truth, history, or
approval. Lint/typecheck pass; 346 Vitest tests (up from 332) and the 152-test content audit pass.
Browser QA passes at 320/430 points plus a synthetic 150% text stress pass with no horizontal
overflow/runtime exceptions; Phase 6's save/like, inline collection creation, rename, artwork change,
and reorder flows, and Phase 7's lesson-to-player dev-mock flow (including returning to the same
lesson with state preserved and marking it explored while the mock session kept running) were
manually exercised in the Expo web preview. Pinned `expo-doctor@1.21.8` remains 19/20 with the same
six SDK 58 recommendations. Native Dynamic Type, screen-reader, true offline provider failure,
physical iOS/Android checks, and native-SQLite-migration device verification remain open. No
dependency, server, permission, production integrated provider, or listener-policy change was made.

Phase 8 closes through the plan's own "no provider approved, retain external handoff" exit clause,
not a native spike: `docs/streaming-redesign/PROVIDER_FEASIBILITY.md` records the owner's decision
that the production play action stays an external hyperlink handoff (no Apple MusicKit/Spotify App
Remote), with the default audience posture and a Free business model. The one real feature this adds:
`Settings.preferredProvider` (optional, one of the family's already-enabled services, or null). The
shared `ProviderSearchSheet` — used by every external-search call site (search, artist/track/release
pages, the Lesson Flow Listen stage) — now shows one "Continue to {service}" button when a preference
is set, with "Use a different service" revealing the full picker; the mandatory preview/caregiver-note
warning still renders every time regardless, and `isAllowedUrl`/`isAllowedExactDestination` are
unchanged. Turning a service off in Settings clears it as the preferred choice via a new
`effectivePreferredProvider` helper (`src/lib/links.ts`), covered by `tests/links.test.ts` and a new
`Settings` schema test. Lint/typecheck pass; 350 Vitest tests (up from 346) and the 152-test content
audit pass; pinned Expo Doctor remains 19/20. Manually verified in the Expo web preview: set Spotify
preferred, confirmed the Listen stage's search sheet collapsed to one button with warning text intact,
confirmed "Use a different service" still revealed Apple Music, and confirmed turning Spotify off reset
the preference to "Ask each time." No native build, dependency, permission, server, or
listener-authority change was made.

Phase 9 adds migration `supabase/migrations/0012_shared_music_library.sql`: `children.
share_music_library` (default `true`, a per-child master toggle) and `shared_music_collections`
(child-scoped, caregiver-authored name/artwork/ordered item snapshots, revision, soft-delete).
Writes are RPC-only from day one — `save_shared_music_collection` (upsert by the client's own stable
collection id, with a guard against one family hijacking another's id via a reused id string, and a
new `shared_library_enabled` kill switch), `unshare_music_collection`, and
`set_child_music_library_sharing` — all caregiver-authorized, with no mutation-receipt idempotency
(every write is caregiver-initiated on an online screen, not a listener/offline-outbox write).
RLS lets a caregiver always see their own family's shared collections and lets only the one child a
collection is shared with see it, only while that child's toggle is on. Client-side,
`src/music/collections/sharing.ts` defines a flat `SharedMusicItemSnapshot`/`SharedMusicCollection` —
never the full local `SavedMusicItem` — and the sync flows through the exact same
`syncChild`/`pullCloudChild` foreground-pull path (plus a non-destructive SQLite cache version bump)
every other connected entity already uses. UI: a "Share with a connected listener" section on a
collection's detail page (caregiver mode only), a sharing toggle plus a per-collection unshare list
on the per-child caregiver screen, and a read-only "Shared with you" section (text only, no
play/open action) on the listener's own Crate tab. Listening history sync was explicitly requested
but **not built**: no part of this app, local or connected, currently produces a real observable
listening event (Phase 8 kept playback an external, completion-blind hyperlink handoff) — syncing
one would mean fabricating it, which this project doesn't do; a future phase can add it once a real
source exists. Independent listener catalog browsing otherwise remains denied — a shared collection
is content a specific caregiver explicitly pushed to a specific child, not open catalog browsing.

Two new `tests/music-library.test.ts` tests cover the pure snapshot/ordering functions plus an
extended `tests/connected-family.test.ts` assertion for the new field's default; a new rollback-only
`supabase/tests/shared_music_library.sql` (run against the live local Supabase instance alongside the
pre-existing four suites, not vitest) proves sibling/cross-family isolation, the per-child toggle
hiding/restoring listener access without touching caregiver visibility, update-in-place with a
revision bump and re-targeting to a sibling, the cross-family id-collision guard, input validation,
soft-delete semantics, and the kill switch. Lint/typecheck pass; 352 Vitest tests (up from 350) and
the 152-test content audit pass; the migration and all five SQL suites were applied/run against the
live local instance with zero errors. Manually smoke-tested in the Expo web preview: local-family
mode (which shares this code) is unaffected and shows no sharing UI. Full two-device
caregiver-shares/listener-sees acceptance (real pairing, real auth) was not exercised — consistent
with every prior Connected Families phase, that's a physical/two-device release gate, not an
implementation-phase one.

The existing application remains at Phase 2 (full-catalog conversion). Installed and visually verified on a real iPhone; lesson
content and overall publication status for the original 10 routes are author-approved and unchanged.
The 909-page unit catalog import still produced 60 additional strict draft routes (skipping eight
overlaps with the existing curriculum), but as of 2026-11-18 those routes are **no longer seeded into
the app** in either development or production — `src/content/index.ts`'s `RAW_UNITS` seeds only the
10 approved units, and the route directory/Home carousel show exactly those 10. The 60 catalog-drafts
files remain on disk as unseeded, strict-schema-valid source material for Lesson Packs (covered by a
standalone test), to be bundled into further packs the same way Pack 01 and Pack 02 were.
Unverified tracks publish only behind a repeated parent-preview requirement.
The app display name is **Listening Required**; the book/curriculum title remains *Required Listening*.
The About tab's "Get the guide" panel no longer links to Amazon: its second tile now opens
`/request-unit`, a form where families suggest an artist, album, genre/era or theme (with why, must-hear
picks, listener age, lane and optional name/email). Submissions go through the RPC-only
`submit_unit_request` in migration `0011_unit_requests.sql` into a client-unreadable
`connected_families.unit_requests` table (kill switch `feature_flags.unit_requests_enabled`, idempotent
client id, per-user and global hourly caps). Builds without Supabase configured show the form disabled.
Phase 0 (product, rights and safety decisions) and the byline are still open and need the author.
**Connected Families Phases 0–6 are all implemented in code.** The account-free local mode remains
intact, while configured builds now use the real Supabase backend for caregiver auth, anonymous
listener identities, pairing, per-child assignments, queue ordering, manual/automatic release,
progress, completion, crate entries, family-visible reflections, import/export/delete, device
revocation, listener unlink, and multiple caregivers per family (Phase 6, below).
`src/stores/connected-family-store.ts` retains the Phase 1 in-memory fixture only when Supabase is
not configured.

The server authority is migration `supabase/migrations/0007_connected_content_sync.sql`: connected
content writes are RPC-only; transactions lock the child, enforce the one-active-assignment invariant,
reconcile auto-release, validate the pinned eligibility/destination contract, record idempotent
mutation receipts, bump sync revisions and emit audit events. SQL contract and transaction suites
under `supabase/tests/` pass against the live local `supabase-db`, including replayed completion,
sibling-child RLS isolation, denied direct writes, and idempotent crate/reflection/progress/import.
The server-side pairing and auto-release kill switches are also enforced by RPCs.

The client now has a native SQLite cache and ordered outbox (with an in-memory web implementation),
uploads stable mutation IDs before pulling authoritative state, reports pending/offline work honestly,
syncs when Listener returns to the foreground, and drops to revoked mode when membership disappears.
Grown-up queue controls cover core and installed-pack lessons, exact canonical provider URLs or
listen-together, reorder/release/skip/withdraw/reopen, and a confirmation naming the lesson that an
auto-release toggle will activate. Listener routes expose only active/completed assignments plus the
child's crate, save stage progress and family-visible reflections, and keep provider access behind the
approved exact destination. Local-family import previews its scope and uses an idempotency key.

Pairing QR codes now carry an OS-neutral HTTPS link and `/connect/join` accepts its code query.
`app.json` registers the corresponding iOS Associated Domain and verified Android App Link; the
website-side AASA and `assetlinks.json` deployment requirements are documented in
`docs/CONNECTED_FAMILIES_LINK_ASSOCIATION.md`. Those website files, a fresh native build, live
email-OTP/camera checks, offline restart/reconnect QA, accessibility, privacy/store review, and the
two-physical-device iOS↔Android matrix remain release acceptance gates. They are not code-completion
claims. Phase 5 adds migration 0008's allow-listed operational monitoring, an adversarial SQL suite
for monitoring/RLS/revocation/deletion/kill switches, accessibility headings and pairing labels,
keyboard avoidance, motion-free pressed feedback, and
`docs/CONNECTED_FAMILIES_PILOT_RUNBOOK.md`. Remote notifications remain deliberately off because
foreground sync is sufficient and no pilot evidence justifies the additional token/credential surface.
Phase 5's external exit (privacy review, trusted-family pilot, physical cross-OS matrix, real deletion
check and isolated backup/restore drill) is not signed off.

**Phase 6 (multiple caregivers per family) is implemented**, migration
`supabase/migrations/0010_multi_caregiver.sql`: `family_members.role` is now `'owner' | 'caregiver'`
(a partial unique index enforces exactly one owner per family at all times); only the owner can
invite (`create_family_invitation`, email-addressed, replaces any still-pending invite to the same
email), revoke an invitation, remove a caregiver, transfer ownership, or delete the family; every
caregiver has equal day-to-day power over every child. `create_family` and
`accept_family_invitation` both reject an anonymous (listener-device) identity outright — "never
let a child-device identity promote itself" is enforced in SQL, not just client-side. The
`/connect/sign-in` screen checks for pending invitations right after OTP verification and offers
Accept before falling back to "set up my own family"; a new `/caregiver/team` screen lists the
roster (with fellow caregivers' emails, via `list_family_caregivers()`), sends/revokes invitations,
and exposes remove/transfer (owner-only, gated client-side to avoid a confusing server error, but
the server enforces it regardless of what the UI shows). Multiple *children* per family needed no
new work — proven already by Phase 3/4's own sibling-isolation tests.
Verified against the live instance: `supabase/tests/connected_multi_caregiver.sql` (rollback-only)
proves the full lifecycle, including that a stranger can't even SELECT an invitation addressed to
someone else (RLS hides it, not just a permission error), an anonymous identity is rejected at
every turn, and exactly one owner exists after a transfer. Not verified this session: the
`/caregiver/team` UI itself end-to-end (same OTP/SMTP blocker as `/connect/sign-in` generally —
confirmed only that it renders and redirects correctly when not in caregiver mode).

The earlier shared-Supabase caveats still apply: anonymous auth was enabled globally; an unrelated
`public.handle_new_user()` trigger was patched to ignore emailless users; and a harness notification
exposed the shared instance's `.env` secrets in the session transcript. The user chose not to rotate
the local-only instance, but rotation remains prudent if that transcript is retained.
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

**Checks (latest run 2026-11-30)**
- 2026-11-30 Streaming Redesign Phases 4–5: `npm run lint`, `npm run typecheck`, full `npm test`
  (332/332), and the 152-test content audit pass. Seven focused tests cover lane-scoped local search,
  verified-only release exposure, punctuation matching without identity merge, provider/playback truth
  separation, existing scoped learning links, local route guards/listener isolation, and no fabricated
  history/metadata. Browser QA covers Listen/Explore/Search/artist/track at 320/430 points and artist
  at synthetic 150% text, with no horizontal overflow or runtime exceptions; the pass found and fixed
  a clipped Search clear action at 320 points. Pinned Expo Doctor remains 19/20 on the same six SDK 58
  package recommendations.
- 2026-11-30 Streaming Redesign Phase 3: `npm run lint`, `npx tsc --noEmit`, full `npm test`
  (325/325), and the 152-test content audit pass. Nine focused tests cover exact handoff allowlisting,
  mock production exclusion, stale resolution cancellation, observed-only state, automatic-advance
  revalidation/blocking, identity invalidation, route compatibility, listener isolation, and
  non-overlay mini-player placement. Browser QA passes at 320/430 points and a synthetic 150% text
  stress pass. Pinned Expo Doctor remains 19/20 on the same six SDK 58 package recommendations.
- 2026-11-30 unit requests: `npm run lint`, `npx tsc --noEmit`, and `npm test` pass (283/283, incl.
  new `tests/unit-requests.test.ts`). `supabase/tests/unit_requests.sql` passes against a local Postgres 16
  with a stubbed `auth` schema (RLS/grant denials, validation, idempotent replay, rate limit, kill switch).
  Web preview screenshots confirm the new About tile and form; a live end-to-end submit against a
  configured Supabase project was not run.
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
2. Original app-plan Phase 0 items in plan §2: audience/age floor, rights, privacy, providers,
   business model. The streaming-redesign audit carries these forward as explicit owner decisions;
   it does not invent answers.

**Known gaps / deliberate deviations**
- Routes live in `src/app/` (Expo SDK 58 convention) rather than `app/` as sketched in the plan.
- The concept-only listening focus wheel and conversation-route choices are intentionally omitted;
  the content schema has no approved options for them. Notice uses the allowed unsaved “I noticed
  something” acknowledgement instead of fabricated answers.
- No caregiver PIN, voice notes or annual crate snapshot yet (Phase 2).
- No Maestro E2E flow yet; the web walkthrough script is not committed.

---

## Next step

**Native: the 2026-12-04 bug-fix/port round above is deliberately not yet on a CI build or a
device.** The owner may fold in more bugs before that happens — once they confirm there's nothing
else to batch in, push the branch, trigger `.github/workflows/build-native-ios.yml`, download the
IPA, and `xtool install` it for a real visual/behavioral pass (dark-mode colors and all three new
onboarding/banner screens have had zero on-device confirmation yet).

**Native iOS App Store release:** the workflow itself is done and working (see Current state) —
multiple builds have uploaded and fully processed. What's left is entirely outside this workflow:
actually submitting a build for App Review needs App Store listing metadata (description,
keywords, support URL), screenshots for each required device size, an app privacy questionnaire,
and an export-compliance answer, none of which exist yet. None of that is blocked by anything
technical at this point — it's just not started.

**Native SwiftUI showcase:** use the now-connected registered iPhone, then capture the matrix listed in
`docs/native-redesign-evidence/IMPLEMENTATION_REPORT.md`: the six 390×844 reference states plus
320/375/430 widths, iPad, largest Dynamic Type, dark appearance, Reduce Motion, warning/unavailable/
empty states, Profile, and Release/Debug Playback Options. Compare those ordinary native captures
side-by-side with `docs/design/listening-required-reference.png`; refine layout/art/type until every
visual rubric category passes. Run the shared Xcode scheme and VoiceOver/Voice Control checks. Do not
call the redesign visually accepted from the successful xtool builds alone. Also decide whether to
repair the pre-existing Package.swift Linux topology so literal `swift test` excludes the SwiftUI app
target without breaking xtool's cross-compile discovery. The target deliberately does not connect to
Expo stores, SQLite, Supabase, provider URLs, or Connected Families authority; that would require a
separately approved migration architecture. Since the 2026-12-04 Home/Browse/My Crate redesign,
also: run VoiceOver/Dynamic Type specifically over the new Passed Down transport card, the
Foundational Units/Packs carousels, and the pack unit-install flow; give the pack-installed units a
real `whyItMatters`/`passedDownBlurb`/final-project-options content pass instead of the current
mechanical derivation from the pack's own editorial copy (see Current state); and if more native
Swift files get added later, remember `project.pbxproj` is hand-maintained and won't pick up new
files automatically the way `Package.swift`'s targets do.

**Streaming Redesign:** continue Phase 10 from
`docs/streaming-redesign/PHASE_10_RELEASE_AUDIT.md`. Intentionally align the six Expo SDK 58 patch
dependencies, create fresh EAS development/preview builds, and run the
physical iOS/Android/iPad, accessibility, offline/restart/auth-expiry/deep-link/interruption, SQLite
and 0012→0013 upgrade, deletion/export, backup/restore, and two-device sharing matrices. Close the
existing Connected Families link-association/privacy/store/pilot gates with evidence; do not mark the
phase complete from exports alone. Independent listener catalog browsing
remains denied beyond Phase 9's narrow caregiver-shared-collection exception; revisit only with a new
owner decision. Listening history sync remains unbuilt — there is still no real observable listening
event anywhere in the app to sync; this isn't a Phase 10 task, it needs a real source first (e.g. a
Phase 8 provider decision reversal, or some other verified play signal). Native SQLite exercises the
same migration contract as the web/in-memory repository but has not been verified on a physical
device yet; include it in the next native-build pass. The production-provider decision is closed
(external hyperlink handoff, Free, default audience) — do not revisit it without a new owner
decision; rights/byline/seller and artwork licensing remain separately open before any public release
or art acquisition.

First, visually inspect the corrected showcase shell on the registered iPhone at 320/375/430-point
widths, including Dynamic Type and VoiceOver. The prior installed screenshot is evidence of the
superseded Sound Traffic shell, not of a stale bundle. The Mac previously used to serve/install the
development client (`10.0.0.141`) was unreachable when this correction was completed; reconnect it,
sync this commit, and run Metro from that exact checkout before judging the new UI.

The Expo dependency mismatch should be handled as a separate owner-approved SDK 58 alignment change,
not hidden inside the visual phase. Run the full baseline after any alignment and require a fresh
native build before claiming native compatibility.

**Artist/unit requests:** apply `supabase/migrations/0011_unit_requests.sql` to the hosted Supabase
project, submit one test request from a configured build, and decide who reviews
`connected_families.unit_requests` (e.g. the Supabase table editor) and how often.

**Lesson Packs Phase 2 is fully closed. Connected Families Phases 0–6 are all code-complete; the
next Connected Families work is physical/policy pilot acceptance, not further implementation.**

1. ~~Review `docs/CONNECTED_FAMILIES_PLAN.md` Phase 0...~~ — done 2026-11-24, see
   `docs/CONNECTED_FAMILIES_PHASE0.md`.
2. ~~Build the Phase 1 local-only Connected Families slice...~~ — done 2026-11-24: assignment
   state machine, pairing lifecycle, protected caregiver/listener route shells, in-memory fixture
   repository/store, and 69 new tests, with two bugs (an Expo Router route collision and unstable
   zustand selectors) found and fixed by actually running the app in a browser.
3. ~~Implement Phases 2–4: backend/RLS/pairing plus server-authoritative connected content and
   offline sync~~ — done 2026-11-24. Locked, idempotent RPCs now own assignment/release/completion/
   progress/crate/reflection/import state; the app uses SQLite cache + outbox and the real backend;
   exact-destination approval, listener reflection/progress, installed-pack assignments, export,
   delete and unlink are wired. SQL contract/transaction tests pass against the live local database.
4. ~~Implement Phase 6: multiple caregivers per family~~ — done 2026-11-24. Owner/caregiver roles,
   email-addressed invitations, equal day-to-day caregiver access, and owner-only invite/remove/
   transfer/delete, all enforced in SQL and proven against the live instance (see
   `supabase/README.md`'s "Multi-caregiver RPCs"). Per the plan's own sequencing, a real pilot
   should still start with one caregiver before onboarding a second.
5. Complete Connected Families release acceptance:
   - deploy the AASA and `assetlinks.json` files described in
     `docs/CONNECTED_FAMILIES_LINK_ASSOCIATION.md` with the production Android signing fingerprint;
   - produce a fresh native development/release build containing the current native modules and link
     configuration, then verify caregiver email OTP (including the new "you've been invited" branch
     on `/connect/sign-in`) and real-camera QR scanning;
   - test offline completion/reflection/crate/progress through app restart and reconnect, revocation,
     deletion, retry/idempotency, and Dynamic Type/VoiceOver;
   - run the release-blocking two-device matrix in both iOS caregiver → Android listener and Android
     caregiver → iOS listener directions, including background/foreground sync and deep links;
   - obtain the qualified privacy/store review required by `docs/CONNECTED_FAMILIES_PHASE0.md`.
   - execute and sign off the physical, accessibility, upgrade and isolated backup/restore checklist
     in `docs/CONNECTED_FAMILIES_PILOT_RUNBOOK.md` with trusted pilot families, including a real
     second caregiver accepting an invitation on their own device.
6. ~~Editorially review Pack 1 and Pack 2's source units~~ — done 2026-11-18: bud-diaz approved all
   10 source units (Al Green, Teddy Pendergrass, Ronald Isley, Frankie Beverly & Maze, Chaka Khan,
   Drake, Future, The Weeknd, Young Thug, Wale). Both packs' own `review.status` is `approved`.
7. ~~Deploy to paperweighthq.com~~ — done 2026-11-18: `catalog.v1.json` and both pack manifests are
   live at `/required-listening/packs/...` (hosted on the `paperweight-systems-web` Vercel project via
   [PR #17](https://github.com/bud-diaz/paperweight-systems-web/pull/17) and
   [PR #18](https://github.com/bud-diaz/paperweight-systems-web/pull/18)), with `developmentOnly:
   false` and `review.status: approved`.
8. ~~Test both packs' production download path on-device~~ — done 2026-11-20 on "CJ's iPhone 2" with
   a fresh EAS development build containing `expo-crypto`/`expo-file-system`: fresh install (both
   packs), offline launch, a failed download classified retryable and recovered via Retry, and
   removal/reinstall reconnecting prior explored/reflection state. Update-replacement wasn't
   exercised (neither pack has a v2 yet) — verify it the first time either pack actually ships one.
9. Continue bundling the remaining 50 catalog-drafts units (`docs/UNIT_CATALOG_IMPORT.md`) into further
   packs the same way, rather than re-adding them to `RAW_UNITS`; do not approve a unit until its
   lesson prompts and provider-version notes are reviewed.
10. Run VoiceOver, Dynamic Type, provider hand-off (including separate YouTube and YouTube Music
   choices), Home route swiping, the Field Manual and unit briefing gates, Final Project flow, Talk
   keyboard clearance, persistence, destructive-data checks, and the About icon-button rows at the
   320px minimum width on the registered iPhone.
11. Review remaining track spelling, search metadata, and safety lanes. Keep unverified tracks under
   the caregiver-preview policy; this audit no longer blocks approved units from publishing.
12. Decide the byline (see Open decisions) whenever convenient — it doesn't block curriculum use.
13. A `.github/workflows/release-app-store.yml` (EAS Build + Submit, modeled on modebi's App Store
    release action) was added 2026-11-20 but hasn't been run — it needs `EXPO_TOKEN`,
    `ASC_API_KEY_ID`, `ASC_API_ISSUER_ID`, and `ASC_API_KEY_P8_BASE64` set as repo secrets first (the
    last three may be reusable from modebi's, since both apps share Apple team `6PA43G2WVX`), and an
    App Store Connect app record must already exist for `com.requiredlistening.app` under that team.
    Before the first production build, run
    `scripts/ubuntu/setup-production-build-credentials.sh` interactively once to create or confirm
    the App Store distribution credential and provisioning profile in EAS.

---

## Log

Newest first. One line per commit: date, short hash once known, what changed.

- 2026-12-04 (uncommitted): Native: fixed the `UnitOverviewView` acknowledgement auto-advance bug
  and added a "review again" link; persisted `providerSettings`/`lane` via a new `SettingsStore`
  (UserDefaults); gave the Home tab per-lesson progress text; fixed the grown-up sign-in ATS
  failure (`Secrets.swift` now points at the real HTTPS endpoint); added adaptive dark-mode
  colors to `LRTheme` and removed the three forced-light overrides; added a lesson stage banner
  (`LRStageBanner`) and made the lesson header's back button step back one stage instead of
  exiting; added a first-run "For Grown-Ups" + content-notice/field-manual onboarding gate that
  didn't exist before. Marked the native app primary in this file per the owner's request. Not
  yet pushed to CI/device — see Next step.

- 2026-12-04: Merged `feat/native-ios-streaming-redesign` into `main` via PR #4 (one real conflict:
  main had its own earlier, simpler commit for `.github/workflows/build-native-ios.yml`, added
  separately just to register the workflow for dispatch; resolved by keeping the branch's
  since-iterated, keychain-caching version). Added `.github/workflows/release-native-ios.yml`,
  scaffolding an App Store Connect release archive/export/upload for the native target — not yet
  run; see Current state for the three prerequisites still missing before it can actually ship a
  working build to real users.

- 2026-12-04 (`2c1c4a2`..`5080e47`): Redesigned native Home/Browse/My Crate per owner feedback: a
  rotating Passed Down transport card above a collapsible Your Curriculum; fixed the unit-tap
  navigation no-op (orphaned unbound path → plain `NavigationLink`s); Browse's artist section
  renamed/reordered/carouselled as "Foundational Units", with a new "Packs" section replacing
  "Listening Collections" and a Supabase-backed "Suggest an artist/unit" form; fixed the
  non-functional preferred-provider setting with a real `ProviderSettings` model; removed the one
  user-facing Expo-app mention. Added `PackCatalog` (`Core/Persistence/PackMapper.swift`) to browse
  and install individual pack units directly into SwiftData, bundling Expo's two pack manifests as
  app resources. `2c7d19d` separately registers all new Swift files/resources in the
  hand-maintained `project.pbxproj` (first CI run failed with "cannot find type in scope" for every
  new symbol — SwiftPM's `Package.swift` targets glob their directories but the Xcode project lists
  files explicitly). `2967457`/`90a3b92`/`5080e47` are on-device-feedback follow-up fixes to the new
  transport card (a `GeometryReader`-based layout bug where a Canvas-backed `SleeveArtwork` given a
  flexible `maxWidth: .infinity` frame rendered wider than the screen; then padding/centering/line-
  limit polish). Added 7 new `Tests/ListeningRequiredCoreTests` cases for the new pure-logic types.
  Built/signed via `.github/workflows/build-native-ios.yml` on a macOS runner each round and
  installed on "CJ's iPhone (2)" via `xtool install`; this sandbox can't compile the SwiftUI/SwiftData
  layer at all (no SwiftData on stock Linux Swift, and xtool's `actool`/`ibtool` are macOS Mach-O
  binaries with no emulation here), so CI + on-device install was the only real verification loop —
  several issues (the layout bug above, carousel alignment, blurb truncation) were only caught that
  way. No VoiceOver/Dynamic Type pass or design-rubric screenshot capture done yet.

- 2026-12-02: Added xtool's `iconPath` for the standalone native target, pointing to the existing
  1024×1024 yellow hand-and-cassette launcher artwork. Rebuilt and signed the Debug IPA, verified the
  packaged `icon.png` is byte-identical to `assets/icon.png` and selected by `CFBundleIconFile`, then
  installed it successfully over USB on "CJ’s iPhone (2)".

- 2026-12-01: Rebuilt the standalone native SwiftUI showcase against the supplied six-screen design
  specification/reference: three-tab Home/Browse/My Crate shell, full yellow mastheads, cream liner-
  note surfaces, asphalt session/player surfaces, compressed type, six stable Canvas sleeve motifs,
  vinyl session art, focused five-stage learning, semantic Crate rows, and matching adjacent Artist/
  Profile/Playback Options surfaces. Preserved actual catalog/safety state and removed the unrelated-
  lesson fallback, fake category chrome, no-op queue, and Release transport. Debug and Release signed
  xtool builds pass; exact core sources pass 6 tests in a core-only harness. Literal repository
  `swift test` retains its pre-existing Linux SwiftUI/Combine failure. Native before/after captures
  remain blocked because the Mac is unreachable and no iPhone is connected; the evidence report
  explicitly leaves visual acceptance open.

- 2026-12-01: Installed and device-verified the signed native SwiftUI Debug IPA successfully on
  "CJ’s iPhone (2)" via xtool/USB. Automatic launching reached the app but xtool reported
  `DebugserverClient.Error.unknown` twice; manual Home Screen launch and visual/accessibility review
  remain open.

- 2026-12-01: Converted the native SwiftUI showcase package to xtool's supported SwiftPM app layout,
  aligned its bundle identifier with `com.requiredlistening.app`, fixed two full-iOS-compiler findings,
  and built/provisioned/signed a 2.7 MB arm64 Debug IPA with xtool 1.22.2. Installation is waiting on
  the registered iPhone to be connected over USB; xtool found no device during the initial wait.

- 2026-12-01: Added a separate iOS 17 SwiftUI showcase under `native/ListeningRequired` on branch
  `feat/native-ios-streaming-redesign`: four tabs, education-first Listen and Explore, persistent
  mini-player, honest external-handoff player, artist/collection details, Crate, Profile, and the
  complete five-stage lesson flow. Reused approved catalog facts, generated all artwork in SwiftUI,
  gated deterministic transport to Debug, and added a hand-authored Xcode project/shared scheme plus
  five platform-independent Swift tests. Swift tests, compiler parsing, and pbxproj validation pass;
  macOS Xcode/simulator/device verification remains open.

- 2026-12-01: Corrected the streaming redesign's visual implementation after the on-device build
  exposed that new Phase 4–6 features had merely been inserted into the legacy Sound Traffic home.
  Rebuilt Home, Explore, Artist, Now Playing, Crate, Profile, shared artwork/track/playback controls,
  and the tab bar around the cream/dark/yellow composition in `Listening Required App Showcase.png`,
  without inventing unsupported catalog metadata or playback/history capabilities. Updated the
  visual-contract test; typecheck, lint, all 355 Vitest tests, and fresh web/iOS exports pass. Physical
  iPhone verification remains open because the registered Mac at `10.0.0.141` was unreachable.
- 2026-12-01: Audited Streaming Redesign Phases 6–9 and began Phase 10. Added the release evidence
  log and migration `0013_shared_music_library_hardening.sql`: shared collection identity is now
  `(child_id, id)` (fixing the sibling re-targeting bug), exact retries are idempotent, stale writes
  use optimistic revisions, shared snapshot JSON is strictly validated/capped, revoked devices and
  the feature kill switch hide listener data, and unshare is child-scoped. The collection UI now
  separates updating a shared copy from stopping sharing. Tightened saved-item source identity,
  duplicate quarantine, newer-SQLite-schema rejection, and canonical atomic collection timestamps;
  added three unit tests. Lint/typecheck, 355 Vitest tests, 152 content-audit tests,
  web/iOS/Android exports, the updated shared SQL suite,
  and the existing contract/transaction/pilot/multi-caregiver suites pass. Expo Doctor remains
  19/20 with six patch recommendations. The unit-request suite initially exposed a stale local RPC
  signature and passed after reapplying checked-in migration 0011. All physical/accessibility/
  operational/legal/pilot gates remain open, so Phase 10 is explicitly in progress rather than complete.
- 2026-11-30: Completed Streaming Redesign Phase 9 (family streaming controls) and stopped before
  Phase 10. Owner decisions: independent listener catalog browsing stays denied, with one narrow
  exception — a caregiver may share a specific local music-library collection with one connected
  child, per child, shared by default; listening history sync was requested but not built (no real
  observable listening event exists anywhere in the app to sync yet). Added migration
  `0012_shared_music_library.sql` (`children.share_music_library` toggle, `shared_music_collections`
  table, RPC-only writes with a cross-family id-collision guard and a `shared_library_enabled` kill
  switch, no mutation-receipt idempotency since every write is caregiver-authored online) and a new
  rollback-only `supabase/tests/shared_music_library.sql` proving sibling/cross-family isolation, the
  toggle, revision bumps, the id-collision guard, validation, soft-delete, and the kill switch — all
  run against the live local Supabase instance alongside the pre-existing four suites with zero
  errors. Client: `src/music/collections/sharing.ts`'s flat snapshot type, `ChildProfile.
  shareMusicLibrary`, a non-destructive SQLite cache version bump, and `connected-family-store.ts`
  plumbing reusing the existing foreground-pull sync path; UI additions on the collection detail
  page, per-child caregiver screen, and the listener's read-only "Shared with you" Crate section.
  Lint/typecheck, 352 Vitest tests (up from 350), and the 152-test content audit pass; pinned Expo
  Doctor remains 19/20; local-family mode manually smoke-tested unaffected in the Expo web preview.
  Full two-device caregiver-shares/listener-sees acceptance remains a Phase 10 physical-device gate,
  consistent with every prior Connected Families phase. No dependency, native build, or change to the
  "independent listener browsing: denied" default beyond the one narrow exception above.
- 2026-11-30: Completed Streaming Redesign Phase 8 (authorized provider) and stopped before Phase 9,
  closed via the plan's own exit clause rather than a native spike: the owner decided production
  playback stays an external hyperlink handoff to the family's configured service(s) (no embedded Apple
  Music/Spotify SDK), confirmed the default audience posture, and set the business model to Free.
  Recorded in `docs/streaming-redesign/PROVIDER_FEASIBILITY.md`. Added `Settings.preferredProvider`
  (optional, one of the family's enabled services, or null) and `effectivePreferredProvider` in
  `src/lib/links.ts`; `ProviderSearchSheet` (shared by every external-search call site) now opens the
  preferred service behind one "Continue to {service}" button, with "Use a different service" revealing
  the full picker, while the mandatory preview/caregiver-note warning still shows every time and
  `isAllowedUrl`/`isAllowedExactDestination` are unchanged. Turning a service off clears it as the
  preference. Added `tests/links.test.ts` and a `Settings` schema test. Lint/typecheck, 350 Vitest tests
  (up from 346), and the 152-test content audit pass; pinned Expo Doctor remains 19/20; manually
  verified in the Expo web preview (preferred-service collapse, fallback picker, and auto-reset on
  disabling a service). No native build, dependency, permission, server, or listener-authority change.
- 2026-11-30: Completed Streaming Redesign Phase 7 (Listen & Learn integration) and stopped before
  Phase 8: added `developmentMockItemForLessonTrack`, deriving a lesson track's exact catalog identity
  with the same functions the normalized adapter uses (never a placeholder id), and wired `LessonFlow`'s
  Listen stage to a development-only "Play in this app (dev mock)" action per eligible track that goes
  through the single `usePlaybackStore` (same store `/player` uses) instead of a second session, with a
  live "Playing in this app" indicator when that track is the active item. No production play action was
  added since no catalog `TrackVersion` has an approved-exact destination yet (a real-provider button
  would always be blocked) — consistent with the project's standing rule against showing an affordance
  that can never currently succeed. Briefing/Notice/Talk/Crate, reflections, explored/undo, next
  lesson/Final Project routing, and the separate listener shell's own exact-URL listen action are all
  unchanged. Added three `tests/lesson-playback.test.ts` tests. Lint/typecheck, 346 Vitest tests (up
  from 343), and the 152-test content audit pass; pinned Expo Doctor remains 19/20; manually verified
  in the Expo web preview end-to-end (real lesson track played through the mock session, state preserved
  returning from `/player` to the lesson, lesson marked explored with the session still running). No
  dependency, server, permission, production provider, or listener-authority change.
- 2026-11-30: Completed Streaming Redesign Phase 6 (Crate expansion and local migration) and stopped
  before Phase 7: versioned saved-artist/liked-track/saved-release schemas with strict quarantine
  normalization; a transactional, foreign-key-checked SQLite migration plus a matching
  `SnapshotRepository` implementation; `FamilyExport`/export/delete coverage with a safe default for
  older exports; `useMusicLibraryStore` writing through artist/track/release profile save actions and
  feeding the catalog adapter's historical-reference/unavailable-item contract; and new Crate-tab
  "Your music"/"My collections" sections with `/crate/liked`, `/crate/saved`,
  `/crate/collection/new`, and `/crate/collection/[collectionId]` routes covering create, rename,
  delete, reorder, add/remove, and four predefined artwork options (`CollectionCard` gained a fourth
  `waves` pattern). No shared-collection toggle, Downloads, or Recently Played — those need Phase 9
  server authority, an authorized offline capability, or an observable play-history source that don't
  exist yet. Added 11 `tests/music-library.test.ts` tests. Lint/typecheck, 343 Vitest tests (up from
  332), and the 152-test content audit pass; pinned Expo Doctor remains 19/20; the new save/collection
  flows were manually exercised and confirmed to persist across navigation and reload in the Expo web
  preview. Native SQLite migration code is in place but not yet physically device-verified. No
  dependency, server, permission, production provider, or listener-authority change.
- 2026-11-30: Completed Streaming Redesign Phases 4–5 and stopped before Phase 6: education-first
  Listen with Crate-backed (not fabricated-history) continuity; curriculum-first Explore with only
  structured approved collections; lane-filtered local catalog search before separately warned
  provider search; and guarded, eligibility-rederived artist/track/verified-release profiles linking
  to the existing learning engine. Current missing release/era/genre/artwork metadata stays visibly
  unavailable rather than guessed. Added seven discovery/profile tests. Lint/typecheck, 332 Vitest
  tests, and the 152-test content audit pass; 320/430-point and synthetic 150% browser QA pass after
  finding/fixing a narrow Search clear-action clip; pinned Expo Doctor remains 19/20. No persistence,
  migration, dependency, server, permission, integrated provider, or listener-authority change.
- 2026-11-30: Completed Streaming Redesign Phase 3 only: added compatible Listen/Explore/Crate/Profile
  local tabs while retaining canonical routes; one non-persistent, revision-serialized playback store;
  exact-destination external handoff; a development/test-only deterministic no-audio mock; guarded
  player/queue routes; lifecycle invalidation; and a conditional non-overlay mini-player. Added nine
  playback/navigation contract tests. Lint/typecheck, 325 Vitest tests, and the 152-test content audit
  pass; 320/430-point and enlarged-text browser QA pass; pinned Expo Doctor remains at 19/20. Listener
  navigation/authority and all persistence, dependencies, native permissions, server schemas, and
  production integrated providers remain unchanged.
- 2026-11-30: Completed Streaming Redesign Phase 2 only: added strict normalized music entity schemas,
  provenance-based stable IDs, approved core/installed-pack derivation, shared lane and listener-
  assignment eligibility, explicit recording-version non-equivalence, no-guess missing metadata, and
  pack/version-removal placeholders retaining educational provenance. Added 17 catalog fixtures/tests;
  lint/typecheck, 316 Vitest tests, and the 152-test content audit pass; pinned Expo Doctor remains at
  its recorded 19/20 baseline. No persistence, provider calls, dependencies, routes, UI, or server work.
- 2026-11-30: Completed Streaming Redesign Phase 1 only: added compatible semantic tokens and a dark
  player palette; explicit loading/error/empty/offline/restricted states; presentational track,
  artist, collection, era, playback-control, and honest mini-player components; motion-free pressed
  feedback; and a double-guarded development gallery. Added 16 contrast/state/semantics/production-
  exclusion tests. Lint/typecheck, 299 Vitest tests, and the 152-test content audit pass; browser QA
  passes at 320/430 points and 160% scaling; pinned Expo Doctor remains at its recorded 19/20 baseline.
- 2026-11-30: Completed Streaming Redesign Phase 0 only: audited the actual repository and six-screen
  showcase, recorded route/data/permission/provider constraints and the current verification baseline,
  created all ten `docs/streaming-redesign/` architecture records, and stopped before behavioral,
  dependency, native, server, or production changes. Lint/typecheck, 283 Vitest tests, 152 content
  tests, and all four rollback-only SQL suites pass; pinned Expo Doctor is 19/20 on six recorded SDK
  package mismatches.
- 2026-11-30: Rearranged "Get the guide": top row Plan | Browse Packs | Paperweight, bottom row
  Suggest an artist | Clear data (delete confirmation now appears below the bottom row).
- 2026-11-30: Restyled the About tab's "Get the guide" panel in ink: browse button now uses a download
  icon labelled BROWSE PACKS, the red − button is labelled CLEAR DATA, and the suggest tile is yellow-on-black.
- 2026-11-30: Replaced the About tab's Amazon/book tile with a "Suggest an artist" button and form
  (`src/app/request-unit.tsx`) backed by migration 0011's RPC-only `unit_requests` table.
- 2026-11-30: Documented Connected Families Phase 7's pointer to its dedicated plan and added the
  interactive Ubuntu helper that provisions EAS's first App Store distribution credential/profile for
  `com.requiredlistening.app`; the release workflow can subsequently run non-interactively once its
  repository secrets and App Store Connect record exist.
- 2026-11-24: Implemented Connected Families Phase 6 (multiple caregivers per family): migration
  `0010_multi_caregiver.sql` adds an owner/caregiver role distinction (exactly one owner per family
  at all times, a partial unique index enforces it), email-addressed invitations
  (`create_family_invitation`/`accept_family_invitation`/`my_pending_invitations`), a roster RPC
  fellow caregivers can read (`list_family_caregivers`, including emails), and owner-only
  remove/transfer/leave/delete. Hardened `create_family` and `accept_family_invitation` to reject
  an anonymous (listener-device) identity outright, closing a pre-existing gap where a listener
  device could technically have called `create_family()` and become a caregiver of a brand-new
  family. Hit and fixed a real RLS bug while testing: a policy that queried `auth.users` directly
  failed for the `authenticated` role (no grant on that table) — fixed with a
  `current_user_email()` SECURITY DEFINER helper, same pattern as the existing `is_family_caregiver`
  helper. `supabase/tests/connected_multi_caregiver.sql` (rollback-only) proves the full lifecycle
  against the live instance, including that a stranger can't even SELECT an invitation addressed to
  someone else. Added the client service functions, store state/actions, a "you've been invited"
  branch on `/connect/sign-in`, and a new `/caregiver/team` screen (roster, invite, revoke,
  remove, transfer, leave). 276/276 vitest pass unmodified; the `/caregiver/team` UI itself wasn't
  verified end-to-end in-browser (same OTP/SMTP blocker noted for `/connect/sign-in` throughout
  this project) — confirmed only that it renders/redirects correctly.
- 2026-11-24: A separate concurrent session (remote branch `claude/required-listening-mobile-app-
  eoahs8`) had written Connected Families Phases 3–5 directly into this same local checkout as
  uncommitted changes between this session's own turns. Rather than trust the claim at face value,
  independently re-verified all of it before building on or committing it: `tsc`/`lint`/`vitest`
  (276/276) clean; migrations 0007/0008's tables and 35 functions genuinely exist in the live local
  `supabase-db`; all three `supabase/tests/*.sql` suites ran clean (rollback-only,
  `ON_ERROR_STOP=1`) against that live instance; a fork audited every Phase 5 claim (accessibility/
  keyboard/motion changes, operational-monitoring's privacy properties and real call sites, the
  SQLite outbox's real wiring, Universal Links config) against the actual files and found no
  fabrication. Filled the one genuine gap found: `cleanup_expired_pairing_challenges` and
  `cleanup_operational_events` were written but never scheduled — this instance's Postgres image
  already had `pg_cron` preloaded, so added migration `0009_cron_cleanup.sql` and scheduled both
  (every 15 minutes; daily at 03:00) with no container restart needed. Committed everything in four
  logical chunks (Supabase backend, domain/service/store/data layer, UI + Universal Links +
  accessibility, this file) since none of it had been committed yet.
- 2026-11-24: Implemented Connected Families Phase 5's in-repository hardening. Added migration 0008
  with write-only, allow-listed operational monitoring for sync/pairing/blocked releases, no free-form
  message/payload fields, five-minute duplicate suppression, deletion cascade and service-role cleanup;
  client failures map to categorical codes and offline sync failures use the existing outbox. Added a
  rollback-only pilot suite proving monitoring privacy, cross-family isolation, revoked-device denial,
  hard deletion and both server kill switches. The kill-switch test exposed ambiguous `where id`
  references in four RPC definitions; qualified all feature-flag lookups. Also fixed approval failing
  to trigger immediate activation when auto-release was already on. Hardened connected screens for
  headings, QR/code descriptions, keyboard avoidance, motion-free pressed feedback and descriptive
  reorder controls. Added the aggregate-monitoring/physical-matrix/accessibility/upgrade/backup/privacy
  pilot runbook. Remote push remains off pending actual pilot need; external Phase 5 sign-off remains.
- 2026-11-24: Finished Connected Families Phases 3/4. Added RPC-only, locked and idempotent Postgres
  transactions for queue/release/reconciliation/completion/progress/crate/reflections/local import,
  feature-flag enforcement, revision/audit bookkeeping and SQL contract/transaction tests. Replaced
  configured builds' in-memory connected content with a native SQLite cache plus ordered outbox and
  authoritative Supabase pull; added foreground sync, revocation handling, import/export/delete/unlink,
  installed-pack assignment lookup, exact-destination approval, queue transitions, listener progress,
  and family-visible reflection/crate activity. Registered OS-neutral HTTPS pairing links for iOS and
  Android and documented the website association files. Aligned SDK 58 packages with Expo's resolver;
  typecheck, lint, 274 tests, Expo Doctor (20/20), web/iOS/Android exports, and both live-database SQL
  suites pass. Remaining work is physical-device/release acceptance, not implementation.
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
