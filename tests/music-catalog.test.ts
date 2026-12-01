import { describe, expect, it } from 'vitest';
import { units } from '../src/content';
import { Unit } from '../src/content/schemas';
import { catalogDraftUnits } from '../src/content/artists/catalog-drafts.v1';
import { demoFamilyAnthemsPack } from '../src/content/packs/demo-family-anthems.v1';
import { soulFoundationPack } from '../src/content/packs';
import { contentKey } from '../src/domain/content-ref';
import { createInstalledPack, LessonPack } from '../src/domain/lesson-packs';
import {
  buildNormalizedCatalog,
  buildRuntimeCatalog,
  snapshotCatalogTrack,
} from '../src/music/catalog/adapter';
import { displayCollisionKey, trackVersionId } from '../src/music/catalog/identity';
import {
  Artist,
  EducationalReference,
  NormalizedCatalog,
  ProviderReference,
  Release,
  TrackVersion,
  type VersionDescriptor,
} from '../src/music/catalog/schemas';

const fixedDate = new Date('2026-11-30T12:00:00.000Z');

describe('normalized music catalog schemas', () => {
  it('keeps every entity strict and rejects undeclared fields', () => {
    const source = { collectionId: 'core-v1', unitId: 'fixture-unit', sourceTrackId: null };
    const artist = {
      id: 'artist:core:fixture-unit',
      name: 'Fixture Artist',
      monogram: 'FA',
      identityBasis: 'core-unit',
      displayCollisionKey: 'fixture artist',
      sources: [source],
    };
    expect(Artist.safeParse(artist).success).toBe(true);
    expect(Artist.safeParse({ ...artist, guessedBiography: 'Nope' }).success).toBe(false);

    const release = {
      id: 'release:fixture:album-one',
      title: 'Album One',
      artistIds: [artist.id],
      releaseType: 'album',
      releaseYear: 2001,
      metadataStatus: 'verified',
      source,
    };
    expect(Release.safeParse(release).success).toBe(true);
    expect(Release.safeParse({ ...release, artworkUrl: 'https://example.com/unlicensed.jpg' }).success).toBe(false);
  });

  it('requires exact provider evidence and capability declarations', () => {
    const reference = {
      id: 'provider-ref:fixture:apple:one',
      trackVersionId: 'version:fixture:one:clean:studio:original:audio',
      provider: 'apple-music',
      providerItemId: '12345',
      market: 'US',
      resolvedAt: fixedDate.toISOString(),
      provenance: 'provider-resolution',
      capabilities: { playback: 'full', canSeek: true, canQueue: true, canBackground: true },
    };
    expect(ProviderReference.safeParse(reference).success).toBe(true);
    expect(ProviderReference.safeParse({ ...reference, providerItemId: '' }).success).toBe(false);
    expect(ProviderReference.safeParse({ ...reference, searchQuery: 'changing results' }).success).toBe(false);
  });

  it('requires lesson identity only for lesson-listen educational references', () => {
    const base = {
      id: 'educational-ref:core-v1:fixture:lesson-1:song:lesson-listen',
      trackVersionId: 'version:fixture:one:clean:studio:original:audio',
      collectionId: 'core-v1',
      unitId: 'fixture',
      lessonId: 'lesson-1',
      relationship: 'lesson-listen',
      minLane: 'younger',
    };
    expect(EducationalReference.safeParse(base).success).toBe(true);
    expect(EducationalReference.safeParse({ ...base, lessonId: null }).success).toBe(false);
    expect(EducationalReference.safeParse({ ...base, relationship: 'passed-down' }).success).toBe(false);
  });
});

describe('approved catalog source boundary', () => {
  it('derives the runtime catalog only from the ten seeded approved units', () => {
    const catalog = buildRuntimeCatalog({ installedPacks: [], lane: 'full' });
    expect(catalog.generatedFrom.coreUnitIds).toEqual(units.map((unit) => unit.id).sort());
    expect(catalog.generatedFrom.coreUnitIds).toHaveLength(10);
    expect(catalog.generatedFrom.installedPacks).toEqual([]);
    expect(catalog.tracks).toHaveLength(units.reduce((count, unit) => count + unit.tracks.length, 0));
    expect(catalog.releases).toEqual([]);
    expect(catalog.providerReferences).toEqual([]);
    expect(NormalizedCatalog.safeParse(catalog).success).toBe(true);
  });

  it('excludes all unseeded draft units even when one is supplied to the adapter', () => {
    const draft = Unit.parse(catalogDraftUnits[0]);
    const catalog = buildNormalizedCatalog({
      coreUnits: [units[0], draft],
      installedPacks: [],
      lane: 'full',
    });
    expect(catalog.generatedFrom.coreUnitIds).toEqual([units[0].id]);
    expect(catalog.tracks.some((track) => track.source.unitId === draft.id)).toBe(false);
  });

  it('includes installed production-approved packs and excludes development-only packs', () => {
    const production = createInstalledPack(soulFoundationPack, {}, fixedDate);
    const development = createInstalledPack(demoFamilyAnthemsPack, {}, fixedDate);
    const catalog = buildNormalizedCatalog({
      coreUnits: [],
      installedPacks: [development, production],
      lane: 'full',
    });
    expect(catalog.generatedFrom.installedPacks).toEqual([
      { packId: soulFoundationPack.packId, version: soulFoundationPack.version },
    ]);
    expect(catalog.tracks.every((track) => track.source.collectionId === soulFoundationPack.packId)).toBe(true);
  });

  it('uses the existing lane rule for tracks and educational references', () => {
    const catalog = buildRuntimeCatalog({ installedPacks: [], lane: 'younger' });
    expect(catalog.trackVersions.every((version) => version.minLane === 'younger')).toBe(true);
    expect(catalog.educationalReferences.every((reference) => reference.minLane === 'younger')).toBe(true);
  });
});

describe('stable source identity and collision rules', () => {
  it('keeps IDs stable across source reorder and pack version updates', () => {
    const originalCore = buildNormalizedCatalog({ coreUnits: [units[0]], installedPacks: [], lane: 'full' });
    const reorderedCore = buildNormalizedCatalog({
      coreUnits: [{ ...units[0], tracks: [...units[0].tracks].reverse() }],
      installedPacks: [],
      lane: 'full',
    });
    expect(reorderedCore.tracks.map((track) => track.id)).toEqual(originalCore.tracks.map((track) => track.id));
    expect(reorderedCore.trackVersions.map((version) => version.id)).toEqual(
      originalCore.trackVersions.map((version) => version.id),
    );

    const updatedManifest = LessonPack.parse({
      ...soulFoundationPack,
      version: soulFoundationPack.version + 1,
      tracks: [...soulFoundationPack.tracks].reverse(),
    });
    const originalPack = buildNormalizedCatalog({
      coreUnits: [],
      installedPacks: [createInstalledPack(soulFoundationPack, {}, fixedDate)],
      lane: 'full',
    });
    const updatedPack = buildNormalizedCatalog({
      coreUnits: [],
      installedPacks: [createInstalledPack(updatedManifest, {}, fixedDate)],
      lane: 'full',
    });
    expect(updatedPack.tracks.map((track) => track.id)).toEqual(originalPack.tracks.map((track) => track.id));
    expect(updatedPack.educationalReferences.map((reference) => reference.id)).toEqual(
      originalPack.educationalReferences.map((reference) => reference.id),
    );
  });

  it('never merges duplicate title/artist strings without explicit source identity', () => {
    const first = units[0].tracks[0];
    const fixture = Unit.parse({
      ...units[0],
      tracks: [...units[0].tracks, { ...first, id: `${first.id}-duplicate-source` }],
    });
    const catalog = buildNormalizedCatalog({ coreUnits: [fixture], installedPacks: [], lane: 'full' });
    const collisions = catalog.tracks.filter(
      (track) => track.displayCollisionKey === displayCollisionKey(first.artist, first.title),
    );
    expect(collisions).toHaveLength(2);
    expect(new Set(collisions.map((track) => track.id)).size).toBe(2);
    expect(new Set(collisions.map((track) => track.source.sourceTrackId)).size).toBe(2);
  });

  it('keeps same-name artists from different editorial sources distinct', () => {
    const duplicateSource = Unit.parse({
      ...units[0],
      id: `${units[0].id}-second-source`,
      number: 999,
    });
    const catalog = buildNormalizedCatalog({
      coreUnits: [units[0], duplicateSource],
      installedPacks: [],
      lane: 'full',
    });
    const artists = catalog.artists.filter(
      (artist) => artist.displayCollisionKey === units[0].displayName.toLocaleLowerCase('en-US'),
    );
    expect(artists.length).toBeGreaterThanOrEqual(2);
    expect(new Set(artists.map((artist) => artist.id)).size).toBe(artists.length);
  });
});

describe('recording version identity', () => {
  it('distinguishes clean, explicit, instrumental, live, and remaster versions', () => {
    const descriptors: VersionDescriptor[] = [
      { vocalStatus: 'clean', performance: 'studio', mastering: 'original', media: 'audio' },
      { vocalStatus: 'explicit', performance: 'studio', mastering: 'original', media: 'audio' },
      { vocalStatus: 'instrumental', performance: 'studio', mastering: 'original', media: 'audio' },
      { vocalStatus: 'clean', performance: 'live', mastering: 'original', media: 'audio' },
      { vocalStatus: 'clean', performance: 'studio', mastering: 'remaster', media: 'audio' },
    ];
    const ids = descriptors.map((descriptor) => trackVersionId('track:fixture:song', descriptor));
    expect(new Set(ids).size).toBe(descriptors.length);
    descriptors.forEach((descriptor, index) => {
      expect(TrackVersion.safeParse({
        id: ids[index],
        trackId: 'track:fixture:song',
        descriptor,
        minLane: 'guided',
        requiresCaregiverPreview: false,
        contentFlags: [],
        caregiverNote: null,
        sourceNotes: null,
      }).success).toBe(true);
    });
  });

  it('does not guess live, remaster, or release metadata from current display titles', () => {
    const catalog = buildRuntimeCatalog({ installedPacks: [], lane: 'full' });
    expect(catalog.trackVersions.every((version) => version.descriptor.performance === 'unknown')).toBe(true);
    expect(catalog.trackVersions.every((version) => version.descriptor.mastering === 'unknown')).toBe(true);
    expect(catalog.tracks.every((track) => track.releaseId === null)).toBe(true);
    expect(catalog.releases).toEqual([]);
  });

  it('requires repeated preview exactly for unknown vocal-version evidence', () => {
    const unknown = {
      id: 'version:fixture:song:unknown:unknown:unknown:audio',
      trackId: 'track:fixture:song',
      descriptor: { vocalStatus: 'unknown', performance: 'unknown', mastering: 'unknown', media: 'audio' },
      minLane: 'guided',
      requiresCaregiverPreview: true,
      contentFlags: [],
      caregiverNote: null,
      sourceNotes: null,
    };
    expect(TrackVersion.safeParse(unknown).success).toBe(true);
    expect(TrackVersion.safeParse({ ...unknown, requiresCaregiverPreview: false }).success).toBe(false);
  });
});

describe('pack removal and listener authorization', () => {
  it('retains an unavailable source placeholder after an installed pack is removed', () => {
    const installed = createInstalledPack(soulFoundationPack, {}, fixedDate);
    const before = buildNormalizedCatalog({ coreUnits: [], installedPacks: [installed], lane: 'full' });
    const snapshot = snapshotCatalogTrack(before, before.trackVersions[0].id);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.educationalReferences.length).toBeGreaterThan(0);
    const after = buildNormalizedCatalog({
      coreUnits: [],
      installedPacks: [],
      lane: 'full',
      historicalReferences: [snapshot!],
    });
    expect(after.tracks).toEqual([]);
    expect(after.unavailableItems).toEqual([{ ...snapshot, availability: 'unavailable', reason: 'source-removed' }]);
    expect(after.unavailableItems[0].educationalReferences).toEqual(snapshot!.educationalReferences);
  });

  it('marks an old exact version unavailable without substituting the current version', () => {
    const current = buildNormalizedCatalog({ coreUnits: [units[0]], installedPacks: [], lane: 'full' });
    const snapshot = snapshotCatalogTrack(current, current.trackVersions[0].id)!;
    const oldVersion = { ...snapshot, trackVersionId: 'version:old:recording:clean:live:original:audio' };
    const rebuilt = buildNormalizedCatalog({
      coreUnits: [units[0]],
      installedPacks: [],
      lane: 'full',
      historicalReferences: [oldVersion],
    });
    expect(rebuilt.unavailableItems[0].reason).toBe('version-removed');
    expect(rebuilt.unavailableItems[0].trackVersionId).toBe(oldVersion.trackVersionId);
  });

  it('defaults connected listeners to no independent catalog browsing', () => {
    const denied = buildRuntimeCatalog({ installedPacks: [], lane: 'full', audience: 'listener' });
    expect(denied.tracks).toEqual([]);
    expect(denied.trackVersions).toEqual([]);
    expect(denied.educationalReferences).toEqual([]);
  });

  it('shows a listener only tracks connected to already-authorized assignment keys', () => {
    const local = buildRuntimeCatalog({ installedPacks: [], lane: 'full' });
    const reference = local.educationalReferences.find((item) => item.lessonId)!;
    const assignmentKey = contentKey({ collectionId: reference.collectionId, lessonId: reference.lessonId! });
    const listener = buildRuntimeCatalog({
      installedPacks: [],
      lane: 'full',
      audience: 'listener',
      visibleAssignmentContentKeys: new Set([assignmentKey]),
    });
    expect(listener.tracks.length).toBeGreaterThan(0);
    expect(listener.educationalReferences.every((item) =>
      item.lessonId && contentKey({ collectionId: item.collectionId, lessonId: item.lessonId }) === assignmentKey
    )).toBe(true);
    expect(listener.trackVersions.every((version) =>
      listener.educationalReferences.some((item) => item.trackVersionId === version.id)
    )).toBe(true);
  });
});
