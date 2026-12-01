# Streaming redesign Phase 10 release audit

Status: **in progress** (started 2026-12-01). This is an evidence log, not a release sign-off.

Reference visual: `docs/Listening Required App Showcase.png`.

## Phase 6–9 implementation audit

| Phase | Result | Findings and disposition |
|---|---|---|
| 6 — local music library | Substantially matches the plan | Persistence, export/delete, unavailable-item snapshots, collection ordering, and local-family isolation are present. Phase 10 tightened source/catalog/version identity checks, duplicate-id quarantine, rejection of SQLite schemas created by a newer app, and atomic serialized/indexed `updatedAt` changes for collection membership/reordering and saved-item removal. Native SQLite upgrade/recovery still needs physical-device verification. Corrupt pre-library legacy rows fail closed and surface the error; a self-service export/support recovery flow is a remaining release/product gate, not silent data loss or a reset fallback. |
| 7 — Listen & Learn | Matches the approved development scope | Lesson playback derives an exact normalized track/version and uses the one playback store only in development. Production remains an external provider handoff. No second session or fabricated destination was found. |
| 8 — provider decision | Matches the recorded owner decision | External hyperlink handoff, Free model, and caregiver-led/assignment-only posture are consistently documented and implemented. There is no embedded provider SDK or new native permission surface. Real-device handoff, absence/offline behavior, and store disclosures remain release gates. |
| 9 — family controls | Required hardening | RLS and caregiver-only RPC writes were present, but the table's global collection-id primary key meant sharing one local collection with a second sibling silently moved it away from the first. Payload JSON was only count-checked, active shares remained listener-visible when the feature flag was off, stale caregiver updates were last-write-wins, and a shared copy could not be refreshed from the UI without unsharing it. Migration `0013_shared_music_library_hardening.sql` addresses these items. Listening history remains correctly absent because no authoritative play event exists. |

The Phase 9 prose saying “collections and liked songs” is broader than the shipped server model:
only explicitly shared collections sync, although liked tracks may be members of those collections.
That wording must not be interpreted as an automatic liked-songs feed.

## Phase 10 work completed so far

- Corrected a visual acceptance failure exposed by the first current-build iPhone screenshot: the
  Phase 4–6 features were present, but their Home/Explore/Crate presentation still used the legacy
  Sound Traffic shell. Home, Explore, Artist, Now Playing, Crate, Profile, the shared artwork/track/
  playback components, and the tab bar now implement the showcase's cream/dark/yellow composition
  while keeping unverified metadata and unavailable capabilities hidden.
- Added child-scoped `(child_id, id)` collection identity so one local collection can remain shared
  with multiple siblings independently.
- Added exact-retry idempotency, optimistic `expected_revision` checks, child-scoped unshare, strict
  flat-item JSON validation, a 256 KiB payload ceiling, and listener-side feature-flag enforcement.
- Added separate **Update shared copy** and **Stop sharing** actions.
- Extended SQL coverage for simultaneous sibling shares, replay, stale writes, malformed snapshots,
  revoked devices, per-child unshare, and kill-switch hiding of existing listener data.
- Tightened local saved-item identity and migration boundaries, with two new unit tests.
- Made collection membership timestamps canonical and atomic across Snapshot and SQLite repositories,
  including cascading saved-item removal; added persistence and missing-parent coverage.

## Automated evidence

| Check | Result |
|---|---|
| `npm run lint` | Pass |
| `npm run typecheck` | Pass |
| `npm test -- --run` | Pass — 19 files, 355 tests |
| `npm run content:audit` | Pass — 152 tests |
| Expo web export | Pass |
| Expo iOS export | Pass — 1,861 modules |
| Expo Android export | Pass — 1,858 modules |
| `expo config --type public` | Pass |
| `expo install --check` | Pass using the local compatibility map |
| Expo Doctor 1.21.8 | 19/20; six SDK 58 patch-level recommendations remain (Expo, Crypto, Dev Client, File System, Notifications, Router) |
| Shared-library SQL suite | Pass against local Supabase after migration 0013 |
| Existing connected contract/transaction/pilot/multi-caregiver SQL suites | Pass |
| Unit-request SQL suite | Pass after reapplying checked-in migration 0011 to reconcile a stale local RPC signature |

## Gates still open

- Fresh EAS development/preview builds and the physical iOS/Android/iPad matrix.
- On-device visual acceptance of the corrected showcase shell at 320/375/430-point widths. The
  registered Mac previously used for the iPhone build/Metro connection was unreachable when the
  correction landed; web/iOS exports pass, but that is not a physical visual sign-off.
- Two-device caregiver → listener sharing, sibling isolation, revocation, auth expiry, interruption,
  offline/restart/reconnect, and upgrade from the pre-0013 schema.
- VoiceOver, TalkBack, Dynamic Type, Reduce Motion, keyboard, and contrast review.
- Universal/App Link deployment verification, live OTP/camera checks, deletion/export inspection,
  isolated backup/restore drill, privacy/store disclosures, and trusted-family pilot sign-off.
- Public byline, copyright holder, seller/privacy entity, and app text/art rights.

Phase 10 must remain **in progress** until the physical, accessibility, operational, legal, and pilot
gates above have evidence and the dependency alignment is intentionally resolved.
