# Streaming Redesign Architecture

## Decision

Evolve the current Expo application in place. Existing educational content, assignment authority,
repositories, and lesson flows remain the systems of record. Music catalog and playback capabilities
are additive adapters; they do not replace curriculum models or Connected Families.

## Current layers

| Layer | Current modules | Responsibility to preserve |
|---|---|---|
| Routes | `src/app/` | File-based navigation and client guards only. |
| UI | `src/ui/`, `src/components/` | Sound Traffic System and shared five-stage learning. |
| Editorial content | `src/content/` | Approved curriculum/packs, review state, lane and preview metadata. |
| Domain | `src/domain/` | Pure content refs, progress, assignments, eligibility, Crate, reminders, packs. |
| Local state | `src/stores/family-store.ts` | Persist-first local family writes. |
| Connected state | `src/stores/connected-family-store.ts` | Role/session state, sync, RPC orchestration, child-scoped cache/outbox. |
| Persistence | `src/data/` | Expo SQLite native, snapshot web, SecureStore auth, connected cache/outbox. |
| External services | `src/services/`, `src/lib/links.ts` | Supabase, reminders, pack downloads, allowed provider handoff. |
| Server | `supabase/migrations/` | RLS, membership, RPC-only connected mutations, idempotency and auditing. |

## Target additions

```text
src/music/
  catalog/       normalized read-only adapter over approved core + installed packs
  eligibility/   role/lane/review/version/destination checks shared by browse, save, queue, play
  providers/     mock, external-handoff, and later approved native provider adapters
  playback/      state machine, command serialization, queue, interruption/session lifecycle
  collections/   local library models; connected sharing only after server authorization exists
  history/       observable events only; never provider-handoff attempts
src/stores/
  playback-store.ts       the single owner of active session and queue
  music-library-store.ts  added only with a versioned persistence repository
src/ui/music/
  reusable cards, rows, empty/error/offline/restricted states, mini-player and controls
```

No module above is created in Phase 0. Names are reserved to prevent playback logic from leaking into
route components or the existing family stores.

## Catalog boundary

The normalized music catalog is a derived view, not a second editorial database.

- Core `Unit` and installed `LessonPack` remain authoritative for guide copy, review, safety, lane,
  and educational relationships.
- Stable normalized IDs must distinguish Artist, Release, Track, and TrackVersion. A title/artist
  string is not a recording identity.
- `ProviderReference` points to a reviewed provider item and records provider, market/provenance,
  resolved-at/version evidence, and capabilities. It never weakens `requiresCaregiverPreview`.
- Unseeded catalog drafts are excluded. Pack content exists only while approved/installed, although
  saved historical references may remain as unavailable placeholders after removal.
- Phase 2 is read-only and testable before any playback or new user data exists.

## Playback ownership

`playback-store.ts` is the only mutable playback-session owner. Screens issue typed commands and
subscribe to state; they do not instantiate providers, own timers, or infer progress. The owner:

1. snapshots active identity, role, child, lane, assignment, catalog version, provider, and exact
   TrackVersion at resolution time;
2. serializes commands and cancels stale async resolutions;
3. revalidates eligibility before play, every automatic advance, identity/role change, sync, pack
   change, and foreground resume;
4. exposes only provider-observed position/duration/transport state;
5. clears or stops controlled playback on revocation or lost eligibility; external handoff is
   reported as uncontrollable after launch;
6. keeps navigation independent from the session so learning screens may reuse the same session.

The external-handoff adapter is the initial production adapter. The deterministic mock is available
only in development/tests and must be visually labeled. Native provider adapters require separate
owner approval after feasibility review.

## Local data flow

```text
approved content / installed packs -> catalog adapter -> eligibility -> route/UI
local UI action -> family or future library store -> repository transaction -> in-memory state
play command -> playback store -> provider adapter -> observed state -> mini/full player
```

The existing persist-first convention remains: durable writes complete before state is shown as
saved. Local mode remains fully useful with no account and no network.

## Connected data flow

```text
caregiver approval -> server RPC -> authoritative assignment/revision
listener mutation -> ordered SQLite outbox -> idempotent RPC -> pull authoritative child snapshot
catalog/play request -> local eligibility + server-pinned assignment/destination -> provider
```

New shared collections or listening history are not added to the existing generic outbox by analogy.
They require explicit tables, RLS, grants, RPCs, idempotency receipts, deletion/export coverage, and
cross-family/sibling/revocation tests in Phase 9.

## Navigation architecture

- Preserve canonical current routes and add the proposed tab/profile/player routes incrementally.
- Keep route components thin; shared screens/components live outside `src/app/`.
- Existing local and listener tab shells remain distinct until a reviewed capability policy defines
  which concepts, if any, are shared.
- Mini-player placement belongs in a shared layout above the local tab bar; listener placement is
  conditional on assignment-authorized playback and cannot reveal inaccessible metadata.

## Native and configuration implications

Expo SDK 58 with CNG remains the platform. A native playback provider may require an Expo Module or
config plugin, redirect schemes, iOS usage descriptions/entitlements, Android manifest queries or
services, background audio modes, and provider credentials. Those changes belong in a dedicated
native-provider phase, use `npx expo install` for Expo packages, and require a fresh development build.
No `ios/` or `android/` source is committed by hand.

## Failure and offline principles

- Learning content, saved educational progress, and the Crate remain usable offline.
- Provider authorization/subscription/unavailable states are first-class and never collapse into a
  spinner or a fabricated successful play.
- External handoff can be launched but cannot report playback, completion, duration, or history.
- Queue entries retain the reason they are blocked. Automatic advance never skips the first blocked
  item silently.
- A failed migration preserves the prior data and exposes recovery/export; it does not reset state.

## Architecture decision log

| Decision | Status |
|---|---|
| Keep Expo/Router/SQLite/Supabase/Zod/Zustand and existing stores | Locked. |
| Curriculum remains source of truth; normalized catalog is derived | Locked. |
| One playback state owner and capability-driven provider interface | Locked for implementation. |
| External handoff remains production fallback | Locked. |
| Deterministic mock is development/test only | Locked. |
| Production integrated provider | Open; Spotify is currently policy-blocked for this child/family product without written approval. |
| Independent audio hosting/downloads | Deferred; no rights. |
| Listener independent browsing/autoplay | Open and default-denied. |
| New shared library/history server schema | Deferred to Phase 9 and explicit review. |
