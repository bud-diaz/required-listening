import type {
  CrateEntry,
  FamilyExport,
  FinalProjectResponse,
  Reflection,
  Settings,
  UnitOverviewAcknowledgement,
} from '../domain/crate';
import { normalizeContentKey } from '../domain/content-ref';
import { InstalledPack, LessonPlanItem, normalizeLessonPlan } from '../domain/lesson-packs';
import {
  MusicCollection,
  MusicCollectionItem,
  SavedMusicItem,
  emptyMusicLibrary,
  normalizeMusicLibrary,
  type MusicLibrarySnapshot,
} from '../music/collections';
import type { FamilyRepository } from './FamilyRepository';

type Snapshot = Omit<FamilyExport, 'exportedAt'>;

const empty = (): Snapshot => ({
  settings: null,
  crate: [],
  reflections: [],
  explored: [],
  unitOverviewAcknowledgements: [],
  projectResponses: [],
  installedPacks: [],
  lessonPlan: [],
  musicLibrary: emptyMusicLibrary(),
});

export interface SnapshotStorage {
  read(): string | null;
  write(value: string): void;
  clear(): void;
}

/** In-memory storage, used by tests. */
export function memoryStorage(): SnapshotStorage {
  let value: string | null = null;
  return {
    read: () => value,
    write: (v) => {
      value = v;
    },
    clear: () => {
      value = null;
    },
  };
}

/** Browser localStorage, used by the web preview. Failures fall back to memory. */
export function localStorageStorage(key = 'required-listening.family.v1'): SnapshotStorage {
  const fallback = memoryStorage();
  const ls = (): Storage | null => {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
      return null;
    }
  };
  return {
    read: () => {
      try {
        return ls()?.getItem(key) ?? fallback.read();
      } catch {
        return fallback.read();
      }
    },
    write: (v) => {
      fallback.write(v);
      try {
        ls()?.setItem(key, v);
      } catch {
        /* storage blocked: keep the in-memory copy */
      }
    },
    clear: () => {
      fallback.clear();
      try {
        ls()?.removeItem(key);
      } catch {
        /* ignore */
      }
    },
  };
}

/** A repository that stores the whole family record as one JSON document. */
export class SnapshotRepository implements FamilyRepository {
  constructor(private readonly storage: SnapshotStorage) {}

  private load(): Snapshot {
    const raw = this.storage.read();
    if (!raw) return empty();
    try {
      const parsed = { ...empty(), ...(JSON.parse(raw) as Partial<Snapshot>) };
      return {
        ...parsed,
        explored: [...new Set(parsed.explored.map(normalizeContentKey))],
        installedPacks: parsed.installedPacks.flatMap((pack) => {
          const result = InstalledPack.safeParse(pack);
          return result.success ? [result.data] : [];
        }),
        lessonPlan: normalizeLessonPlan(
          parsed.lessonPlan.flatMap((item) => {
            const result = LessonPlanItem.safeParse(item);
            return result.success ? [result.data] : [];
          })
        ),
        musicLibrary: normalizeMusicLibrary(parsed.musicLibrary),
      };
    } catch {
      return empty();
    }
  }

  private update(fn: (s: Snapshot) => Snapshot): void {
    this.storage.write(JSON.stringify(fn(this.load())));
  }

  async getSettings(): Promise<Settings | null> {
    return this.load().settings;
  }
  async saveSettings(settings: Settings): Promise<void> {
    this.update((s) => ({ ...s, settings }));
  }

  async listCrate(): Promise<CrateEntry[]> {
    return this.load().crate;
  }
  async addCrateEntry(entry: CrateEntry): Promise<void> {
    this.update((s) => ({ ...s, crate: [...s.crate.filter((e) => e.id !== entry.id), entry] }));
  }
  async removeCrateEntry(id: string): Promise<void> {
    this.update((s) => ({ ...s, crate: s.crate.filter((e) => e.id !== id) }));
  }

  async listReflections(): Promise<Reflection[]> {
    return this.load().reflections;
  }
  async addReflection(reflection: Reflection): Promise<void> {
    this.update((s) => ({ ...s, reflections: [...s.reflections, reflection] }));
  }
  async removeReflection(id: string): Promise<void> {
    this.update((s) => ({ ...s, reflections: s.reflections.filter((r) => r.id !== id) }));
  }

  async listExplored(): Promise<string[]> {
    return this.load().explored;
  }
  async setExplored(contentKey: string, explored: boolean): Promise<void> {
    this.update((s) => {
      const key = normalizeContentKey(contentKey);
      const rest = s.explored.filter((id) => normalizeContentKey(id) !== key);
      return { ...s, explored: explored ? [...rest, key] : rest };
    });
  }

  async listUnitOverviewAcknowledgements(): Promise<UnitOverviewAcknowledgement[]> {
    return this.load().unitOverviewAcknowledgements;
  }
  async addUnitOverviewAcknowledgement(acknowledgement: UnitOverviewAcknowledgement): Promise<void> {
    this.update((s) => ({
      ...s,
      unitOverviewAcknowledgements: [
        ...s.unitOverviewAcknowledgements.filter(
          (item) => item.unitId !== acknowledgement.unitId || item.section !== acknowledgement.section
        ),
        acknowledgement,
      ],
    }));
  }

  async listFinalProjectResponses(): Promise<FinalProjectResponse[]> {
    return this.load().projectResponses;
  }
  async saveFinalProjectResponse(response: FinalProjectResponse): Promise<void> {
    this.update((s) => ({
      ...s,
      projectResponses: [...s.projectResponses.filter((item) => item.unitId !== response.unitId), response],
    }));
  }

  async listInstalledPacks(): Promise<InstalledPack[]> {
    return this.load().installedPacks;
  }
  async saveInstalledPack(pack: InstalledPack): Promise<void> {
    const valid = InstalledPack.parse(pack);
    this.update((s) => ({
      ...s,
      installedPacks: [...s.installedPacks.filter((item) => item.packId !== valid.packId), valid],
    }));
  }
  async removeInstalledPack(packId: string): Promise<void> {
    this.update((s) => ({
      ...s,
      installedPacks: s.installedPacks.filter((item) => item.packId !== packId),
      lessonPlan: normalizeLessonPlan(s.lessonPlan.filter((item) => item.content.collectionId !== packId)),
    }));
  }

  async listLessonPlan(): Promise<LessonPlanItem[]> {
    return this.load().lessonPlan;
  }
  async replaceLessonPlan(items: LessonPlanItem[]): Promise<void> {
    const valid = normalizeLessonPlan(items.map((item) => LessonPlanItem.parse(item)));
    this.update((s) => ({ ...s, lessonPlan: valid }));
  }

  async getMusicLibrary(): Promise<MusicLibrarySnapshot> {
    return this.load().musicLibrary;
  }
  async saveMusicItem(item: SavedMusicItem): Promise<void> {
    const valid = SavedMusicItem.parse(item);
    this.update((snapshot) => ({
      ...snapshot,
      musicLibrary: normalizeMusicLibrary({
        ...snapshot.musicLibrary,
        savedItems: [
          ...snapshot.musicLibrary.savedItems.filter((candidate) => candidate.id !== valid.id),
          valid,
        ],
      }),
    }));
  }
  async removeMusicItem(id: string, updatedCollections: MusicCollection[]): Promise<void> {
    const validCollections = updatedCollections.map((collection) => MusicCollection.parse(collection));
    const updatedIds = new Set(validCollections.map((collection) => collection.id));
    this.update((snapshot) => ({
      ...snapshot,
      musicLibrary: normalizeMusicLibrary({
        ...snapshot.musicLibrary,
        savedItems: snapshot.musicLibrary.savedItems.filter((item) => item.id !== id),
        collections: [
          ...snapshot.musicLibrary.collections.filter((collection) => !updatedIds.has(collection.id)),
          ...validCollections,
        ],
        collectionItems: snapshot.musicLibrary.collectionItems.filter((item) => item.itemId !== id),
      }),
    }));
  }
  async saveMusicCollection(collection: MusicCollection): Promise<void> {
    const valid = MusicCollection.parse(collection);
    this.update((snapshot) => ({
      ...snapshot,
      musicLibrary: normalizeMusicLibrary({
        ...snapshot.musicLibrary,
        collections: [
          ...snapshot.musicLibrary.collections.filter((candidate) => candidate.id !== valid.id),
          valid,
        ],
      }),
    }));
  }
  async removeMusicCollection(id: string): Promise<void> {
    this.update((snapshot) => ({
      ...snapshot,
      musicLibrary: normalizeMusicLibrary({
        ...snapshot.musicLibrary,
        collections: snapshot.musicLibrary.collections.filter((collection) => collection.id !== id),
        collectionItems: snapshot.musicLibrary.collectionItems.filter((item) => item.collectionId !== id),
      }),
    }));
  }
  async replaceMusicCollectionItems(collection: MusicCollection, items: MusicCollectionItem[]): Promise<void> {
    const validCollection = MusicCollection.parse(collection);
    const valid = items.map((item, position) => MusicCollectionItem.parse({
      ...item,
      collectionId: validCollection.id,
      position,
    }));
    this.update((snapshot) => ({
      ...snapshot,
      musicLibrary: normalizeMusicLibrary({
        ...snapshot.musicLibrary,
        collections: [
          ...snapshot.musicLibrary.collections.filter((item) => item.id !== validCollection.id),
          validCollection,
        ],
        collectionItems: [
          ...snapshot.musicLibrary.collectionItems.filter((item) => item.collectionId !== validCollection.id),
          ...valid,
        ],
      }),
    }));
  }

  async exportAll(): Promise<FamilyExport> {
    return { exportedAt: new Date().toISOString(), ...this.load() };
  }
  async deleteAll(): Promise<void> {
    this.storage.clear();
  }
}
