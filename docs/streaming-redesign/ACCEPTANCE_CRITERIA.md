# Acceptance Criteria and Test Gates

## Phase 0 exit

- [x] Checkout commit, branch, starting worktree, environment, Expo SDK, native-generation state,
  and available/unavailable hardware recorded.
- [x] README, handoff, plans, mockup, route tree, content/domain/data/stores/UI, migrations, SQL tests,
  native config, scripts, and tests inspected.
- [x] Actual route/data/permissions/authorization maps documented.
- [x] Architecture, design system, playback contract, provider feasibility, migration, safety, phased
  work, and open owner decisions documented.
- [x] Required safe baseline commands run and failures recorded without modifying dependencies.
- [x] No production migration/live write, deployment, build publication, or application behavior change.

## Global invariants for every phase

- Approved curriculum and pack copy/review state are unchanged unless the task is explicitly
  editorial and separately approved.
- Ten approved seeded units remain seeded; 60 catalog drafts remain unseeded.
- Local account-free mode, five-stage lessons, briefing/deep-link guards, lane filtering, repeated
  preview, Crate/reflections/final projects/reminders/export/delete, and pack integrity survive.
- Connected assignments, exact destinations, listener isolation, outbox ordering, revocation,
  multi-caregiver authority, RLS, and RPC-only writes survive.
- No unauthorized audio/artwork, fabricated playback/progress/history, silent queue skipping, or
  unsupported provider capability claim.
- Existing routes/deep links remain valid or have guard-preserving compatibility redirects.

## Automated baseline gate

Run and report exact results:

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run content:audit
npx expo-doctor@1.21.8
```

Content/pack phases add non-mutating schema/hash fixtures or deliberately run build scripts with a
reviewed diff. Server phases run all four rollback-only SQL suites. Dependency changes must use
`npx expo install`, match SDK 58 docs, and receive a separate compatibility review.

Current known baseline exception: Expo Doctor 19/20 because six Expo packages are behind its current
SDK 58 recommendations. Do not hide the exception; either preserve it unchanged or fix it in a
dedicated dependency-alignment change with full native verification.

## Phase-specific gates

### Phase 1 — design foundation

- Shared tokens/components render default/loading/error/empty/offline/restricted/large-text states.
- Development gallery is unreachable/excluded in production.
- Contrast meets AA; 48-point targets; semantics and Reduce Motion are correct.
- 320-point and large-phone screenshots plus native large-text review show no clipped essential copy.
- No route, schema, repository, permission, or behavior change.

### Phase 2 — catalog adapter

- Only approved seeded core and installed approved packs appear.
- IDs remain stable across reorder/update and distinguish recording versions.
- Duplicate-title/artist, clean/explicit/live/remaster/instrumental, missing metadata, and pack removal
  fixtures pass.
- Browse eligibility matches existing lane/review/assignment rules.

### Phase 3 — navigation/player shell

- Listen/Explore/Crate/Profile preserve all old canonical paths and tab histories.
- One playback store owns one session; mock is development-only; external handoff shows no fake state.
- Mini-player never covers content/tab actions and is accessible at large text.
- Listener mode still cannot browse catalog, packs, settings, queue, or another child.
- Direct links and role/profile/revocation transitions clear unauthorized player/queue state.

### Phases 4–5 — discovery/profiles

- Continue Learning/active assignment and Curriculum precede music discovery.
- Search is backed by real eligible local data; external search is separately labeled.
- Cultural Context and Required Listening are high on artist profiles.
- No guessed release association, biography, artwork, or collection membership.
- Empty/offline/restricted/unavailable states have a safe next action.

### Phase 6 — library migration

- Upgrade from current native DB and web snapshot is transactional, idempotent, and preserves all
  educational records.
- Manual Crate entries are not guessed into catalog IDs; pack removal retains historical provenance.
- Collection reorder/delete/duplicate/unavailable cases pass; export/delete include every new type.
- Listening history exists only for provider-observed events under the approved retention policy.

### Phase 7 — Listen & Learn

- Read, Listen, Notice, Talk, and Crate all render and persist exactly as authorized.
- One shared session is reused; unavailable/external audio does not block learning.
- Preview-required blocks automatic advance; explored/completion remain honest and correctly scoped.
- Core, pack, local, caregiver preview, active listener, and completed listener flows regress cleanly.

### Phase 8 — provider

- Written feasibility/terms/privacy/store approval and owner selection are recorded.
- Exact recording, auth, subscription/app absent, market unavailable, expiry, account switch,
  interruption, background/foreground, reconnect, and deletion pass on physical iOS and Android.
- Credentials are absent from SQLite/logs/bundles where confidential; attribution and artwork rules
  match provider requirements.
- External fallback remains. If no provider is approved, the phase exits explicitly blocked rather
  than shipping unsupported playback.

### Phase 9 — family streaming controls

- Listener browsing policy is explicit and default-deny paths remain denied.
- New server tables have reviewed grants/RLS/indexes/RPCs, idempotency, retention, export/delete, and
  cross-family/sibling/revocation/replay/stale-write tests.
- Queue revalidates on sync, role/profile/lane/provider/pack/destination change and stops controlled
  unauthorized audio.
- Physical cross-device/cross-OS scenarios pass.

### Phase 10 — release

- Fresh and upgrade builds pass iOS/Android device matrix, VoiceOver/TalkBack, Dynamic Type, Reduce
  Motion, 320-point layout, keyboard, offline restart, deep links, auth expiry, background playback,
  deletion/export, and migration recovery.
- App Store/Google Play disclosures and privacy/support documents match actual data/SDK behavior.
- Existing Connected Families association, privacy/pilot, deletion, backup/restore, and second-
  caregiver gates are signed off.

## Manual end-to-end scenarios

1. New local family: onboarding → Field Manual → unit briefing → five-stage lesson → external or
   authorized playback → reflection → Crate → explored → relaunch.
2. Younger lane: restricted content absent from browse/search/deep link/queue/play; unverified result
   requires fresh preview.
3. Pack: install → plan → learn offline → remove → historical progress retained → reinstall.
4. Connected: caregiver approves exact/listen-together assignment → listener sees only active item →
   progress/reflection/Crate → completion/auto-release → revoke/offline/reconnect.
5. Playback: start → navigate/learn → interruption → profile/provider switch → unavailable next item;
   state remains truthful and unauthorized audio stops where controllable.

## Definition of done

The six target experiences match the visual identity while preserving education-first hierarchy;
music stays independently accessible only where authorized; all current local/connected learning and
privacy behavior survives; playback/history claims are observable; provider rights and capabilities
are approved and physically verified; automated and manual gates are reported honestly; and no open
release blocker is represented as complete.
