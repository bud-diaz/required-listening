import { z } from 'zod';
import {
  Artist,
  ArtistId,
  CatalogTrack,
  CatalogTrackId,
  EducationalReference,
  HistoricalTrackReference,
  Release,
  ReleaseId,
  TrackVersion,
  TrackVersionId,
  type NormalizedCatalog,
} from '../catalog/schemas';

export const MUSIC_LIBRARY_SCHEMA_VERSION = 1 as const;

export const SavedMusicEntityType = z.enum(['artist', 'track', 'release']);
export type SavedMusicEntityType = z.infer<typeof SavedMusicEntityType>;

export const SavedMusicKind = z.enum(['liked', 'saved']);
export type SavedMusicKind = z.infer<typeof SavedMusicKind>;

const ArtistSnapshot = z.object({
  entityType: z.literal('artist'),
  artist: Artist,
}).strict();

const TrackSnapshot = z.object({
  entityType: z.literal('track'),
  track: CatalogTrack,
  version: TrackVersion,
  artistName: z.string().min(1),
  artistMonogram: z.string().min(1).max(3).nullable(),
  educationalReferences: z.array(EducationalReference),
}).strict();

const ReleaseSnapshot = z.object({
  entityType: z.literal('release'),
  release: Release,
  artistNames: z.array(z.string().min(1)).min(1),
}).strict();

export const SavedMusicSource = z.discriminatedUnion('entityType', [
  ArtistSnapshot,
  TrackSnapshot,
  ReleaseSnapshot,
]);
export type SavedMusicSource = z.infer<typeof SavedMusicSource>;

export const SavedMusicItem = z.object({
  id: z.string().regex(/^saved:[a-z0-9][a-z0-9:-]*$/),
  entityType: SavedMusicEntityType,
  kind: SavedMusicKind,
  catalogId: z.union([ArtistId, CatalogTrackId, ReleaseId]),
  trackVersionId: TrackVersionId.nullable(),
  source: SavedMusicSource,
  addedAt: z.string().datetime(),
  unavailableAt: z.string().datetime().nullable(),
}).strict().superRefine((item, ctx) => {
  if (item.entityType === 'track') {
    if (item.kind !== 'liked') {
      ctx.addIssue({ code: 'custom', path: ['kind'], message: 'Tracks use the liked kind.' });
    }
    if (!CatalogTrackId.safeParse(item.catalogId).success || !item.trackVersionId) {
      ctx.addIssue({ code: 'custom', path: ['catalogId'], message: 'A liked track needs exact track and version IDs.' });
    }
    if (item.source.entityType !== 'track') {
      ctx.addIssue({ code: 'custom', path: ['source'], message: 'Track source snapshot does not match the entity type.' });
    } else {
      if (item.catalogId !== item.source.track.id) {
        ctx.addIssue({ code: 'custom', path: ['catalogId'], message: 'Track catalog ID does not match its source snapshot.' });
      }
      if (item.trackVersionId !== item.source.version.id || item.source.version.trackId !== item.source.track.id) {
        ctx.addIssue({ code: 'custom', path: ['trackVersionId'], message: 'Track version does not match its source snapshot.' });
      }
    }
  } else {
    if (item.kind !== 'saved') {
      ctx.addIssue({ code: 'custom', path: ['kind'], message: 'Artists and releases use the saved kind.' });
    }
    if (item.trackVersionId) {
      ctx.addIssue({ code: 'custom', path: ['trackVersionId'], message: 'Only tracks have a version ID.' });
    }
    if (item.source.entityType !== item.entityType) {
      ctx.addIssue({ code: 'custom', path: ['source'], message: 'Source snapshot does not match the entity type.' });
    } else if (item.source.entityType === 'artist' && item.catalogId !== item.source.artist.id) {
      ctx.addIssue({ code: 'custom', path: ['catalogId'], message: 'Artist catalog ID does not match its source snapshot.' });
    } else if (item.source.entityType === 'release' && item.catalogId !== item.source.release.id) {
      ctx.addIssue({ code: 'custom', path: ['catalogId'], message: 'Release catalog ID does not match its source snapshot.' });
    }
  }
});
export type SavedMusicItem = z.infer<typeof SavedMusicItem>;

export const MusicCollection = z.object({
  id: z.string().regex(/^collection:[a-z0-9][a-z0-9:-]*$/),
  name: z.string().trim().min(1, 'Name this collection').max(60),
  artworkKey: z.enum(['signal', 'grid', 'sun', 'waves']),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
}).strict();
export type MusicCollection = z.infer<typeof MusicCollection>;

export const MusicCollectionItem = z.object({
  collectionId: z.string().regex(/^collection:[a-z0-9][a-z0-9:-]*$/),
  itemId: z.string().regex(/^saved:[a-z0-9][a-z0-9:-]*$/),
  position: z.number().int().nonnegative(),
  addedAt: z.string().datetime(),
}).strict();
export type MusicCollectionItem = z.infer<typeof MusicCollectionItem>;

export const QuarantinedMusicRecord = z.object({
  recordType: z.enum(['saved-item', 'collection', 'collection-item']),
  reason: z.string().min(1),
  raw: z.unknown(),
}).strict();
export type QuarantinedMusicRecord = z.infer<typeof QuarantinedMusicRecord>;

export const MusicLibrarySnapshot = z.object({
  schemaVersion: z.literal(MUSIC_LIBRARY_SCHEMA_VERSION),
  savedItems: z.array(SavedMusicItem),
  collections: z.array(MusicCollection),
  collectionItems: z.array(MusicCollectionItem),
  quarantine: z.array(QuarantinedMusicRecord),
}).strict();
export type MusicLibrarySnapshot = z.infer<typeof MusicLibrarySnapshot>;

export const emptyMusicLibrary = (): MusicLibrarySnapshot => ({
  schemaVersion: MUSIC_LIBRARY_SCHEMA_VERSION,
  savedItems: [],
  collections: [],
  collectionItems: [],
  quarantine: [],
});

function compactId(value: string) {
  return value.replace(/[^a-z0-9:-]/gi, '-').toLowerCase();
}

export function savedMusicItemId(entityType: SavedMusicEntityType, catalogId: string, trackVersionId?: string | null) {
  return `saved:${entityType}:${compactId(catalogId)}${trackVersionId ? `:${compactId(trackVersionId)}` : ''}`;
}

export function createSavedArtist(artist: z.infer<typeof Artist>, now = new Date()): SavedMusicItem {
  return SavedMusicItem.parse({
    id: savedMusicItemId('artist', artist.id),
    entityType: 'artist',
    kind: 'saved',
    catalogId: artist.id,
    trackVersionId: null,
    source: { entityType: 'artist', artist },
    addedAt: now.toISOString(),
    unavailableAt: null,
  });
}

export function createLikedTrack(
  catalog: NormalizedCatalog,
  track: z.infer<typeof CatalogTrack>,
  version: z.infer<typeof TrackVersion>,
  now = new Date(),
): SavedMusicItem {
  const artist = catalog.artists.find((candidate) => candidate.id === track.artistId);
  if (!artist) throw new Error('Cannot save a track without its catalog artist.');
  const educationalReferences = catalog.educationalReferences.filter(
    (reference) => reference.trackVersionId === version.id,
  );
  return SavedMusicItem.parse({
    id: savedMusicItemId('track', track.id, version.id),
    entityType: 'track',
    kind: 'liked',
    catalogId: track.id,
    trackVersionId: version.id,
    source: {
      entityType: 'track',
      track,
      version,
      artistName: artist.name,
      artistMonogram: artist.monogram,
      educationalReferences,
    },
    addedAt: now.toISOString(),
    unavailableAt: null,
  });
}

export function createSavedRelease(
  catalog: NormalizedCatalog,
  release: z.infer<typeof Release>,
  now = new Date(),
): SavedMusicItem {
  const artistNames = release.artistIds.flatMap((artistId) => {
    const artist = catalog.artists.find((candidate) => candidate.id === artistId);
    return artist ? [artist.name] : [];
  });
  if (!artistNames.length) throw new Error('Cannot save a release without its catalog artist.');
  return SavedMusicItem.parse({
    id: savedMusicItemId('release', release.id),
    entityType: 'release',
    kind: 'saved',
    catalogId: release.id,
    trackVersionId: null,
    source: { entityType: 'release', release, artistNames },
    addedAt: now.toISOString(),
    unavailableAt: null,
  });
}

export function createMusicCollection(name: string, artworkKey: MusicCollection['artworkKey'], now = new Date()) {
  const timestamp = now.toISOString();
  const suffix = `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return MusicCollection.parse({
    id: `collection:${suffix}`,
    name,
    artworkKey,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}

export function historicalTrackReferences(items: readonly SavedMusicItem[]): z.infer<typeof HistoricalTrackReference>[] {
  return items.flatMap((item) => {
    if (item.source.entityType !== 'track') return [];
    const snapshot = item.source;
    return [HistoricalTrackReference.parse({
      trackId: snapshot.track.id,
      trackVersionId: snapshot.version.id,
      title: snapshot.track.title,
      artistName: snapshot.artistName,
      source: snapshot.track.source,
      educationalReferences: snapshot.educationalReferences,
    })];
  });
}

export function normalizeMusicLibrary(input: unknown): MusicLibrarySnapshot {
  const raw = input && typeof input === 'object' ? input as Record<string, unknown> : {};
  const quarantine: QuarantinedMusicRecord[] = [];
  const parseRows = <T>(
    value: unknown,
    schema: z.ZodType<T>,
    recordType: QuarantinedMusicRecord['recordType'],
  ) => (Array.isArray(value) ? value : []).flatMap((row) => {
    const parsed = schema.safeParse(row);
    if (parsed.success) return [parsed.data];
    quarantine.push({ recordType, reason: parsed.error.issues[0]?.message ?? 'Invalid record', raw: row });
    return [];
  });

  const uniqueById = <T extends { id: string }>(
    rows: T[],
    recordType: QuarantinedMusicRecord['recordType'],
  ) => {
    const ids = new Set<string>();
    return rows.flatMap((row) => {
      if (!ids.has(row.id)) {
        ids.add(row.id);
        return [row];
      }
      quarantine.push({ recordType, reason: `Duplicate ${recordType}`, raw: row });
      return [];
    });
  };

  const savedItems = uniqueById(parseRows(raw.savedItems, SavedMusicItem, 'saved-item'), 'saved-item');
  const collections = uniqueById(parseRows(raw.collections, MusicCollection, 'collection'), 'collection');
  const rawCollectionItems = parseRows(raw.collectionItems, MusicCollectionItem, 'collection-item');
  const savedIds = new Set(savedItems.map((item) => item.id));
  const collectionIds = new Set(collections.map((collection) => collection.id));
  const pairKeys = new Set<string>();
  const collectionItems = rawCollectionItems
    .sort((a, b) => a.collectionId.localeCompare(b.collectionId) || a.position - b.position || a.addedAt.localeCompare(b.addedAt) || a.itemId.localeCompare(b.itemId))
    .flatMap((item) => {
      const pair = `${item.collectionId}|${item.itemId}`;
      if (!savedIds.has(item.itemId) || !collectionIds.has(item.collectionId) || pairKeys.has(pair)) {
        quarantine.push({
          recordType: 'collection-item',
          reason: pairKeys.has(pair) ? 'Duplicate collection item' : 'Collection item has a missing parent',
          raw: item,
        });
        return [];
      }
      pairKeys.add(pair);
      return [item];
    });

  const nextPosition = new Map<string, number>();
  const normalizedItems = collectionItems.map((item) => {
    const position = nextPosition.get(item.collectionId) ?? 0;
    nextPosition.set(item.collectionId, position + 1);
    return { ...item, position };
  });
  const existingQuarantine = parseRows(raw.quarantine, QuarantinedMusicRecord, 'collection-item');
  return MusicLibrarySnapshot.parse({
    schemaVersion: MUSIC_LIBRARY_SCHEMA_VERSION,
    savedItems,
    collections,
    collectionItems: normalizedItems,
    quarantine: [...existingQuarantine, ...quarantine],
  });
}
