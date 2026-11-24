# Connected Families — Phase 0 Decisions

Resolves the open items in `docs/CONNECTED_FAMILIES_PLAN.md`'s Phase 0 exit criteria. Decided
2026-11-24 by bud-diaz. No open item here changes the schema's ownership model, so Phase 1
(local-only domain model) can start immediately; Phase 2 (real backend/auth/pairing) still needs
these to be re-checked against a qualified privacy/store review before it collects real child-linked
cloud data.

## Audience / age floor

**Caregiver-directed, no child age floor.** A caregiver (an adult, authenticated via their own email)
creates and controls every child profile. A child never creates their own account, enters a
birthdate, or consents to anything themselves. Child profiles hold only nickname, avatar, lane, and
provider/release preferences — no PII. This is parental-consent-by-construction rather than a
COPPA-style product aimed directly at children under 13; there is no age gate to build.

**How to apply:** Do not add a birthdate field, age gate, or child-facing consent flow anywhere in
Connected Families. If a future feature would require the child to independently agree to something
(e.g. a child-private reflection mode), that itself is a signal to revisit this decision before
shipping it.

## Reflection visibility

**Family-visible by default for v1**, exactly as drafted in the plan: reflections sync to the
caregiver and the save action says "Saved for you and your grown-up." A device-local,
caregiver-invisible option is deferred — building it well requires deciding what "private" means for
sync (local-only vs. encrypted-but-caregiver-inaccessible) and that decision is out of scope until
the family-visible path and its UI are proven in Phase 3.

## Caregiver recovery method

**Email OTP/magic link only**, matching the plan's sign-in method exactly. Recovery is just
re-authenticating with the same email; there is no separate recovery-code flow to design or build in
Phase 2.

## Data retention after deletion

**Immediate hard delete.** A caregiver's "delete the connected family" action removes family, child,
device-membership, assignment, crate, and reflection rows immediately, or on the next scheduled purge
job within 24 hours if an immediate cascade isn't practical. No 30-day soft-delete/undo window. This
is the retention promise to state in the privacy policy and support copy.

## Support contact

**rollingwoodsmedia@gmail.com** — shown on pairing/device screens and in the privacy policy once
Phase 2 ships real pairing. Use it as the contact for lost-device, revocation, and deletion requests.

## Feature flags / kill switch

A small server-read `feature_flags` row (e.g. `pairing_enabled`, `auto_release_enabled`), checked on
app foreground/sync and before each sensitive RPC (claim pairing challenge, approve device, auto-release
reconciliation). No third-party flag service. This lets support disable new pairing or automatic
release without touching local family mode, which never reads this table. Exact table/read-path design
happens in Phase 2 alongside the rest of the schema; Phase 1's fixture repository can stub it as an
always-on `FeatureFlags` value so the UI/domain logic that checks it is already exercised by tests.

## Wireframes

Skipped as a separate artifact. Phase 1 builds the actual caregiver child/queue/device screens and the
three listener tabs against fixture data — that implementation is the wireframe. No static mockup doc.

## Threat model

Threats enumerated in `CONNECTED_FAMILIES_PLAN.md`'s Phase 0 bullet, mapped to their mitigation and the
phase that implements it.

| Threat | Mitigation | Implemented in |
| --- | --- | --- |
| Stolen/leaked pairing code | Single-use challenge, 10-minute expiry, high-entropy secret, server stores only its hash, rate-limited claims, invalidated on caregiver cancel/replace | Phase 2 (`pairing_challenges`, claim RPC) |
| Pairing code guessed/brute-forced | Rate limiting on claim attempts per challenge and per device identity; attempts counter | Phase 2 |
| Stolen child device (listener) | Device membership can be revoked by the caregiver at any time; revocation enforced at next sync, caregiver sees last-seen time; no local credential grants broader access than one child's scoped role | Phase 2 (revoke RPC), Phase 4 (offline revoke-at-next-sync tests) |
| Token extraction from a compromised listener device | Anonymous auth session is scoped to one device membership + one child; RLS denies access to any other family/child row even with a valid extracted token; tokens stored only in SecureStore, never logged | Phase 2 (RLS policies, session storage design) |
| Cross-family reads (a listener or caregiver reading another family's data) | RLS policy on every table keyed to `family_id`/`child_id` via `auth.uid()`; dedicated pgTAP tests with two families, two children in one family | Phase 2 (RLS + required cross-family tests) |
| Queue tampering (child or compromised listener device changing their own queue/lane/approval state) | All mutation RPCs are security-definer and authorize `auth.uid()` explicitly; client-side route guards are UX only; a child-scoped role has no UPDATE grant on approval/queue-order/lane/provider/auto-release/device-access fields | Phase 1 (capability object denies client UI), Phase 2 (DB grants/RLS enforce it) |
| Offline revocation gap (revoked family keeps using cached data while offline) | Stated honestly in the UI as a non-instant guarantee; enforced at next successful sync; caregiver sees device last-seen time, not a false "revoked immediately" claim | Phase 3/4 (sync + UI copy), already a named plan invariant |
| Abusive anonymous-account creation (spamming anonymous listener identities) | Rate-limit anonymous sign-ins and pairing claims per IP/device; scheduled cleanup of expired, never-paired anonymous identities | Phase 2 |
| Replayed/duplicated mutations (double-tap, offline replay, two devices racing a completion or release) | `client_mutation_id` idempotency via `mutation_receipts`; `complete_assignment` and `reconcile_active_assignment` are locked, idempotent transactions; a partial unique index enforces at most one `active` row per child | Phase 1 (pure idempotent domain functions + tests), Phase 2 (DB transaction + index), Phase 4 (concurrency tests) |

Phase 2 must re-verify this table against the implemented schema before it ships, and add any
mitigation this list missed once the actual RLS policies are written.

## Carry-forward for Phase 2+

- Re-run a qualified privacy/store review once real Supabase auth and child-linked rows exist —
  this Phase 0 pass is a design-time decision record, not that review.
- Confirm Apple/Google store disclosures and the privacy policy text match whatever retention,
  recovery, and support-contact behavior actually ships (this doc states the promises; Phase 5's
  release gate checks the shipped behavior against them).
