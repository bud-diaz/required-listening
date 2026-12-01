import { create } from 'zustand';
import type { FamilyRepository } from '../data/FamilyRepository';
import {
  MusicCollection,
  MusicCollectionItem,
  SavedMusicItem,
  createMusicCollection,
  emptyMusicLibrary,
  type MusicLibrarySnapshot,
  type QuarantinedMusicRecord,
} from '../music/collections';

type Status = 'idle' | 'loading' | 'ready' | 'error';

export type MusicLibraryState = {
  status: Status;
  error?: string;
  savedItems: SavedMusicItem[];
  collections: MusicCollection[];
  collectionItems: MusicCollectionItem[];
  quarantine: QuarantinedMusicRecord[];

  init(repository: FamilyRepository): Promise<void>;
  saveItem(item: SavedMusicItem): Promise<void>;
  removeItem(id: string): Promise<void>;
  createCollection(name: string, artworkKey?: MusicCollection['artworkKey']): Promise<MusicCollection>;
  renameCollection(id: string, name: string): Promise<void>;
  setCollectionArtwork(id: string, artworkKey: MusicCollection['artworkKey']): Promise<void>;
  removeCollection(id: string): Promise<void>;
  addItemToCollection(collectionId: string, itemId: string): Promise<boolean>;
  removeItemFromCollection(collectionId: string, itemId: string): Promise<void>;
  moveCollectionItem(collectionId: string, itemId: string, direction: -1 | 1): Promise<void>;
};

let repository: FamilyRepository | null = null;
const requireRepository = () => {
  if (!repository) throw new Error('Music library used before init().');
  return repository;
};

const fromSnapshot = (snapshot: MusicLibrarySnapshot) => ({
  savedItems: snapshot.savedItems,
  collections: snapshot.collections,
  collectionItems: snapshot.collectionItems,
  quarantine: snapshot.quarantine,
});

function orderedCollectionItems(items: readonly MusicCollectionItem[], collectionId: string) {
  return items
    .filter((item) => item.collectionId === collectionId)
    .sort((a, b) => a.position - b.position)
    .map((item, position) => ({ ...item, position }));
}

function withUpdatedAt(collection: MusicCollection, now = new Date()) {
  return MusicCollection.parse({ ...collection, updatedAt: now.toISOString() });
}

export const useMusicLibraryStore = create<MusicLibraryState>()((set, get) => ({
  status: 'idle',
  ...fromSnapshot(emptyMusicLibrary()),

  async init(nextRepository) {
    repository = nextRepository;
    set({ status: 'loading', error: undefined });
    try {
      const snapshot = await nextRepository.getMusicLibrary();
      set({ status: 'ready', ...fromSnapshot(snapshot) });
    } catch (error) {
      set({ status: 'error', error: error instanceof Error ? error.message : String(error) });
    }
  },

  async saveItem(item) {
    const valid = SavedMusicItem.parse(item);
    await requireRepository().saveMusicItem(valid);
    set({ savedItems: [...get().savedItems.filter((candidate) => candidate.id !== valid.id), valid] });
  },

  async removeItem(id) {
    const affectedIds = new Set(
      get().collectionItems.filter((item) => item.itemId === id).map((item) => item.collectionId),
    );
    const updatedCollections = get().collections.map((collection) =>
      affectedIds.has(collection.id) ? withUpdatedAt(collection) : collection
    );
    await requireRepository().removeMusicItem(
      id,
      updatedCollections.filter((collection) => affectedIds.has(collection.id)),
    );
    set({
      savedItems: get().savedItems.filter((item) => item.id !== id),
      collections: updatedCollections,
      collectionItems: get().collectionItems.filter((item) => item.itemId !== id),
    });
  },

  async createCollection(name, artworkKey = 'signal') {
    const collection = createMusicCollection(name, artworkKey);
    await requireRepository().saveMusicCollection(collection);
    set({ collections: [...get().collections, collection] });
    return collection;
  },

  async renameCollection(id, name) {
    const current = get().collections.find((collection) => collection.id === id);
    if (!current) return;
    const next = MusicCollection.parse({ ...current, name, updatedAt: new Date().toISOString() });
    await requireRepository().saveMusicCollection(next);
    set({ collections: get().collections.map((collection) => collection.id === id ? next : collection) });
  },

  async setCollectionArtwork(id, artworkKey) {
    const current = get().collections.find((collection) => collection.id === id);
    if (!current) return;
    const next = MusicCollection.parse({ ...current, artworkKey, updatedAt: new Date().toISOString() });
    await requireRepository().saveMusicCollection(next);
    set({ collections: get().collections.map((collection) => collection.id === id ? next : collection) });
  },

  async removeCollection(id) {
    await requireRepository().removeMusicCollection(id);
    set({
      collections: get().collections.filter((collection) => collection.id !== id),
      collectionItems: get().collectionItems.filter((item) => item.collectionId !== id),
    });
  },

  async addItemToCollection(collectionId, itemId) {
    if (!get().savedItems.some((item) => item.id === itemId)) return false;
    const collection = get().collections.find((item) => item.id === collectionId);
    if (!collection) return false;
    const current = orderedCollectionItems(get().collectionItems, collectionId);
    if (current.some((item) => item.itemId === itemId)) return false;
    const next = [
      ...current,
      MusicCollectionItem.parse({
        collectionId,
        itemId,
        position: current.length,
        addedAt: new Date().toISOString(),
      }),
    ];
    const updatedCollection = withUpdatedAt(collection);
    await requireRepository().replaceMusicCollectionItems(updatedCollection, next);
    set({
      collections: get().collections.map((item) => item.id === collectionId ? updatedCollection : item),
      collectionItems: [
        ...get().collectionItems.filter((item) => item.collectionId !== collectionId),
        ...next,
      ],
    });
    return true;
  },

  async removeItemFromCollection(collectionId, itemId) {
    const collection = get().collections.find((item) => item.id === collectionId);
    if (!collection || !get().collectionItems.some(
      (item) => item.collectionId === collectionId && item.itemId === itemId
    )) return;
    const next = orderedCollectionItems(
      get().collectionItems.filter((item) => item.itemId !== itemId),
      collectionId,
    );
    const updatedCollection = withUpdatedAt(collection);
    await requireRepository().replaceMusicCollectionItems(updatedCollection, next);
    set({
      collections: get().collections.map((item) => item.id === collectionId ? updatedCollection : item),
      collectionItems: [
        ...get().collectionItems.filter((item) => item.collectionId !== collectionId),
        ...next,
      ],
    });
  },

  async moveCollectionItem(collectionId, itemId, direction) {
    const collection = get().collections.find((item) => item.id === collectionId);
    if (!collection) return;
    const next = orderedCollectionItems(get().collectionItems, collectionId);
    const index = next.findIndex((item) => item.itemId === itemId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    const normalized = next.map((item, position) => ({ ...item, position }));
    const updatedCollection = withUpdatedAt(collection);
    await requireRepository().replaceMusicCollectionItems(updatedCollection, normalized);
    set({
      collections: get().collections.map((item) => item.id === collectionId ? updatedCollection : item),
      collectionItems: [
        ...get().collectionItems.filter((item) => item.collectionId !== collectionId),
        ...normalized,
      ],
    });
  },
}));

export function resetMusicLibraryStore() {
  useMusicLibraryStore.setState({ status: 'ready', error: undefined, ...fromSnapshot(emptyMusicLibrary()) });
}
