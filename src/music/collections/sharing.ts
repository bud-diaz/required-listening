import { z } from 'zod';
import type { MusicCollectionItem, SavedMusicItem } from './schemas';

/**
 * A flat display snapshot synced to a connected child's listener device — never the full local
 * `SavedMusicItem` (no addedAt/unavailableAt bookkeeping, no re-derivable educationalReferences).
 */
export const SharedMusicItemSnapshot = z.object({
  entityType: z.enum(['artist', 'track', 'release']),
  catalogId: z.string().min(1),
  trackVersionId: z.string().nullable(),
  title: z.string().min(1),
  artist: z.string(),
  monogram: z.string().nullable(),
}).strict();
export type SharedMusicItemSnapshot = z.infer<typeof SharedMusicItemSnapshot>;

/** A caregiver-shared collection as read from the server (by either the caregiver or the listener). */
export const SharedMusicCollection = z.object({
  id: z.string().min(1),
  childId: z.string().min(1),
  name: z.string().min(1),
  artworkKey: z.enum(['signal', 'grid', 'sun', 'waves']),
  items: z.array(SharedMusicItemSnapshot),
  revision: z.number().int().min(0),
  updatedAt: z.string(),
  createdAt: z.string(),
}).strict();
export type SharedMusicCollection = z.infer<typeof SharedMusicCollection>;

export function sharedMusicItemSnapshot(item: SavedMusicItem): SharedMusicItemSnapshot {
  if (item.source.entityType === 'track') {
    return SharedMusicItemSnapshot.parse({
      entityType: 'track',
      catalogId: item.catalogId,
      trackVersionId: item.trackVersionId,
      title: item.source.track.title,
      artist: item.source.artistName,
      monogram: item.source.artistMonogram,
    });
  }
  if (item.source.entityType === 'artist') {
    return SharedMusicItemSnapshot.parse({
      entityType: 'artist',
      catalogId: item.catalogId,
      trackVersionId: null,
      title: item.source.artist.name,
      artist: '',
      monogram: item.source.artist.monogram,
    });
  }
  return SharedMusicItemSnapshot.parse({
    entityType: 'release',
    catalogId: item.catalogId,
    trackVersionId: null,
    title: item.source.release.title,
    artist: item.source.artistNames.join(', '),
    monogram: null,
  });
}

/** Builds the ordered item-snapshot payload a collection's current membership would sync as. */
export function sharedMusicCollectionItems(
  collectionId: string,
  collectionItems: readonly MusicCollectionItem[],
  savedItems: readonly SavedMusicItem[],
): SharedMusicItemSnapshot[] {
  return collectionItems
    .filter((entry) => entry.collectionId === collectionId)
    .sort((a, b) => a.position - b.position)
    .flatMap((entry) => {
      const item = savedItems.find((candidate) => candidate.id === entry.itemId);
      return item ? [sharedMusicItemSnapshot(item)] : [];
    });
}
