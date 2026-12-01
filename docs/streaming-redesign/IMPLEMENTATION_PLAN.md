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

## Phase 7 — Listen & Learn integration

- Reuse `LessonFlow`; connect its Listen stage to the single playback session where eligible.
- Preserve all five stages, reflection/crate writes, manual explored semantics, next lesson/project,
  local reminders, provider warnings, and listener assignment capabilities.
- Learning remains complete when provider audio is unavailable or external.

## Phase 8 — Authorized provider

- Select at most one provider after current terms, child/family use, commercial model, platform SDK,
  authentication, subscription, attribution/artwork, credential, background, and store review.
- Build through CNG/config plugins/Expo Module; do not hand-edit generated native folders.
- Verify authorization expiry, no subscription, app absent, unavailable version, interruption,
  foreground/background, region relinking, revocation, and both physical platforms.
- If no provider is approved, record the block and retain external handoff.

## Phase 9 — Family streaming controls

- Define whether a listener may browse independently. Default remains assignment-only.
- Add server schema/RPCs only for approved shared collections/history/queue behavior.
- Add grants/RLS/idempotency/sibling/revocation/stale-queue tests and deletion/export coverage.
- Revalidate/stop on role, profile, lane, pack, destination, and sync changes.

## Phase 10 — Release hardening

- Full automated suite, native exports/builds, iOS/Android physical matrix, VoiceOver/TalkBack,
  Dynamic Type, Reduce Motion, keyboard, offline/restart, auth expiry, deep links, interruptions,
  deletion/export, upgrades/migrations, privacy/store disclosures.
- Close the existing Connected Families pilot/link-association/backup gates too.

## Open owner decisions

| Decision | Needed by | Default until decided |
|---|---|---|
| Public byline, copyright holder, seller/privacy entity, app text/art rights | Before public release/art acquisition | Byline remains `null`; no unlicensed art. |
| Audience/marketing age posture for the redesigned music service | Before provider selection | Caregiver-led family education; listener access stays assignment-only. |
| Free, paid, subscription, or bundled business model | Before provider selection | No provider-dependent monetization claim. |
| Independent listener catalog browsing/autoplay | Before Phases 3–4 listener UI | Denied. |
| Production provider | Phase 8 | External handoff only. Spotify integrated playback is policy-blocked absent written approval. |
| Editorial collection names/content | Phase 4 | Proposed names are not published. |
| Artist/release/cover artwork source and license | Phase 5 | Monograms/owned abstract art. |
| New shared collections/history visibility and retention | Phase 9 | Local-only; no server rows. |
| Tablet product support | Phase 1/10 | Continue supporting iPad; layouts must adapt. |

## Required verification per implementation phase

Every phase runs `npm run lint`, `npm run typecheck`, `npm test`, and the current pinned Expo Doctor;
content phases also run `npm run content:audit`; server phases run all rollback-only SQL suites.
Native/API changes require a fresh development build and physical iOS/Android checks. Update
`HANDOFF.md` with exact results and stop at the assigned phase.
