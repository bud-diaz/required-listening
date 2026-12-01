# Listening Required: Streaming Platform Redesign

**Implementation plan for Codex** | 2026-11-30

## 1. Product direction (locked)

**Education first, music always available.** Listening Required remains a parent-led, intergenerational hip-hop, R&B and soul education platform. Integrated music discovery and playback remove friction from the learning experience and remain available outside lessons, subject to caregiver permissions and provider capabilities. The mission remains **Pass Down the Bangers.**

The redesign is an evolution of the existing application, not a replacement curriculum or a conventional streaming service with educational trivia attached. The supplied six-screen mockup establishes the visual direction; the hierarchy below intentionally adjusts its music-first emphasis to reflect the owner's decision.

- Education is the primary product purpose. Surface unfinished lessons, assigned listening, cultural context and guided discovery prominently.
- Music is continuously accessible: eligible tracks can be played independently of lessons, and playback can persist while browsing or learning.
- Preserve human-curated discovery, artist history and intergenerational discussion over engagement-driven recommendations.
- Maintain an adult-friendly, bold identity suitable for families without making the whole product look like a children's app.
- No ads, public social feeds, unrestricted child autoplay or unnecessary gamification.

| Existing feature | Redesigned experience |
|---|---|
| Curriculum and Lesson Plan | Primary guided learning experience, prominently accessible from Listen and Explore |
| Artist directory and unit hubs | Artist profiles integrating essential tracks, cultural context and learning routes |
| External music search | Integrated authorized playback where possible; existing handoff fallback |
| My Crate | Expanded personal library, retaining the educational Crate |
| Family Replay | Educational replay plus actual listening history where observable |
| Lesson Packs | Installable educational collections; not audio downloads |
| Connected Families | Preserved family learning and listening ecosystem |

## 2. Verified baseline and constraints

The repository README and HANDOFF were inspected at planning time:
- https://github.com/bud-diaz/required-listening/blob/main/README.md
- https://github.com/bud-diaz/required-listening/blob/main/HANDOFF.md

They document Expo SDK 58, Expo Router, TypeScript, Zod content contracts, SQLite on native and browser storage for web preview. Existing approved curriculum, installed packs, family state and Supabase Connected Families are already substantial assets. The app currently does not host audio; it opens allowed provider searches or approved destinations. Confirm the current checkout before implementation; no source-level audit or test execution was performed for this plan.

Retain the framework, routing, storage, existing stores, content validation, Supabase backend, EAS distribution and Sound Traffic System. Reuse existing signage components. Do not rewrite the app from scratch or silently upgrade dependencies.

### Non-negotiable preservation requirements

- Caregiver/listener identities, local account-free mode, pairing, assignment/release rules, synchronization, ordered outbox, revocation and multi-caregiver permissions.
- Listening lanes, approved content, repeated unverified-track preview warnings and exact destination/host allowlists.
- Field Manual, artist briefing and lesson eligibility gates; preserve Read → Listen → Notice → Talk → Crate, progress, reflections and final projects.
- Lesson Pack installation, integrity validation, removal/reinstallation, offline behavior and publication/review rules. Do not expose unseeded drafts.
- Existing Crate entries, data export/deletion, local reminders, deep links, lesson plan and family replay.
- Backend RPC authority, RLS, sibling isolation and existing privacy/release gates. No production infrastructure changes without approval.

## 3. Sound Traffic System 2.0

Use the six-screen mockup as a visual reference, not a pixel-perfect substitute for accessibility or existing behavior. Road signage meets record-store editorial design: heavy condensed headlines, geometric signs, warm paper surfaces, dark playback surfaces, bold black borders and carefully restrained accents. Artwork supplies variety. Avoid excessive gradients, glass, shadows, pill-shaped containers and decorative motion.

### Proposed tokens (validate against existing design system)

| Token | Hex | Role |
|---|---|---|
| Signal Yellow | #FFD21F | Brand, primary actions, active controls, Read/briefing |
| Asphalt | #141414 | Navigation and player |
| Warm Paper | #F5F1E7 | Content surfaces |
| Carbon | #222222 | Elevated dark surfaces |
| Road Green | #146B43 | Talk, selected editorial signs |
| Information Blue | #0965A8 | Listen, context |
| Warning Orange | #E98A26 | Notice |
| Stop Red | #B92D32 | Crate lesson stage, destructive actions |
| Concrete | #D8D4C9 | Dividers and inactive surfaces |

Use existing licensed font assets where practical. Highway-sign-inspired typography: heavy condensed hero headlines; 28–32 pt screen titles; 18–22 pt section headings; 15–17 pt semibold track titles; 13–15 pt metadata; highly legible regular body copy. Treat sizes as base values compatible with system text scaling.

Base geometry: 16 pt screen padding, 24 pt section spacing, 12 pt card gaps, 8–12 pt radii, 2 pt sign borders, minimum 44 × 44 pt touch targets, square artwork, approximately 2.4:1 collection banners, 64 pt mini-player plus safe area, 64 pt main playback button. Honor contrast, VoiceOver/TalkBack, Dynamic Type, reduced motion, safe areas and keyboard clearance. Do not rely on color alone for stage or safety information.

## 4. Navigation and architecture

Four persistent tabs:

| Tab | Purpose |
|---|---|
| Listen | Education-led home, resume learning, assigned lessons, music continuity and curated collections |
| Explore | Curriculum, artist history, genres, eras, albums and catalog search |
| Crate | Personal library, original guide entries, private family collections |
| Profile | Family, settings, providers, lesson progress and management |

Persistent mini-player above the tab bar when an observable playback session exists; external handoffs use an honest, distinct status rather than invented transport state. Keep tab histories and playback independent of navigation. Preserve protected routes and deep links. Listener mode must retain its existing assignment and authorization boundaries.

Proposed logical routes (reconcile with existing Expo Router paths before implementation):

```text
src/app/
  (tabs)/index.tsx, explore.tsx, crate.tsx, profile.tsx
  artist/[artistId].tsx
  album/[albumId].tsx
  collection/[collectionId].tsx
  track/[trackId].tsx
  player/index.tsx
  player/queue.tsx
  learn/[lessonId].tsx
  search.tsx
  history.tsx
  liked.tsx
  [existing protected routes and compatibility redirects]
```

Avoid duplicating existing lesson engines or bypassing guards through aliases.

## 5. Screen requirements

### 01 — Listen (home)

Follow the mockup's yellow-and-black branding, warm surfaces and editorial sign cards. Header: wordmark, notifications where supported, settings. Keep the Pass Down the Bangers hero. **Continue Learning / assigned lesson** is the first actionable content section, followed by Continue Listening, editorial collections, family picks and recently played. Preserve next-unfinished-route logic, briefing gates, Family Replay and lesson plan access. In listener mode, surface the active assignment and eligible music only. Provide empty states for new families and offline states. Music remains accessible through the mini-player and track actions without abandoning education.

Suggested curated collections: Roots & Branches, Parent + Kid Picks, The Golden Era, Sunday Morning Soul, The Art of Storytelling, Chicago Essentials, Producers Behind the Records, Before Your Time, Required Listening: The Essentials. Treat these as proposed editorial names; publish only approved content with valid eligibility metadata. Store as structured content, not hard-coded screen data.

### 02 — Explore

Prominently expose Curriculum / guided listening, then search and era/genre discovery. Retain diamond-shaped era signs: 1970s The Roots, 1980s The Build, 1990s The Golden Era, 2000s The Expansion, 2010s The New Wave, 2020s What's Next. Additional facets: artists, albums, regions, themes and producers when supported by real data. Search the local eligible curated catalog first; label external provider search separately. All results, deep links and collection entries must respect review, lane and assignment restrictions. No fabricated metadata.

### 03 — Now Playing

Dark Asphalt canvas, large square artwork, yellow accents, track and artist metadata. Controls: play/pause, previous/next, seek, shuffle, repeat, heart, queue, more and a prominent Listen & Learn action. Show controls only where supported by provider capabilities; disabled controls explain why. State: idle, resolving, preview required, authorization required, buffering, playing, paused, completed, unavailable, error and external handoff. Do not invent elapsed time, duration or playing status. Keep learning context visible, including associated lesson and progress where authorized. Queue changes must not bypass safety checks.

### 04 — Artist profile

Artist hero and authorized artwork, genre, Play and Add to Crate actions. Surface Cultural Context and Required Listening / lesson progress near the top, with Essential Tracks, available releases, related artists and Final Project where eligible. Preserve briefing gates for educational routes, without imposing them on independently eligible music. Do not publish unauthorized artwork, unreviewed biographies or guessed album/track associations.

### 05 — The Crate

Preserve original educational Crate and its reflections as a clearly accessible section. Extend with liked songs, recently played, saved albums/artists, personal collections and private family collections. Downloads appear only if authorized audio offline capability exists. Keep installed educational packs distinct from audio downloads. Collection actions: create, rename, delete, reorder, add/remove tracks, choose predefined artwork, and share via existing permitted mechanisms. Preserve source lesson references, ownership, duplicate rules and history. Collection artwork may use predefined abstract designs. Shared synchronization requires explicit permission design and server-side enforcement.

### 06 — Listen & Learn

Accessible from Now Playing, artist pages, eligible tracks and curriculum collections; also directly from the education-led home. Reuse the existing engine and all five stages, despite the mockup depicting only four. Read (yellow), Listen (blue), Notice (orange), Talk (green), Crate (red). Preserve stage progress, reflections, preview warnings, assignment completion, next lesson and final project behavior. Reuse the same playback service; no competing sessions. Education must remain fully useful when audio is unavailable or handed off externally.

## 6. Normalized music catalog

Introduce an additive adapter over approved curriculum and installed Lesson Packs. Existing educational content remains the source of truth; do not fork or duplicate guide text.

| Entity | Responsibility |
|---|---|
| Artist | Stable identity and approved cultural metadata |
| Release | Album, EP or single, where verified |
| Track | Canonical song identity |
| TrackVersion | Specific recording/edit, explicitness and verification provenance |
| ProviderReference | Provider-specific ID or approved destination |
| Collection | Ordered editorial/user track references |
| PlaybackSession | Active provider and observable state |
| ListeningHistoryEntry | Verified listening events, distinct from handoff attempts |
| EducationalReference | Stable linkage to existing lessons/routes |

Use stable IDs across packs and content updates; define deduplication and version matching rules in the audit. Never assume clean edits, remasters, live tracks and explicit recordings are interchangeable. Store saved references independently of installed-pack lifetimes, preserving historical progress and gracefully representing unavailable entries after removal. Only expose approved seeded or installed content. Unknown metadata stays unknown. Do not infer a track is safe from its title.

Suggested modules (names subject to source audit):

```text
src/music/{catalog,providers,playback,collections,eligibility,history}/
src/stores/playback-store.ts
src/stores/music-library-store.ts
src/ui/music/{TrackRow,AlbumCard,ArtistCard,CollectionCard,MiniPlayer,PlaybackControls,EraSign}.tsx
```

Reuse src/ui/signage, existing persistence and content loaders. Validate new catalog records using Zod and add schema/version tests.

## 7. Playback architecture and rights

Recommended initial business model: bring your own authorized music subscription, not independent audio hosting. This is a proposed direction, not a claim that providers currently permit the intended use. Conduct feasibility reviews before choosing a production provider; include SDK/platform availability, subscription and account requirements, child/family usage, commercial terms, attribution, background playback, artwork, storage and store requirements. Obtain any necessary rights before hosting or distributing audio.

| Provider | Role |
|---|---|
| Mock | Deterministic development/testing only; never production audio claims |
| External handoff | Existing allowed search/exact URL functionality |
| Apple Music | Candidate for supported integrated playback |
| Spotify | Candidate for supported remote control/playback |
| Local audio | Future user-supplied or authorized recordings, subject to eligibility |
| Listening Required | Future independently licensed catalog; deferred |

Conceptual TypeScript contract (refine during Phase 0):

```ts
interface PlaybackCapabilities {
  embeddedPlayback: boolean;
  externalPlayback: boolean;
  seek: boolean;
  queue: boolean;
  shuffle: boolean;
  repeat: boolean;
  backgroundPlayback: boolean;
  offlinePlayback: boolean;
  observableProgress: boolean;
}
interface PlaybackProvider {
  readonly id: string;
  getCapabilities(): Promise<PlaybackCapabilities>;
  authorize(): Promise<void>;
  resolveTrack(track: CatalogTrack): Promise<ResolvedTrack | null>;
  play(track: ResolvedTrack): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  seek(positionMs: number): Promise<void>;
  stop(): Promise<void>;
  subscribe(listener: PlaybackStateListener): () => void;
}
```

Represent unsupported operations explicitly (e.g., capability guard and typed unsupported result). Serialize playback mutations, cancel stale resolution requests and isolate sessions by identity. Define queue ownership, interruption handling, provider switching and cleanup. Store only necessary metadata; never store credentials in ordinary SQLite or logs. Use approved secure credential storage where needed.

State flow: idle → resolving → eligibility check → caregiver preview/authorization if required → buffering → playing ↔ paused → completed/error. External handoff is a distinct terminal or pending state, not embedded playback. Verify the exact resolved version before starting audio and re-check eligibility when advancing. Background controls, lock-screen metadata, seeking and offline playback are capability-dependent. Do not download, cache, scrape or retransmit copyrighted audio without authorization.

## 8. Family learning, safety and privacy

Caregivers retain provider configuration, lane controls, preview, assignments, release decisions and family management. Listeners may access only content permitted by existing server-authoritative assignment/destination rules and any explicitly approved future catalog-browsing policy. Do not broaden listener access by default just because a new music UI exists.

- Enforce review, lane, exact recording/destination and role eligibility at browse, deep-link, save, queue insertion and actual playback time.
- Preserve repeated preview warnings for unverified tracks; do not treat a prior search confirmation as permanent verification. Block automatic advance when intervention is required.
- Revalidate queues on role/profile switch, revocation, pack removal, eligibility changes and sync. Clear or stop unauthorized playback immediately where controllable; explain limits of external handoff.
- Preserve local and connected deletion/export, family isolation, RPC-only writes, RLS, outbox ordering and authoritative sync. New shared collections/history require dedicated access control and migration tests.
- No public profiles, ads, unnecessary child analytics or unrestricted listener autoplay. Review provider age restrictions, privacy obligations and app-store requirements before shipping integrations.

## 9. Phased implementation roadmap

Each phase is independently reviewable and rollbackable. Keep unrelated changes out of scope. Update HANDOFF.md in every implementation commit: Current state, top Log entry and Next step. Do not deploy without approval.

| Phase | Scope | Exit gate |
|---|---|---|
| 0 | Repository audit and architecture | Actual baseline recorded, route/data/permissions mapping and open decisions documented; no behavioral changes |
| 1 | Sound Traffic System 2.0 | Shared tokens and components, dev-only gallery, accessibility checks |
| 2 | Catalog adapter | Approved curriculum/packs mapped with stable IDs and version/eligibility tests |
| 3 | Navigation and player shell | Tabs, mini-player, queue and player work with deterministic mock and existing external handoff |
| 4 | Listen, Explore, Search | Education-first ordering, curriculum and eligible music discovery backed by real data |
| 5 | Artist, track, release profiles | Context, lessons and catalog linked; verified metadata only |
| 6 | Crate expansion | Non-destructive migration, collections and history functional |
| 7 | Listen & Learn | Existing learning flow integrated with player; local/connected regressions pass |
| 8 | Authorized provider | At least one production provider feasibility-approved and physically verified, or explicitly blocked |
| 9 | Family streaming controls | End-to-end access, queue, revocation and isolation tests pass |
| 10 | Release hardening | Physical device, accessibility, privacy, migration and store acceptance gates signed off |

### Phase 0: audit and baseline

Inspect README.md, HANDOFF.md, docs/APP_PLAN.md, docs/CONNECTED_FAMILIES_PLAN.md, package.json, app.json, src/app, src/content, src/domain, src/data, src/stores, src/ui/signage, supabase/migrations and supabase/tests. Find other relevant docs, native build configuration and existing tests. Check git status; preserve uncommitted work. Use a dedicated branch only with owner approval. Record checkout commit, environment and baseline results. Run applicable existing commands:

```bash
npm ci
npm run typecheck
npm test
npx expo-doctor
```

Inspect repository scripts and use the actual documented local SQL/pack/build verification commands when safe. No production migrations or live writes. Document existing failures and unavailable hardware/environment; never delete failing tests to manufacture a pass.

Create `docs/streaming-redesign/` containing:
- BASELINE_AUDIT.md
- ROUTE_MAP.md
- ARCHITECTURE.md
- DESIGN_SYSTEM.md
- IMPLEMENTATION_PLAN.md
- PLAYBACK_CONTRACT.md
- PROVIDER_FEASIBILITY.md
- DATA_MIGRATION.md
- SAFETY_MODEL.md
- ACCEPTANCE_CRITERIA.md

### Phases 1–3: foundation

Inventory existing signage components and tokens before extending. Build reusable music UI with loading, error, empty, offline, restricted and large-text states; add a development-only gallery. Introduce additive catalog schemas/adapters with fixtures for duplicate tracks and recording versions. Implement navigation compatibility and a single playback state owner; use deterministic mock sessions and external handoff. Establish screenshot baselines on small and large mobile screens. Verify field manual and protected deep links.

### Phases 4–7: product experience

Populate home/discovery using approved real content, ensure lessons lead the home hierarchy and curriculum is easily reached. Implement profiles and collection detail. Migrate local data with versioned, transactional, idempotent migrations, rollback/recovery and test fixtures for older snapshots. Preserve connected data and avoid changing server contracts unless explicitly required and reviewed. Integrate existing lesson engine with shared playback, including external fallback and offline learning. Verify pack removal/reinstall, reflections, final projects and reminders.

### Phases 8–9: real playback and family controls

Complete current provider documentation/terms review and obtain owner approval before implementation. Test provider authentication, subscription absence, unavailable versions, expiration, background/foreground transitions, interruptions and reconnect. Verify real-device behavior, not just web mocks. Implement server-authoritative shared features and adversarial tests for listener bypass, sibling isolation, revoked devices, replayed mutations, stale queues and unverified recordings. Keep external fallback. Do not ship unsupported controls.

### Phase 10: release hardening

**In progress since 2026-12-01.** See
`docs/streaming-redesign/PHASE_10_RELEASE_AUDIT.md` for the Phase 6–9 audit, the initial server/local
hardening changes, automated evidence, and the still-open physical, accessibility, operational,
legal, and pilot gates. This is not a release sign-off.

Run all existing and new tests, native EAS development builds and iOS/Android physical-device matrix. Verify VoiceOver/TalkBack, Dynamic Type, reduced motion, keyboard clearance, offline restart, deep links, auth expiry, account switching, background playback, deletion/export and migration. Revisit existing Connected Families external pilot/privacy/backup and association-file gates documented in HANDOFF. Review provider rights, store disclosure and privacy. Do not claim streaming readiness without real authorized audio playback and applicable release acceptance.

## 10. Definition of done

- Six primary screens match the reference's visual identity, with explicitly education-first content ordering.
- Four tabs, mini-player and capability-driven Now Playing work without obstructing learning.
- Approved core/pack catalog available with stable IDs and correct version/eligibility mapping.
- Existing learning, assignment, progress, Crate and family behavior survives migration, including account-free offline use.
- Existing and new tests pass; baseline failures are transparently accounted for.
- No unauthorized audio, fabricated progress or provider capability claims.
- Playback, queue, deep links and search do not bypass safety/role restrictions.
- Accessibility and physical-device acceptance documented; no unsupported platform claims.
- HANDOFF and architecture documentation current; remaining blockers and deferred items explicitly recorded.

## 11. Decisions and non-goals

Locked: education-first/music-always-available positioning; Listening Required app name, Required Listening educational identity, existing architecture, six-screen reference and five-stage lesson flow.

Recommended (owner-approved in principle through this plan; technical feasibility still required): editorial-first discovery, curated initial catalog, BYO subscription, private family sharing, dedicated development branch, additive library, independent eligible listening outside lessons. Deferred: independent audio hosting, offline audio downloads, public social features, unrestricted autoplay, provider choice and broader listener browsing policy. Exact tokens, paths, interfaces and artwork are proposed implementation details; verify them against actual code and licenses. No repository changes have been made by this planning document.

## 12. Codex kickoff prompt

Copy the following prompt into Codex with this document and the supplied six-screen mockup. The written requirements take precedence over conflicting mockup hierarchy.

```text
Act as the senior software architect, product engineer and UI implementation lead for Listening Required.

Read listening-required-streaming-redesign.md in full and inspect the attached six-screen mockup. Our locked product principle is EDUCATION FIRST, MUSIC ALWAYS AVAILABLE. This is an education platform with integrated music streaming and discovery, not a music-first platform with optional education. Keep curriculum, assignments, progress and cultural context prominent, especially on Listen, Explore and artist profiles. Eligible music remains independently accessible and playback should persist across learning and navigation where supported.

Evolve the existing application in place. Retain Expo/React Native/TypeScript/Expo Router/SQLite/Supabase/Zod, the Sound Traffic System, existing curriculum and five-stage lesson engine, local and Connected Families behavior, approved content, pack integrity, caregiver preview requirements, assignment/destination restrictions, progress, reflections, Crate, export/deletion, reminders and deep links. Preserve backend authorization and data. Do not rewrite the app or add dependencies without review.

Use the mockup's yellow/black signage identity, warm content surfaces, dark player, geometric era signs and editorial artwork. Target Listen, Explore, Now Playing, Artist, Crate and Listen & Learn. Four tabs: Listen, Explore, Crate, Profile. Where the mockup favors music-first hierarchy or omits Read, follow the written plan instead.

Introduce an additive normalized catalog derived from approved curriculum and installed packs, plus a provider-agnostic capability-driven playback layer. Preserve external handoff; mock playback is development-only. Never claim actual playback progress without observation. Do not select or integrate a production provider until feasibility, authorization, licensing/terms, platform and family restrictions are reviewed. No unauthorized audio hosting, downloading, caching or scraping.

CURRENT ASSIGNMENT: PHASE 0 ONLY.
Inspect the complete repository, including its instructions, actual routes, content schemas, stores, persistence, UI components, migrations, SQL tests, app config and handoff documents. Record the git baseline and run existing checks safely. Identify reusable code, required extensions, route conflicts, migration risks, provider constraints and permission implications. Create the ten docs under docs/streaming-redesign/ listed in the plan, grounded in actual files rather than assumptions. Detail file-level changes and acceptance tests for subsequent phases. Do not alter application behavior, production infrastructure, published builds or existing data. Update HANDOFF.md following repository conventions.

Report repository findings, actual baseline check results, reusable infrastructure, required additions, blockers, proposed Phase 1 file-level changes and outstanding owner decisions. Stop after Phase 0; do not automatically proceed. In later phases, implement incrementally, run regression tests and report actual results, affected files and manual acceptance gates before requesting approval to continue.
```
