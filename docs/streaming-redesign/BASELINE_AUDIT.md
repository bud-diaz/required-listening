# Streaming Redesign Phase 0 — Baseline Audit

Audit date: 2026-11-30

Reference plan: `docs/listening-required-streaming-redesign.md`

Visual reference: `docs/Listening Required App Showcase.png`

## Checkout and environment

| Item | Recorded value |
|---|---|
| Branch | `main` tracking `origin/main` |
| Commit | `7e9d590f7a79c80518051877d12db14d8052a49b` (`Add files via upload`) |
| Starting worktree | Clean |
| Host | Linux x86_64, kernel `7.0.0-43-generic` |
| Node / npm | `v22.22.1` / `9.2.0` |
| Expo | SDK 58 (`expo ~58.0.26`), React Native `0.88.1`, React `19.3.0` |
| Package manager | npm; `package-lock.json` is present and no `bun.lock` exists |
| Native generation | CNG: `ios/` and `android/` are absent and must not be hand-edited |
| Backend | A configured local Supabase environment and healthy `supabase-db` container were available |
| Physical hardware | No iOS or Android device was attached or exercised during this audit |

No branch was created because owner approval was not given. Phase 0 changes are documentation-only.
The audit did not deploy, run a production migration, publish a build, change dependencies, or modify
application behavior.

## Sources inspected

- Repository instructions, `README.md`, `HANDOFF.md`, `package.json`, `app.json`, `eas.json`.
- `docs/APP_PLAN.md`, `docs/CONNECTED_FAMILIES_PLAN.md`, `docs/CONNECTED_FAMILIES_PHASE0.md`,
  `docs/SOUND_TRAFFIC_SYSTEM_DESIGN.md`, `docs/LESSON_PACKS_PLAN.md`, the pilot/link-association
  runbooks, the full streaming redesign plan, and the supplied showcase image.
- All route files under `src/app/`; content schemas/loaders and the approved/unseeded catalogs;
  domain, repository, store, service, component, theme, and signage modules.
- All 11 Supabase migrations and all SQL suites; native/config plugins; local/web persistence;
  notification, camera, linking, SecureStore, pack integrity, auth, and sync code.
- Current official Expo SDK 58 reference, Expo Router introduction, and Expo `llms.txt`. These confirm
  file-based routes, CNG/config-plugin practice, and local `npx expo` CLI usage.

## Actual product baseline

- Ten approved core units and 100 core lessons are seeded. Sixty strict catalog-draft units remain
  intentionally unseeded. Two approved production Lesson Packs provide 50 lessons each.
- Local account-free mode persists settings, Crate, reflections, explored state, briefing
  acknowledgements, final projects, installed packs, and Lesson Plan in Expo SQLite (JSON snapshot
  storage on web).
- Connected Families provides caregiver and listener identities, child-scoped assignments, exact
  destination or listen-together policies, pairing, outbox/snapshot sync, revocation, RLS, RPC-only
  connected writes, multi-caregiver ownership, export, deletion, and operational kill switches.
- Current music behavior is an allowlisted external provider search. There is no embedded audio,
  observable listening history, playback queue, mini-player, provider account, or audio download.
- The existing lesson engine is five steps: Briefing/Read, Listen, Notice, Talk, Crate. Core lessons
  also require a three-part unit briefing before deep links may open a lesson.
- Sound Traffic System already supplies semantic stage colors, 48-point touch targets, signage
  primitives, warm paper panels, road dividers, route badges, and stage-safe screens.

## Verification results

| Command | Result |
|---|---|
| `npm ci` | Pass after network permission; 858 packages installed. npm reported 8 moderate vulnerabilities. No automatic fix was run. |
| `npm run typecheck` | Pass. |
| `npm run lint` | Pass. |
| `npm test` | Pass: 12 files, 283 tests. |
| `npm run content:audit` | Pass: 1 file, 152 tests. |
| `npx expo-doctor` | Failed before diagnostics: the current fetched package could not load `@expo/env`. |
| `npx expo-doctor@1.21.8` | 19/20. Six SDK compatibility mismatches: `expo` expected `~58.1.0` (found `58.0.26`); one-patch gaps for `expo-crypto`, `expo-dev-client`, `expo-file-system`, `expo-notifications`, and `expo-router`. |
| Four documented rollback-only SQL suites | Pass against local `supabase-db`: contract, transactions, pilot hardening, multi-caregiver; every suite ended in `ROLLBACK`. |

`npm run pack:build` was inspected but not run because both scripts intentionally rewrite committed
pack manifests and the remote catalog. Pack schema/hash behavior remains covered by the passing test
suite. No Expo export, EAS build, simulator, camera, notification permission, provider handoff, or
physical-device check was run in this documentation phase.

## Baseline discrepancies and risks

1. `HANDOFF.md` previously recorded Expo Doctor 20/20. The current pinned diagnostic result is 19/20;
   dependency alignment is a separate, owner-reviewed change and is not folded into Phase 0.
2. `npm audit` reports eight moderate issues. Review `npm audit --omit=dev` before a pilot build; do
   not use a forced upgrade without assessing Expo compatibility.
3. The app is configured for portrait but declares iPad support. The redesign must either produce
   a deliberate tablet layout or obtain approval to change device support.
4. The current primary tab shell is Home / Artists / Crate / About, while listener mode has Now /
   Completed / Crate. The proposed Listen / Explore / Crate / Profile shell therefore requires
   compatibility work and must preserve listener restrictions.
5. Existing `SignButton` and the Notice acknowledgement use scale transforms for pressed feedback.
   Phase 1 should remove or condition these when Reduced Motion is enabled.
6. Artwork in the showcase is direction only. The current app deliberately uses monograms and
   abstract record signs because artist, release, and cover-art rights are not established.
7. Connected Families external release gates remain open: privacy/store review, association files,
   fresh native build, physical cross-OS matrix, accessibility, backup/restore, and pilot sign-off.

## Reusable infrastructure

- Content: strict Zod review/lane/preview contracts, stable content references, approved core/pack
  loaders, pack integrity and update guards.
- Learning: `LessonFlow`, unit briefing guards, progress selectors, final projects, Crate,
  reminders, and capability-driven listener rendering.
- Safety: exact host validation, exact-destination validation, repeated caregiver preview copy,
  root protected routes, server RLS/RPC authority, ordered/idempotent sync.
- UI: `src/ui/theme.ts`, primitives, all `src/ui/signage/` components, safe areas, keyboard-aware
  forms, and accessible state labels.
- Delivery: Expo CNG config, EAS profiles, existing native modules, tests, and rollback-only SQL
  suites.

## Phase 0 conclusion

The repository is suitable for incremental evolution. No rewrite is justified. Phase 1 can be a
documentation-backed visual-foundation change that leaves routes, stores, data, permissions, and
server contracts untouched. Integrated playback remains blocked pending the provider, rights,
commercial-model, and child-usage decisions in `PROVIDER_FEASIBILITY.md`.
