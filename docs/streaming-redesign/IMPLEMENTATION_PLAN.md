# Streaming Redesign Implementation Plan

Each phase is independently reviewable and rollbackable. Do not proceed automatically; obtain owner
approval after reporting the prior phase's actual tests and manual gates.

## Phase 1 — Sound Traffic System 2.0

Goal: shared semantic tokens and music-shaped presentation states, with no navigation, data, provider,
or behavior change.

Proposed file-level work:

| File | Change |
|---|---|
| `src/ui/theme.ts` | Add backward-compatible semantic surface/text/action/status tokens and dark player palette. |
| `src/ui/signage/SignButton.tsx` | Honor Reduce Motion/remove scale-only pressed feedback. |
| `src/ui/signage/SignPanel.tsx` | Add explicit offline/restricted/error/empty tones or compose equivalents. |
| `src/ui/music/TrackRow.tsx` | Presentational row accepting real metadata and explicit capability/status props. |
| `src/ui/music/ArtistCard.tsx` | Monogram/authorized-artwork card with missing-art state. |
| `src/ui/music/CollectionCard.tsx` | Editorial card; no hard-coded collection claims. |
| `src/ui/music/EraSign.tsx` | Accessible geometric era sign; labels are text, not artwork. |
| `src/ui/music/PlaybackControls.tsx` | Presentational capability matrix only; unsupported actions explain why. |
| `src/ui/music/MiniPlayer.tsx` | Presentational observed/external/mock states; no session logic. |
| `src/app/dev/music-ui.tsx` | Development-only gallery guarded by `__DEV__`; not linked in production. |
| `tests/` | Token contrast, semantics/state fixtures, production exclusion of the gallery. |

Acceptance: lint/typecheck/tests/Doctor baseline recorded; contrast and 320-point/large-text gallery
screens reviewed; no route, store, schema, persistence, permission, or server diff.

**Completed 2026-11-30.** The implementation is limited to semantic/presentation code plus the
`__DEV__`-guarded gallery route. The gallery is declared inside a false-in-production protected
route and redirects independently when the development flag is false. Browser rendering was
reviewed at 320 and 430 points and at 160% scaling on a 320-point viewport; essential copy remained
visible and wrapping layouts stayed intact. Lint and typecheck pass; 299 Vitest tests pass, including
16 new contrast/state/semantics/gallery-guard tests; the 152-test content audit passes. Pinned
`expo-doctor@1.21.8` remains at the recorded Phase 0 baseline of 19/20 with the same six package
recommendations. Native Dynamic Type, VoiceOver/TalkBack, and physical iOS/Android review remain
release gates. No store, schema, persistence, permission, provider, server, dependency, or production
data behavior changed.

## Phase 2 — Normalized catalog adapter

- Add strict Artist/Release/Track/TrackVersion/ProviderReference/EducationalReference schemas.
- Derive records only from approved seeded units and currently installed approved packs.
- Define deterministic stable IDs, duplicate-title/artist rules, clean/explicit/live/remaster
  non-equivalence, missing release metadata, and pack-removal placeholders.
- Add fixtures for collisions and multiple recording versions; keep unseeded drafts excluded.
- Do not persist a user library or call a provider.

Likely files: `src/music/catalog/*`, `src/music/eligibility/*`, schema/adapter tests. Existing content
JSON and review status remain unchanged.

**Completed 2026-11-30.** `src/music/catalog/` now defines strict schemas and a read-only adapter with
schema version 1. Artist identity is grounded in stable core-unit, pack-section, or source-track
provenance; Track and TrackVersion IDs exclude ordering and pack version. Duplicate display strings
are exposed through collision keys but never auto-merged. Clean, explicit, instrumental, live, and
remaster descriptors produce distinct version IDs; because current content lacks structured live,
remaster, and release evidence, the runtime adapter records those fields as unknown/null rather than
parsing titles. No current search URL is promoted to `ProviderReference`.

The adapter includes only approved seeded core units plus installed, approved, non-development packs;
lane filtering reuses the existing rule. Connected listeners default to an empty catalog and may see
only tracks referenced by assignment keys already authorized by the existing assignment layer.
Optional historical snapshots preserve labels and educational provenance as unavailable placeholders
after source/version removal without substituting a recording. Seventeen new tests cover strictness,
draft/development exclusion, lanes, reorder and pack-update stability, collisions, recording versions,
missing metadata, removal placeholders, and listener assignment scoping. Lint/typecheck pass; 316
Vitest tests and the 152-test content audit pass; pinned Expo Doctor remains at the same 19/20 baseline.
No content JSON, dependency, route, UI, store, persistence, provider call, permission, schema migration,
server, or production data behavior changed.

## Phase 3 — Navigation and playback shell

- Add four local tabs compatibly; keep `/`, `/units`, `/crate`, `/about`, `/settings`, and every
  protected route working.
- Add one `playback-store.ts`, deterministic development mock, external-handoff adapter, player/
  queue routes, and conditional mini-player.
- Preserve the separate listener shell and default-deny independent listener browsing.
- Never synthesize transport/progress for external handoff. Revalidate queue entries on every
  automatic advance.

**Completed 2026-11-30.** The visible local tabs are now Listen (`/`), Explore (`/explore`), Crate
(`/crate`), and Profile (`/profile`). The prior `/units` and `/about` tab routes remain valid hidden
compatibility destinations, and `/settings` plus every existing protected route remains in place.
Explore is a curriculum-only Phase 3 shell linking to the existing directory and packs; Profile is a
hub linking to the existing Field Manual, settings, and Connected Families surfaces. No search,
discovery feed, artist profile, or library behavior was pulled forward from later phases.

`src/stores/playback-store.ts` is the single non-persistent session/queue owner. It snapshots context,
cancels stale async work with revisions and abort signals, clears on identity/lane/role changes,
revalidates queue entries on insertion, start, automatic advance, catalog/sync changes, and foreground,
and stops at the first blocked automatic-advance item. The production external-handoff adapter accepts
only an exact allow-listed destination and reports launch only: it emits no events and provides no
position, duration, pause, seek, completion, or history. The no-audio mock refuses construction unless
explicitly enabled and is installed in the app only under `__DEV__`; every mock surface is visibly
labeled. `/player` and `/player/queue` are inside the existing local protected group. The separate
listener navigator is unchanged and receives no Explore, Profile, player, queue, provider control, or
independent catalog access.

The conditional mini-player is part of the tab-bar layout flow rather than an overlay, so content and
tab actions retain their space. Browser review passed at 320 and 430 points and with a synthetic 150%
text-size stress pass; mock labels, wrapped text, controls, mini-player, and all four tabs remained
visible without horizontal overflow. Lint/typecheck pass; 325 Vitest tests (including nine new Phase 3
contract tests) and the 152-test content audit pass. Pinned Expo Doctor remains at the recorded 19/20
baseline with the same six SDK 58 package recommendations. Native Dynamic Type, VoiceOver/TalkBack,
and physical iOS/Android review remain release gates. No persistence, dependency, native permission,
schema migration, server change, hosted audio, production integrated provider, or listener browsing
authority was added.

## Phase 4 — Listen, Explore, Search

- Education-first Listen ordering: active/unfinished learning before music continuity.
- Curriculum-first Explore; local eligible catalog search before separately labeled provider search.
- Approved structured editorial collections only. Add honest offline/empty/restricted states.

**Completed 2026-11-30.** Listen still leads with the first unfinished learning route and its briefing
gate. Music continuity follows that learning block and is limited to real guide tracks already saved
in the educational Crate; no provider handoff is called played, recent, or history. Explore leads with
the existing route directory and approved installed lesson packs, then exposes primary curriculum
artists from the lane-filtered normalized catalog. Proposed era/genre collections remain unpublished
because the current schema has no verified era/genre fields.

`/search` searches only the current eligible normalized catalog and returns stable artist, track, and
verified-release identities. Changing provider results are a separately titled action below local
results and always pass through a fresh external-search confirmation. Provider launch failure keeps
local lessons/catalog available and reports a retryable connection error; no enabled provider shows
a restricted state with a Settings action. Empty queries, no local match, no eligible artist, and
unpublished facets have explicit safe states. No search text, provider result, history, approval, or
library entity is persisted.

## Phase 5 — Artist, track, and release profiles

- Add profiles only for verified normalized metadata.
- Link profiles to existing unit briefings/lessons rather than creating a second learning engine.
- Use monograms/abstract art until artwork rights and provider attribution are satisfied.

**Completed 2026-11-30.** Guarded `/artist/[artistId]`, `/track/[trackId]`, and
`/album/[albumId]` routes re-derive the current catalog at the destination. Artist profiles put
reviewed Cultural Context and Required Listening first, link back to the existing core briefing,
pack, scoped lesson, and final-project paths, and show only eligible normalized tracks. Track profiles
identify the exact normalized version, repeat preview/explicit guidance, keep provider search outside
playback truth, and link to the existing learning engine. Release profiles render only when
`metadataStatus` is `verified`; partial/missing/direct-linked releases get an honest unavailable
state. The current runtime catalog has no verified releases, so no release association or album list
is fabricated. Every hero uses existing monogram/owned abstract presentation; there are no artist
portraits, cover URLs, guessed biographies, dates, genres, or related-artist claims.

Seven new discovery/profile tests bring the full suite to 332 tests. Lint/typecheck and the 152-test
content audit pass. Browser review covers 320/430-point Listen, Explore, Search, artist, and track
surfaces plus a synthetic 150% text pass; a clipped 320-point Search clear action found during review
was fixed and rechecked. Pinned Expo Doctor remains 19/20 with the same six SDK 58 recommendations.
Native Dynamic Type, VoiceOver/TalkBack, physical iOS/Android, and actual offline provider-launch
checks remain release gates. No dependency, persistence, schema migration, server change, native
permission, provider integration, listener browsing authority, or Phase 6 library work was added.

## Phase 6 — Crate expansion and local migration

- Introduce a versioned local library repository for liked items, saved entities, collections, and
  observable history.
- Run transactional/idempotent migrations with old-snapshot fixtures and recovery/export coverage.
- Keep educational Crate entries and source lesson references intact. No audio downloads.

**Completed 2026-11-30.** `src/music/collections/schemas.ts` adds a versioned
(`MUSIC_LIBRARY_SCHEMA_VERSION`) saved-item/collection/collection-item schema: liked tracks pin an
exact `trackVersionId` and a frozen snapshot (title, artist, monogram, educational references);
saved artists/releases pin their catalog id. `normalizeMusicLibrary` quarantines malformed rows,
drops orphaned or duplicate collection-item pairs, and renumbers positions instead of discarding the
whole library. `SQLiteFamilyRepository` adds a transactional `music_schema_meta`-gated migration
(foreign-key-checked, re-entrant) plus `saved_music_items` / `music_collections` /
`music_collection_items` tables; `SnapshotRepository` mirrors the same contract for web/in-memory use.
`FamilyExport`/`exportAll`/`deleteAll` include the music library, and an older export missing the
field parses with an empty one — no destructive migration for existing families.

`useMusicLibraryStore` owns saved items, collections, and ordered collection membership, persisting
every mutation through the active `FamilyRepository` and resetting on `deleteAll`. Liked/saved
actions on `/artist/[artistId]`, `/track/[trackId]`, and `/album/[albumId]` (added during Phase
5 follow-up work) write through this store. `useRuntimeMusicCatalog` feeds saved tracks back into the
catalog adapter as historical references, so a liked recording that a pack removal or lane change makes
unavailable renders as an honest "no longer verified" state instead of disappearing or pointing at a
substituted recording.

The Crate tab gained **Your music** (liked songs count, saved artists/releases count) and **My
collections** sections, preserving the original educational Crate above them. New routes:
`/crate/liked`, `/crate/saved`, `/crate/collection/new`, and `/crate/collection/[collectionId]` cover
create, rename, delete, reorder (move up/down), add/remove tracks, and four predefined abstract
artwork options (signal/grid/sun/waves — `CollectionCard` gained the `waves` pattern to match the
schema). A shared `CollectionPicker` lets any saved/liked item join or leave collections inline,
including creating a new one without leaving the page. No shared/"My Crate vs Shared" toggle, no
Downloads section, and no Recently Played were built: shared collections need Phase 9 server
authority, there is no authorized offline-audio capability, and there is no observable play-history
source yet (the only playback provider is Phase 3's dev-only mock or external handoff, neither of
which reports real listening events) — fabricating any of the three would violate the no-invented-data
rule.

Eleven new `tests/music-library.test.ts` tests cover schema strictness (including the liked-track
superRefine and the artist/release source-type mismatch cases), quarantine/de-duplication/renumbering,
the old-export migration default, and a full store round trip (save, like, create/rename/retheme a
collection, add/reorder/remove membership, remove an item cascading out of its collections) against
`SnapshotRepository`. Full suite: lint/typecheck pass; 343 Vitest tests (332 prior + 11 new) and the
152-test content audit pass; pinned `expo-doctor@1.21.8` remains 19/20 with the same six SDK 58
recommendations. Manually exercised in the Expo web preview: saved an artist, liked a track, created a
collection inline from the liked-songs picker, changed its artwork, and confirmed every change survived
navigation and reload through the real repository (not just the test fixture). Native SQLite migration
is implemented per the plan's gated/transactional contract described above but, consistent with this
project's existing test boundary (no other suite exercises `SQLiteFamilyRepository` directly), is not
unit-tested — it remains a physical-device release gate alongside Dynamic Type, VoiceOver/TalkBack, and
true offline checks. No dependency, route-guard, provider, permission, server, or listener-browsing
change was made; shared/server-synced collections, observable listening history, and audio downloads
remain explicitly deferred to later phases.

## Phase 7 — Listen & Learn integration

- Reuse `LessonFlow`; connect its Listen stage to the single playback session where eligible.
- Preserve all five stages, reflection/crate writes, manual explored semantics, next lesson/project,
  local reminders, provider warnings, and listener assignment capabilities.
- Learning remains complete when provider audio is unavailable or external.

**Completed 2026-11-30.** `src/music/playback/from-content-track.ts` adds
`developmentMockItemForLessonTrack`, a pure function that derives a lesson track's exact catalog
identity with the same `trackIdForSource`/`trackVersionId`/`versionDescriptorForSource` functions the
normalized adapter itself uses, so the mapping can never drift from the real catalog. It returns
`null` for a track outside the current eligible catalog (draft review, wrong lane, removed pack)
instead of inventing an identity.

`LessonFlow`'s Listen stage calls this for each song/instrumental track and, only in development
builds, renders a "▶ Play in this app (dev mock)" action beside the existing unchanged "Open Music ↗"
provider-search action. Pressing it calls the single `usePlaybackStore.play()` — the same store every
other screen uses — with the real lesson track's identity, `providerId: 'mock'`, and an
`educationalRef` back to the lesson, then opens `/player`. The row updates live to
"▸ Playing/Open in this app (dev mock) →" when that exact track-version is the store's active item,
and pressing it again reopens the player instead of restarting playback. No production ("Play in this
app") action was added: `evaluateRuntimePlaybackEligibility` already requires an approved-exact
`destination` for the real `external-handoff` provider, and — as Phase 2 established — no current
catalog `TrackVersion` has one, so a real-provider button would always resolve to "blocked" today.
Per this project's existing convention (era/genre browsing, release profiles, etc.), an affordance
that can never succeed stays hidden rather than shown disabled or guessed at; the honest state for
production users is the pre-existing "Music opens elsewhere" provider-search panel, unchanged.

Nothing about Briefing, Notice, Talk, or Crate changed: reflections, manual explored/undo, next
lesson/Final Project routing, Lesson Plan completion, and the Crate "add a song" flow all still write
through the exact same `useFamilyStore` actions as before. `LessonFlow` is only reached from the local
family's `lesson/[unitId]/[lessonId]` and `pack-lesson/[packId]/[lessonId]` routes, both of which
default to `FULL_LESSON_CAPABILITIES`; the separate listener shell's `AssignmentLessonCard` (used by
Listener mode and "preview as listener") is a different component with its own `ListenAction` that
still opens an approved-exact `Linking.openURL` directly — it was deliberately left untouched, since
extending listener capability into the shared playback session is explicitly Phase 9's call, not
Phase 7's.

Three new `tests/lesson-playback.test.ts` tests confirm the derived identity matches a real seeded
unit's track in `buildRuntimeCatalog`, that an unknown collection id returns `null` instead of a
fabricated identity, and that the same track produces the same `trackVersionId` (but a different,
non-colliding item id) when referenced from two different lessons. Lint/typecheck pass; 346 Vitest
tests (343 prior + 3 new) and the 152-test content audit pass; pinned `expo-doctor@1.21.8` remains
19/20 with the same six SDK 58 recommendations. Manually verified end-to-end in the Expo web preview:
completed a unit's overview gates, opened lesson `ck-01-chicago`'s Listen stage, pressed "Play in this
app" for the real "John Madden" track, confirmed `/player` showed that exact title/artist (not a
placeholder) with status "playing" and the correct mock duration, navigated back to the same lesson
(state preserved, not reset), saw the row read "▸ Playing in this app (dev mock) →", and confirmed
Notice, Talk, and Crate still rendered normally and "Mark lesson explored" still worked with the mock
session still active in the background — demonstrating the single-session, no-competing-sessions
contract holds across all five stages. No dependency, route-guard, provider, permission, server, or
listener-authority change was made.

## Phase 8 — Authorized provider

- Select at most one provider after current terms, child/family use, commercial model, platform SDK,
  authentication, subscription, attribution/artwork, credential, background, and store review.
- Build through CNG/config plugins/Expo Module; do not hand-edit generated native folders.
- Verify authorization expiry, no subscription, app absent, unavailable version, interruption,
  foreground/background, region relinking, revocation, and both physical platforms.
- If no provider is approved, record the block and retain external handoff.

**Completed 2026-11-30 via the plan's own exit clause: no provider approved, external handoff
retained.** The owner decided the production "play" experience is an external hyperlink to the
family's own configured streaming service(s), not an embedded SDK — closing this phase without a
native spike, credential, config plugin, or build. `docs/streaming-redesign/PROVIDER_FEASIBILITY.md`
records the decision alongside the audience (default: caregiver-led, listener assignment-only) and
business model (Free — no subscription, purchase, or ad-gated feature) answers.

The one concrete change: `Settings.preferredProvider` (optional, nullable, one of the family's already
turned-on services) lets a caregiver skip the "which service" choice. `ProviderSearchSheet` — the one
shared sheet every external-search call site already used (`search.tsx`, `track/[trackId].tsx`,
`LessonFlow`'s Listen stage, etc.) — now opens the preferred service directly behind a single
"Continue to {service}" button when one is set, with a "Use a different service" fallback that reveals
the full picker for that one launch. The mandatory preview/explicit/caregiver-note guidance still
renders before every launch regardless of preference, matching the existing repeated-warning
requirement; `isAllowedUrl`/`isAllowedExactDestination` and every other safety check are unchanged.
Turning a service off in Music Services clears it as the preferred choice via a new
`effectivePreferredProvider` helper, rather than silently keeping a stale preference — covered by both
a new `tests/links.test.ts` and a `Settings` schema test in `tests/crate-store.test.ts`. Lint/typecheck
pass; 350 Vitest tests (up from 346) and the 152-test content audit pass; pinned `expo-doctor@1.21.8`
remains 19/20. Manually verified in the Expo web preview: setting Spotify as preferred collapsed the
Listen-stage search sheet to one "Continue to Spotify" button (warning text intact), "Use a different
service" still revealed Apple Music, and turning Spotify off in Music Services reset the preference to
"Ask each time" and removed it from the preferred-service options. No native build, dependency,
permission, server, or listener-authority change was made.

## Phase 9 — Family streaming controls

- Define whether a listener may browse independently. Default remains assignment-only.
- Add server schema/RPCs only for approved shared collections/history/queue behavior.
- Add grants/RLS/idempotency/sibling/revocation/stale-queue tests and deletion/export coverage.
- Revalidate/stop on role, profile, lane, pack, destination, and sync changes.

**Completed 2026-11-30.** The owner decided: independent listener catalog browsing/autoplay stays
**denied** (unchanged); the local music library's "collections and liked songs" sync for a connected
child is **caregiver-decided per child, shared by default**, and a shared collection is visible to
that child's own listener device (a deliberate, narrow exception to "denied" — a caregiver pushing
curated content to one named child, not the child browsing the catalog independently). Listening
history sync was explicitly requested but is **not built**: nothing in this app, local or connected,
currently produces a real observable listening event to sync (Phase 8 kept playback an external
hyperlink handoff with no completion signal), and fabricating one would violate the project's
standing no-invented-data rule; a future phase can add it once a real source exists.

Migration `0012_shared_music_library.sql` adds `children.share_music_library` (default `true`, the
per-child master toggle) and `shared_music_collections` (child-scoped, caregiver-authored name/
artwork/ordered item snapshots, revision, soft-delete). Writes are RPC-only from day one —
`save_shared_music_collection` (upsert by the client's own stable collection id; guards against a
cross-family id-collision takeover; blocked by a new `shared_library_enabled` kill switch),
`unshare_music_collection` (soft-delete), `set_child_music_library_sharing` (the toggle) — all
caregiver-authorized via the existing `is_family_caregiver`/`caregiver_family_id_for_child` helpers,
with no `client_mutation_id`/`mutation_receipts` idempotency (every write here is caregiver-authored
on an online screen, matching `approve_assignment`'s shape, not the listener/offline-outbox shape
`save_crate_entry` uses). RLS lets a caregiver always see their family's shared collections
regardless of the toggle, and lets the one child it's shared with see it only while
`share_music_library` is on and the row isn't soft-deleted — never a sibling, never another family.
`export_connected_family()` and the structural contract test were extended to cover the new table/
RPCs. See `supabase/README.md`'s "Shared music library RPCs" for the full RPC/test writeup.

Client-side: `SharedMusicCollection`/`SharedMusicItemSnapshot` (`src/music/collections/sharing.ts`)
define a flat display snapshot per saved item — never the full local `SavedMusicItem` — so nothing
beyond title/artist/monogram/catalog identity leaves the device. `ChildProfile.shareMusicLibrary`,
the SQLite listener cache (`connected-family.db` bumped to version 2, non-destructively adding a
column), and `connected-family-store.ts`'s `sharedCollectionsByChild` plumb this through the same
foreground-pull `syncChild`/`pullCloudChild` path every other connected entity already uses — no new
sync mechanism. UI: a collection's detail page (`/crate/collection/[collectionId]`) gets a "Share
with a connected listener" section in caregiver mode only; the per-child caregiver screen
(`/caregiver/children/[childId]`) gets the sharing toggle and a list of that child's shared
collections with a per-collection unshare action; the listener's own Crate tab gets a read-only
"Shared with you" section (title/artist text only — no play/open action, preserving the listener
shell's existing zero player/provider authority).

Two new `tests/music-library.test.ts` unit tests cover the pure snapshot/ordering functions (plus an
extended existing `tests/connected-family.test.ts` assertion for the `shareMusicLibrary` default); a
new rollback-only
`supabase/tests/shared_music_library.sql` (run against the live local Supabase instance, not
vitest) proves sibling isolation, cross-family isolation, the toggle hiding/restoring listener
access without affecting caregiver visibility, update-in-place with a revision bump and re-targeting
to a sibling, the cross-family id-collision guard, artwork/item-count validation, soft-delete
semantics, and the kill switch. Lint/typecheck pass; 352 Vitest tests (up from 350) and the
152-test content audit pass; the migration and every SQL suite (including the pre-existing four) were
applied/run against the live local instance with no errors. Manually smoke-tested in the Expo web
preview: local-family mode (which shares all this code) is unaffected and shows no sharing UI, as
expected. Full two-device caregiver-shares/listener-sees acceptance (real pairing, real auth) was not
exercised this session — consistent with every prior Connected Families phase, that's a physical/
two-device release gate, not an implementation-phase one.

## Phase 10 — Release hardening

- Full automated suite, native exports/builds, iOS/Android physical matrix, VoiceOver/TalkBack,
  Dynamic Type, Reduce Motion, keyboard, offline/restart, auth expiry, deep links, interruptions,
  deletion/export, upgrades/migrations, privacy/store disclosures.
- Close the existing Connected Families pilot/link-association/backup gates too.

**In progress since 2026-12-01.** The Phase 6–9 audit and first hardening slice are recorded in
`PHASE_10_RELEASE_AUDIT.md`. Automated app checks and all three platform exports pass. Migration
`0013_shared_music_library_hardening.sql` fixes the Phase 9 multi-child collection-key flaw and adds
revision, replay, payload, revocation, and kill-switch protections. Physical-device, accessibility,
offline/auth/deep-link, EAS build, privacy/rights, backup/restore, and pilot gates remain open; this is
not a Phase 10 completion claim.

## Open owner decisions

| Decision | Needed by | Default until decided |
|---|---|---|
| Public byline, copyright holder, seller/privacy entity, app text/art rights | Before public release/art acquisition | Byline remains `null`; no unlicensed art. |
| Audience/marketing age posture for the redesigned music service | Before provider selection | **Decided 2026-11-30:** caregiver-led family education; listener access stays assignment-only (the plan default, confirmed). |
| Free, paid, subscription, or bundled business model | Before provider selection | **Decided 2026-11-30: Free.** No subscription, purchase, or ad-gated feature. |
| Independent listener catalog browsing/autoplay | Before Phases 3–4 listener UI | Denied. (A narrow, caregiver-initiated exception shipped in Phase 9: a listener may see — not browse — a specific collection their own caregiver explicitly shared with them.) |
| Shared collections/history visibility and retention | Phase 9 | **Decided 2026-11-30:** caregiver decides per connected child, shared by default. Listening history is not built — no real observable listening event exists anywhere in the app yet. |
| Production provider | Phase 8 | **Decided 2026-11-30: external hyperlink handoff to the family's configured service(s), permanently — no embedded SDK.** See PROVIDER_FEASIBILITY.md. |
| Editorial collection names/content | Phase 4 | Proposed names are not published. |
| Artist/release/cover artwork source and license | Phase 5 | Monograms/owned abstract art. |
| Tablet product support | Phase 1/10 | Continue supporting iPad; layouts must adapt. |

## Required verification per implementation phase

Every phase runs `npm run lint`, `npm run typecheck`, `npm test`, and the current pinned Expo Doctor;
content phases also run `npm run content:audit`; server phases run all rollback-only SQL suites.
Native/API changes require a fresh development build and physical iOS/Android checks. Update
`HANDOFF.md` with exact results and stop at the assigned phase.
