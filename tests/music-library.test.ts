import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildRuntimeCatalog } from '../src/music/catalog/adapter';
import { NormalizedCatalog } from '../src/music/catalog/schemas';
import {
  MusicLibrarySnapshot,
  SavedMusicItem,
  createLikedTrack,
  createMusicCollection,
  createSavedArtist,
  createSavedRelease,
  emptyMusicLibrary,
  historicalTrackReferences,
  normalizeMusicLibrary,
  savedMusicItemId,
  sharedMusicCollectionItems,
  sharedMusicItemSnapshot,
  type MusicCollectionItem,
} from '../src/music/collections';
import { SnapshotRepository, memoryStorage } from '../src/data/snapshot-repository';
import { resetMusicLibraryStore, useMusicLibraryStore } from '../src/stores/music-library-store';
import { FamilyExport } from '../src/domain/crate';

const fixedDate = new Date('2026-11-30T12:00:00.000Z');
const catalog = buildRuntimeCatalog({ installedPacks: [], lane: 'full' });
const track = catalog.tracks[0];
const artist = catalog.artists.find((candidate) => candidate.id === track.artistId)!;
const version = catalog.trackVersions.find((candidate) => candidate.trackId === track.id)!;

const verifiedRelease = NormalizedCatalog.parse({
  ...catalog,
  releases: [
    {
      id: 'release:fixture:saved-album',
      title: 'Fixture Album',
      artistIds: [artist.id],
      releaseType: 'album',
      releaseYear: 2001,
      metadataStatus: 'verified',
      source: track.source,
    },
  ],
}).releases[0];

describe('saved music item schemas', () => {
  it('builds a deterministic, compact saved-item id', () => {
    expect(savedMusicItemId('artist', artist.id)).toBe(`saved:artist:${artist.id.toLowerCase()}`);
    expect(savedMusicItemId('track', track.id, version.id)).toBe(
      `saved:track:${track.id.toLowerCase()}:${version.id.toLowerCase()}`
    );
  });

  it('creates a schema-valid saved artist, liked track, and saved release', () => {
    const savedArtist = createSavedArtist(artist, fixedDate);
    expect(SavedMusicItem.safeParse(savedArtist).success).toBe(true);
    expect(savedArtist).toMatchObject({ entityType: 'artist', kind: 'saved', trackVersionId: null });

    const liked = createLikedTrack(catalog, track, version, fixedDate);
    expect(SavedMusicItem.safeParse(liked).success).toBe(true);
    expect(liked).toMatchObject({ entityType: 'track', kind: 'liked', trackVersionId: version.id });

    const saved = createSavedRelease(catalog, verifiedRelease, fixedDate);
    expect(SavedMusicItem.safeParse(saved).success).toBe(true);
    expect(saved).toMatchObject({ entityType: 'release', kind: 'saved', trackVersionId: null });
  });

  it('rejects a liked track without its exact track-version identity', () => {
    const invalid = {
      id: savedMusicItemId('track', track.id),
      entityType: 'track',
      kind: 'liked',
      catalogId: track.id,
      trackVersionId: null,
      source: { entityType: 'track', track, version, artistName: artist.name, artistMonogram: artist.monogram, educationalReferences: [] },
      addedAt: fixedDate.toISOString(),
      unavailableAt: null,
    };
    expect(SavedMusicItem.safeParse(invalid).success).toBe(false);
  });

  it('rejects a saved item whose declared identity differs from its source snapshot', () => {
    const liked = createLikedTrack(catalog, track, version, fixedDate);
    expect(SavedMusicItem.safeParse({ ...liked, catalogId: 'track:core-v1:not-the-source' }).success).toBe(false);
    expect(SavedMusicItem.safeParse({ ...liked, trackVersionId: 'version:core-v1:not-the-source' }).success).toBe(false);

    const savedArtist = createSavedArtist(artist, fixedDate);
    expect(SavedMusicItem.safeParse({ ...savedArtist, catalogId: 'artist:core-v1:not-the-source' }).success).toBe(false);
  });

  it('rejects a saved artist whose source snapshot does not match its entity type', () => {
    const invalid = {
      id: savedMusicItemId('artist', artist.id),
      entityType: 'artist',
      kind: 'saved',
      catalogId: artist.id,
      trackVersionId: null,
      source: { entityType: 'release', release: verifiedRelease, artistNames: [artist.name] },
      addedAt: fixedDate.toISOString(),
      unavailableAt: null,
    };
    expect(SavedMusicItem.safeParse(invalid).success).toBe(false);
  });

  it('only turns liked tracks into historical references, carrying their educational provenance', () => {
    const liked = createLikedTrack(catalog, track, version, fixedDate);
    const saved = createSavedArtist(artist, fixedDate);
    const references = historicalTrackReferences([liked, saved]);
    expect(references).toHaveLength(1);
    expect(references[0]).toMatchObject({ trackId: track.id, trackVersionId: version.id, artistName: artist.name });
  });

  it('creates a collection with a stable id shape and matching timestamps', () => {
    const collection = createMusicCollection('Car rides', 'waves', fixedDate);
    expect(collection.id).toMatch(/^collection:/);
    expect(collection.createdAt).toBe(fixedDate.toISOString());
    expect(collection.updatedAt).toBe(fixedDate.toISOString());
  });
});

describe('normalizeMusicLibrary', () => {
  it('returns an empty, schema-valid library for missing or malformed input', () => {
    expect(normalizeMusicLibrary(undefined)).toEqual(emptyMusicLibrary());
    expect(MusicLibrarySnapshot.safeParse(normalizeMusicLibrary({ savedItems: 'not-an-array' })).success).toBe(true);
  });

  it('quarantines invalid rows instead of dropping the whole library', () => {
    const liked = createLikedTrack(catalog, track, version, fixedDate);
    const result = normalizeMusicLibrary({
      savedItems: [liked, { id: 'saved:track:broken', entityType: 'track' }],
    });
    expect(result.savedItems).toEqual([liked]);
    expect(result.quarantine).toHaveLength(1);
    expect(result.quarantine[0].recordType).toBe('saved-item');
  });

  it('drops orphaned collection items and de-duplicates repeated pairs, then renumbers positions', () => {
    const liked = createLikedTrack(catalog, track, version, fixedDate);
    const collection = createMusicCollection('Family favorites', 'signal', fixedDate);
    const result = normalizeMusicLibrary({
      savedItems: [liked],
      collections: [collection],
      collectionItems: [
        { collectionId: collection.id, itemId: liked.id, position: 5, addedAt: fixedDate.toISOString() },
        { collectionId: collection.id, itemId: liked.id, position: 9, addedAt: fixedDate.toISOString() },
        { collectionId: collection.id, itemId: 'saved:track:missing', position: 0, addedAt: fixedDate.toISOString() },
        { collectionId: 'collection:missing', itemId: liked.id, position: 0, addedAt: fixedDate.toISOString() },
      ],
    });
    expect(result.collectionItems).toHaveLength(1);
    expect(result.collectionItems[0]).toMatchObject({ collectionId: collection.id, itemId: liked.id, position: 0 });
    expect(result.quarantine.length).toBeGreaterThanOrEqual(3);
  });

  it('quarantines duplicate saved-item and collection ids', () => {
    const liked = createLikedTrack(catalog, track, version, fixedDate);
    const collection = createMusicCollection('Duplicates', 'grid', fixedDate);
    const result = normalizeMusicLibrary({
      savedItems: [liked, liked],
      collections: [collection, collection],
    });
    expect(result.savedItems).toHaveLength(1);
    expect(result.collections).toHaveLength(1);
    expect(result.quarantine.map((item) => item.recordType)).toEqual(['saved-item', 'collection']);
  });
});

describe('family export migration', () => {
  it('accepts an older export with no musicLibrary field and defaults it to empty', () => {
    const olderExport = {
      exportedAt: fixedDate.toISOString(),
      settings: null,
      crate: [],
      reflections: [],
      explored: [],
      unitOverviewAcknowledgements: [],
      projectResponses: [],
      installedPacks: [],
      lessonPlan: [],
    };
    const parsed = FamilyExport.safeParse(olderExport);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.musicLibrary).toEqual(emptyMusicLibrary());
  });
});

describe('music library store against the local repository', () => {
  beforeEach(() => {
    resetMusicLibraryStore();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('atomically persists collection timestamps when membership changes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(fixedDate);
    const repository = new SnapshotRepository(memoryStorage());
    await useMusicLibraryStore.getState().init(repository);
    const liked = createLikedTrack(catalog, track, version, fixedDate);
    const savedArtist = createSavedArtist(artist, fixedDate);
    await useMusicLibraryStore.getState().saveItem(liked);
    await useMusicLibraryStore.getState().saveItem(savedArtist);
    const collection = await useMusicLibraryStore.getState().createCollection('Timestamp test', 'grid');

    vi.setSystemTime(new Date('2026-11-30T13:00:00.000Z'));
    expect(await useMusicLibraryStore.getState().addItemToCollection(collection.id, liked.id)).toBe(true);
    expect(useMusicLibraryStore.getState().collections[0].updatedAt).toBe('2026-11-30T13:00:00.000Z');

    vi.setSystemTime(new Date('2026-11-30T14:00:00.000Z'));
    expect(await useMusicLibraryStore.getState().addItemToCollection(collection.id, savedArtist.id)).toBe(true);
    vi.setSystemTime(new Date('2026-11-30T15:00:00.000Z'));
    await useMusicLibraryStore.getState().moveCollectionItem(collection.id, savedArtist.id, -1);
    expect(useMusicLibraryStore.getState().collections[0].updatedAt).toBe('2026-11-30T15:00:00.000Z');

    vi.setSystemTime(new Date('2026-11-30T16:00:00.000Z'));
    await useMusicLibraryStore.getState().removeItem(savedArtist.id);
    expect(useMusicLibraryStore.getState().collections[0].updatedAt).toBe('2026-11-30T16:00:00.000Z');

    resetMusicLibraryStore();
    await useMusicLibraryStore.getState().init(repository);
    expect(useMusicLibraryStore.getState().collections[0].updatedAt).toBe('2026-11-30T16:00:00.000Z');
    expect(useMusicLibraryStore.getState().collectionItems.map((item) => item.itemId)).toEqual([liked.id]);

    expect(await useMusicLibraryStore.getState().addItemToCollection('collection:missing', liked.id)).toBe(false);
  });

  it('round-trips saved items, collections, and reordering through the snapshot repository', async () => {
    const repository = new SnapshotRepository(memoryStorage());
    await useMusicLibraryStore.getState().init(repository);
    expect(useMusicLibraryStore.getState().status).toBe('ready');

    const liked = createLikedTrack(catalog, track, version, fixedDate);
    await useMusicLibraryStore.getState().saveItem(liked);
    expect(useMusicLibraryStore.getState().savedItems).toHaveLength(1);

    const second = createSavedArtist(artist, fixedDate);
    await useMusicLibraryStore.getState().saveItem(second);

    const collection = await useMusicLibraryStore.getState().createCollection('Sunday Morning', 'sun');
    expect(useMusicLibraryStore.getState().collections).toHaveLength(1);

    expect(await useMusicLibraryStore.getState().addItemToCollection(collection.id, liked.id)).toBe(true);
    expect(await useMusicLibraryStore.getState().addItemToCollection(collection.id, second.id)).toBe(true);
    // Re-adding an already-present item is a no-op, not a duplicate.
    expect(await useMusicLibraryStore.getState().addItemToCollection(collection.id, liked.id)).toBe(false);

    await useMusicLibraryStore.getState().moveCollectionItem(collection.id, second.id, -1);
    const ordered = useMusicLibraryStore.getState().collectionItems
      .filter((item) => item.collectionId === collection.id)
      .sort((a, b) => a.position - b.position);
    expect(ordered.map((item) => item.itemId)).toEqual([second.id, liked.id]);

    await useMusicLibraryStore.getState().setCollectionArtwork(collection.id, 'waves');
    expect(useMusicLibraryStore.getState().collections[0].artworkKey).toBe('waves');

    await useMusicLibraryStore.getState().renameCollection(collection.id, 'Sunday Soul');
    expect(useMusicLibraryStore.getState().collections[0].name).toBe('Sunday Soul');

    await useMusicLibraryStore.getState().removeItem(liked.id);
    expect(useMusicLibraryStore.getState().savedItems.map((item) => item.id)).toEqual([second.id]);
    expect(useMusicLibraryStore.getState().collectionItems.some((item) => item.itemId === liked.id)).toBe(false);

    // A second store instance reading the same repository sees every mutation.
    resetMusicLibraryStore();
    await useMusicLibraryStore.getState().init(repository);
    expect(useMusicLibraryStore.getState().savedItems).toHaveLength(1);
    expect(useMusicLibraryStore.getState().collections[0].name).toBe('Sunday Soul');

    await useMusicLibraryStore.getState().removeCollection(collection.id);
    expect(useMusicLibraryStore.getState().collections).toHaveLength(0);
    expect(useMusicLibraryStore.getState().collectionItems).toHaveLength(0);
  });
});

describe('shared music collection payloads', () => {
  it('builds a flat snapshot per saved-item kind without leaking local bookkeeping fields', () => {
    const liked = createLikedTrack(catalog, track, version, fixedDate);
    expect(sharedMusicItemSnapshot(liked)).toEqual({
      entityType: 'track',
      catalogId: track.id,
      trackVersionId: version.id,
      title: track.title,
      artist: artist.name,
      monogram: artist.monogram,
    });

    const savedArtist = createSavedArtist(artist, fixedDate);
    expect(sharedMusicItemSnapshot(savedArtist)).toEqual({
      entityType: 'artist',
      catalogId: artist.id,
      trackVersionId: null,
      title: artist.name,
      artist: '',
      monogram: artist.monogram,
    });

    const savedRelease = createSavedRelease(catalog, verifiedRelease, fixedDate);
    expect(sharedMusicItemSnapshot(savedRelease)).toEqual({
      entityType: 'release',
      catalogId: verifiedRelease.id,
      trackVersionId: null,
      title: verifiedRelease.title,
      artist: artist.name,
      monogram: null,
    });
  });

  it('orders a collection\'s items by position and drops a reference to a removed saved item', () => {
    const liked = createLikedTrack(catalog, track, version, fixedDate);
    const savedArtist = createSavedArtist(artist, fixedDate);
    const collectionItems: MusicCollectionItem[] = [
      { collectionId: 'collection:test', itemId: liked.id, position: 1, addedAt: fixedDate.toISOString() },
      { collectionId: 'collection:test', itemId: 'saved:track:missing', position: 0, addedAt: fixedDate.toISOString() },
      { collectionId: 'collection:test', itemId: savedArtist.id, position: 2, addedAt: fixedDate.toISOString() },
    ];
    const snapshots = sharedMusicCollectionItems('collection:test', collectionItems, [liked, savedArtist]);
    expect(snapshots.map((item) => item.catalogId)).toEqual([track.id, artist.id]);
  });
});
