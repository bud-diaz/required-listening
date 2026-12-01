# Data and Migration Plan

## Current durable data

Native local-family data uses Expo SQLite tables for settings, Crate entries, reflections, explored
content, unit briefing acknowledgements, final project responses, installed packs, and Lesson Plan
items. JSON rows are parsed by Zod. Web uses one backward-tolerant `required-listening.family.v1`
snapshot. Existing bare explored lesson IDs normalize to `core-v1:<lessonId>`.

Connected mode uses a separate `connected-families.db` with child snapshots and an ordered outbox.
The server owns families, caregiver membership, children, devices, pairing, assignments, progress,
Crate, family-visible reflections, receipts, audit/operational events, feature flags, invitations,
local imports, and unit requests. Assignment/connected-content writes are RPC-only and revisions plus
mutation IDs make replay safe.

## Migration principles

1. Additive first. Do not reinterpret existing Crate, reflection, explored, assignment, or plan rows
   as music-library/history data.
2. Transactional and idempotent. Every migration has a durable schema version, can be rerun safely,
   and commits only after validation.
3. Preserve unknown/unavailable references. Pack removal or provider loss does not erase history,
   educational progress, reflections, or source provenance.
4. Stable identity is explicit. Artist/Track/TrackVersion/provider IDs are never derived solely from
   display strings at read time.
5. Export/delete expands with storage. No new durable type ships without export, delete, old-version,
   corruption, and rollback/recovery coverage.
6. Server changes are deferred until a shared feature is approved; local schema work must not require
   an account.

## Phase 2 catalog adapter: no user-data migration

The normalized catalog is derived in memory from approved core content and installed packs. Add
schema/adapter versioning and deterministic IDs, but do not write new tables. Test:

- duplicate title/artist across collections;
- clean/explicit/instrumental/live/remaster versions;
- missing release data and unknown provider reference;
- pack install/update/removal and stable historical educational references;
- unseeded draft exclusion and review/lane filtering.

## Phase 6 local library schema

Exact columns may change after Phase 2, but the repository boundary should support:

```text
music_schema_meta(version, migration_state, updated_at)
saved_music_items(id, entity_type, catalog_id, track_version_id, source_json, added_at, unavailable_at)
music_collections(id, name, artwork_key, created_at, updated_at)
music_collection_items(collection_id, item_id, position, added_at)
listening_history(id, session_id, catalog_track_id, track_version_id, provider_id,
                  observed_started_at, observed_completed_at, evidence_json)
```

`listening_history` is not created until the playback contract has an approved observation threshold
and retention policy. Provider credentials never enter these tables.

Migration sequence:

1. Open database and take a validated logical snapshot of existing family data.
2. Begin SQLite transaction; create versioned tables/indexes without changing current tables.
3. If the expanded Crate needs normalized links, populate only from explicit existing `trackId` +
   `collectionId`; manual Crate text remains manual and is not guessed.
4. Validate row counts, foreign keys, unique ordering, Zod payloads, and export round-trip.
5. Set schema version and commit. On failure, roll back and leave the old app data readable.
6. UI treats unresolved/removed items as unavailable with retained label/provenance and a remove
   choice; it never silently substitutes a recording.

## Web snapshot

Extend the snapshot with optional versioned fields and default them to empty on older records.
Unknown invalid new records are quarantined/reported, not allowed to reset valid educational data.
Test v1 snapshots, partially written snapshots, invalid library rows, duplicate collection positions,
and export/delete.

## Connected/shared features

Do not overload `crate_entries`, `family_audit_events`, or `operational_events` with arbitrary
library/history payloads. If Phase 9 approves shared collections/history, add dedicated migrations:

- child/family/owner keys and explicit visibility;
- operation-specific grants and RLS;
- RPC-only ordered mutations with client mutation IDs and revision checks;
- tombstones/retention where offline sync needs them;
- family/child cascade behavior and owner deletion;
- export/import/delete support;
- indexes for every membership/child/order lookup;
- adversarial cross-family, sibling, revoked-device, anonymous, replay, stale-revision, and direct
  write-denial SQL tests.

Server migrations are tested locally and rollback-only first. No production apply occurs in the same
change as a native provider integration.

## Rollback and recovery

- Before release, retain a test fixture/export from the prior production version and verify upgrade
  plus downgrade behavior where supported.
- Additive tables allow the old application to ignore new data. If old binaries would corrupt new
  state, block unsupported downgrade clearly rather than deleting it.
- Migration errors show a recoverable error with export/support path. Do not call `deleteAll`.
- Pack updates continue using `assertSafePackUpdate`; removed stable lesson IDs require a specific
  migration and editorial review.
- Connected server rollback follows database backup/restore procedures in the pilot runbook and must
  be isolated from unrelated apps sharing the instance.

## Test matrix

- Fresh install; upgrade from current SQLite and web snapshot; multiple reruns.
- Existing bare/core explored IDs, Crate duplicates, reflections, final projects, reminders,
  installed pack, removed/reinstalled pack, and Lesson Plan order.
- Interrupted transaction, corrupt new row, disk/full write failure, large export, delete all.
- Provider/account loss and missing exact TrackVersion without record substitution.
- Offline restart/reconnect and ordered outbox replay for any approved shared feature.
- Server RLS/grant/RPC suites plus physical-device upgrade from the last production build.
