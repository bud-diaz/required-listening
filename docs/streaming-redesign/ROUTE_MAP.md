# Route and Navigation Map

Expo Router resolves every file under `src/app/` as a route. Root initialization opens the local
repository before rendering navigation. `Stack.Protected` is a client UX boundary; Connected
Families authorization remains in Postgres RLS and RPCs.

## Root state and guards

| State | Allowed surface | Redirect behavior |
|---|---|---|
| Local settings absent | `/welcome`, `/connect/*` | Local tab and curriculum paths redirect to `/welcome`. |
| Field Manual incomplete | `/field-manual`, `/connect/*` | Local content redirects to `/field-manual`. |
| Local family / caregiver device | Local tabs and protected learning/content routes | Listener/pending/revoked modes are excluded from the local protected group. |
| Connected caregiver | `/caregiver/*` plus `/connect/*`; local content remains available when the local setup gate is complete | Non-caregivers redirect to `/connect`. |
| Connected listener | `/listener/*` only, plus `/connect/*` | Local catalog and caregiver paths are excluded; listener guard checks child binding. |
| Pending listener / revoked | `/connect/*` | Protected learning surfaces are unavailable. |

Notification URLs and universal links still enter the router, so every destination must repeat its
content/assignment authorization check. Android's verified intent filter is path-limited to
`https://paperweighthq.com/connect/join`; iOS declares the `paperweighthq.com` associated domain and
the website AASA file controls its accepted paths. The custom scheme is `required-listening`.

## Local and shared-learning routes

| Path | Purpose | Important guard/data owner |
|---|---|---|
| `/welcome` | Local nickname, avatar, lane, providers, content note | Saves `Settings`; then Field Manual or Home. |
| `/field-manual` | One-time three-page gate | Root and tab layouts both enforce completion. |
| `/` | Home / route carousel / next unfinished work / Family Replay | Approved core plus activated pack routes; lane and briefing aware. |
| `/units` | Artist Route Directory | Same route adapter as Home; no unseeded catalog drafts. |
| `/crate` | Educational My Crate | Local `FamilyRepository`. |
| `/about` | Field Manual/About, Plan/Packs/request entry points | Local setup only. |
| `/unit/[id]` | Core unit briefing and lesson hub | `getUnit`, review gate, lane filtering, three briefing acknowledgements. |
| `/lesson/[unitId]/[lessonId]` | Five-stage core lesson | `getLesson`; locked deep links redirect to unit briefing. |
| `/project/[unitId]` | Optional final project | Requires lane-visible route completion. |
| `/pack-lesson/[packId]/[lessonId]` | Five-stage installed-pack lesson | Installed pack and lane access. The current route does not require Lesson Plan membership. |
| `/plan` | Ordered Lesson Plan | Installed pack lesson references only. |
| `/packs` | Browse remote/bundled Lesson Packs | Editorial/development/app-version/host gates. |
| `/packs/[packId]` | Pack detail/install/update/remove | Signed/hash-checked first-party manifests. |
| `/crate/add` | Add-to-Crate modal | Local repository; duplicate and provenance checks. |
| `/settings` | Local lane/providers/reminders/export/delete/connect | Destructive actions confirmed; notification settings local. |
| `/request-unit` | Suggest an artist/unit | RPC-only when Supabase configured; otherwise disabled. |

Phase 3 exposes four local tabs while retaining the former tab destinations as compatibility routes:

| Visible tab | Destination | Compatibility rule |
|---|---|---|
| Listen | `/` | `/` stays canonical; Phase 4 will refine education-first ordering. |
| Explore | `/explore` | Curriculum-only shell; `/units` remains a valid hidden tab route/deep link. Search/facets wait for Phase 4. |
| Crate | `/crate` | Preserve existing path and educational entries. |
| Profile | `/profile` | Hub links to `/about`, `/settings`, `/connect`, and existing caregiver management; every old route remains valid. |

## Connected caregiver routes

| Path | Purpose | Authority |
|---|---|---|
| `/connect` | Mode entry/status | Connected store plus feature flags. |
| `/connect/sign-in` | Email OTP, invitations, create/join family | Supabase Auth; anonymous identities rejected server-side for caregiver actions. |
| `/connect/pair` | Caregiver creates/approves pairing | Pairing RPCs; caregiver role required. |
| `/connect/join?code=` | Listener QR/manual claim | Camera is optional; anonymous auth plus single-use server challenge. |
| `/caregiver/children` | Child roster, import/export/delete/leave | Any caregiver for daily child work; owner-only destructive team operations. |
| `/caregiver/children/[childId]` | Child settings, progress, management | Caregiver membership and child family match. |
| `/caregiver/children/[childId]/queue` | Approve/reorder/release/skip/withdraw/reopen | Server RPC authority, pinned version and destination policy. |
| `/caregiver/children/[childId]/devices` | Pair/revoke listener devices | Caregiver authority; revocation is server-enforced at next sync. |
| `/caregiver/children/[childId]/preview` | Read-only listener preview | Listener capabilities; cannot complete the real assignment. |
| `/caregiver/team` | Invite/remove/transfer/leave | Owner distinctions enforced by RPCs. |

## Connected listener routes

| Path | Purpose | Guard |
|---|---|---|
| `/listener` | Current active assignment / waiting state | Active device membership and bound `listenerChildId`. |
| `/listener/completed` | Child's completed assignments | Own child only. |
| `/listener/crate` | Child's synced Crate and unlink | Own child only. |
| `/listener/lesson/[assignmentId]` | Assigned five-stage lesson | Assignment must belong to bound child and be active/completed; exact destination or listen-together only. |

Listener tabs intentionally omit Artist Directory, Lesson Packs, Lesson Plan, settings, and provider
controls. A future music UI must not infer browsing permission from the existence of a Listen or
Explore tab. The owner must approve a specific listener browsing policy before any equivalent tabs
appear in listener mode.

## Proposed additive routes and conflicts

| Proposed route | Decision |
|---|---|
| `/artist/[artistId]` | Added in Phase 5 without duplicating `/unit/[id]`; links to the existing briefing and scoped learning routes. |
| `/learn/[lessonId]` | Reject as a generic alias: lesson IDs are not globally sufficient across core/packs and assignments. Keep current scoped routes. |
| `/player` and `/player/queue` | Added in Phase 3 under the local protected group after the single playback owner; direct/queued starts still revalidate active identity and eligibility. |
| `/search` | Added in Phase 4. Local curated catalog first; external provider search is clearly separate. |
| `/track/[trackId]`, `/album/[albumId]` | Added in Phase 5 after stable Phase 2 IDs. Track routes require an eligible version; release routes require verified metadata. |
| `/collection/[collectionId]` | Deferred; use the existing structured unit/pack destinations until an approved collection schema exists. |
| `/history`, `/liked` | Add after actual observable history/library persistence exists; never synthesize from provider handoffs. |

Phase 4/5 implementation status:

| Route | Implemented decision |
|---|---|
| `/search` | Added under the local protected group. Searches the current normalized catalog first; external provider search is a separate warned handoff and never creates a catalog identity. |
| `/artist/[artistId]` | Added under the local protected group. Re-derives eligibility, presents reviewed source context, and links to existing briefings/packs/lessons. |
| `/track/[trackId]` | Added under the local protected group. Re-derives the exact normalized version, repeats safety guidance, and links to existing learning routes. |
| `/album/[albumId]` | Added as a verified-only release profile. Partial, missing, lane-hidden, or source-removed records render unavailable; the current runtime catalog produces no release links. |
| `/collection/[collectionId]` | Deferred. Existing structured route-directory and installed-pack destinations are used directly; no proposed collection title was hard-coded. |
| `/history`, `/liked` | Still deferred to Phase 6+ because no observable history or user-library repository exists. |

## Deep-link invariants

1. Review status, lane, briefing, installed-pack, assignment state, child binding, and destination
   policy are checked at the destination—not trusted from the incoming path.
2. A notification payload carries only a route/opaque assignment reference and is reauthorized.
3. Pack removal makes pack routes unavailable without deleting historical explored/reflection data.
4. Profile/role switch, revocation, lane change, and sync invalidate navigation and future playback
   eligibility immediately where the app can control it.
5. No compatibility redirect may broaden a listener's catalog access.
