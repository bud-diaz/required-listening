import type { SQLiteDatabase } from 'expo-sqlite';
import {
  CrateEntry,
  FinalProjectResponse,
  Reflection,
  Settings,
  UnitOverviewAcknowledgement,
  type FamilyExport,
} from '../domain/crate';
import { normalizeContentKey } from '../domain/content-ref';
import { InstalledPack, LessonPlanItem, normalizeLessonPlan } from '../domain/lesson-packs';
import {
  MUSIC_LIBRARY_SCHEMA_VERSION,
  MusicCollection,
  MusicCollectionItem,
  SavedMusicItem,
  normalizeMusicLibrary,
  type MusicLibrarySnapshot,
} from '../music/collections';
import type { FamilyRepository } from './FamilyRepository';

const SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS crate_entries (
  id TEXT PRIMARY KEY NOT NULL,
  added_at TEXT NOT NULL,
  json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reflections (
  id TEXT PRIMARY KEY NOT NULL,
  lesson_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS explored (lesson_id TEXT PRIMARY KEY NOT NULL, explored_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS unit_overview_acknowledgements (
  unit_id TEXT NOT NULL,
  section_id TEXT NOT NULL,
  acknowledged_at TEXT NOT NULL,
  json TEXT NOT NULL,
  PRIMARY KEY (unit_id, section_id)
);
CREATE TABLE IF NOT EXISTS project_responses (
  unit_id TEXT PRIMARY KEY NOT NULL,
  updated_at TEXT NOT NULL,
  json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS installed_packs (
  pack_id TEXT PRIMARY KEY NOT NULL,
  version INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS lesson_plan_items (
  id TEXT PRIMARY KEY NOT NULL,
  position INTEGER NOT NULL,
  collection_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  json TEXT NOT NULL
);
`;

const MUSIC_LIBRARY_SCHEMA = `
CREATE TABLE IF NOT EXISTS music_schema_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL,
  migration_state TEXT NOT NULL CHECK (migration_state IN ('migrating', 'complete')),
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS saved_music_items (
  id TEXT PRIMARY KEY NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('artist', 'track', 'release')),
  save_kind TEXT NOT NULL CHECK (save_kind IN ('liked', 'saved')),
  catalog_id TEXT NOT NULL,
  track_version_id TEXT,
  added_at TEXT NOT NULL,
  unavailable_at TEXT,
  json TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS saved_music_identity
  ON saved_music_items(entity_type, catalog_id, COALESCE(track_version_id, ''));
CREATE TABLE IF NOT EXISTS music_collections (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  artwork_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS music_collection_items (
  collection_id TEXT NOT NULL REFERENCES music_collections(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES saved_music_items(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  added_at TEXT NOT NULL,
  json TEXT NOT NULL,
  PRIMARY KEY (collection_id, item_id),
  UNIQUE (collection_id, position)
);
CREATE INDEX IF NOT EXISTS music_collection_items_order
  ON music_collection_items(collection_id, position);
`;

type JsonRow = { json: string };

/**
 * Expo SQLite storage for native builds. Rows hold validated JSON so the
 * schema can grow without a migration for every field; indexes cover lookups.
 */
export class SQLiteFamilyRepository implements FamilyRepository {
  private ready: Promise<void>;

  constructor(private readonly db: SQLiteDatabase) {
    this.ready = this.initialize();
  }

  private async initialize(): Promise<void> {
    await this.db.execAsync(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; ${SCHEMA}`);
    const meta = await this.db.getFirstAsync<{ version: number; migration_state: string }>(
      'SELECT version, migration_state FROM music_schema_meta WHERE id = 1'
    ).catch(() => null);
    if (meta?.version === MUSIC_LIBRARY_SCHEMA_VERSION && meta.migration_state === 'complete') return;
    if (meta && meta.version > MUSIC_LIBRARY_SCHEMA_VERSION) {
      throw new Error(
        `This music library was written by newer schema version ${meta.version}; ` +
        `this build only supports version ${MUSIC_LIBRARY_SCHEMA_VERSION}. Update the app before opening it.`
      );
    }

    await this.validateExistingFamilyData();
    await this.db.withTransactionAsync(async () => {
      await this.db.execAsync(MUSIC_LIBRARY_SCHEMA);
      const now = new Date().toISOString();
      await this.db.runAsync(
        `INSERT INTO music_schema_meta (id, version, migration_state, updated_at)
         VALUES (1, ?, 'migrating', ?)
         ON CONFLICT(id) DO UPDATE SET version = excluded.version,
           migration_state = excluded.migration_state, updated_at = excluded.updated_at`,
        MUSIC_LIBRARY_SCHEMA_VERSION,
        now
      );
      const invalidForeignKeys = await this.db.getAllAsync<{ table: string }>('PRAGMA foreign_key_check');
      if (invalidForeignKeys.length) throw new Error('Music library migration failed its foreign-key check.');
      await this.db.runAsync(
        `UPDATE music_schema_meta SET migration_state = 'complete', updated_at = ? WHERE id = 1`,
        new Date().toISOString()
      );
    });
  }

  private async validateExistingFamilyData(): Promise<void> {
    const validators: [string, { parse(value: unknown): unknown }][] = [
      ['settings', Settings],
      ['crate_entries', CrateEntry],
      ['reflections', Reflection],
      ['unit_overview_acknowledgements', UnitOverviewAcknowledgement],
      ['project_responses', FinalProjectResponse],
      ['installed_packs', InstalledPack],
      ['lesson_plan_items', LessonPlanItem],
    ];
    for (const [table, schema] of validators) {
      const rows = await this.db.getAllAsync<JsonRow>(`SELECT json FROM ${table}`);
      for (const row of rows) schema.parse(JSON.parse(row.json));
    }
  }

  async getSettings(): Promise<Settings | null> {
    await this.ready;
    const row = await this.db.getFirstAsync<JsonRow>('SELECT json FROM settings WHERE id = 1');
    return row ? Settings.parse(JSON.parse(row.json)) : null;
  }

  async saveSettings(settings: Settings): Promise<void> {
    await this.ready;
    await this.db.runAsync(
      'INSERT INTO settings (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json',
      JSON.stringify(Settings.parse(settings))
    );
  }

  async listCrate(): Promise<CrateEntry[]> {
    await this.ready;
    const rows = await this.db.getAllAsync<JsonRow>('SELECT json FROM crate_entries ORDER BY added_at');
    return rows.map((r) => CrateEntry.parse(JSON.parse(r.json)));
  }

  async addCrateEntry(entry: CrateEntry): Promise<void> {
    await this.ready;
    const valid = CrateEntry.parse(entry);
    await this.db.runAsync(
      'INSERT OR REPLACE INTO crate_entries (id, added_at, json) VALUES (?, ?, ?)',
      valid.id,
      valid.addedAt,
      JSON.stringify(valid)
    );
  }

  async removeCrateEntry(id: string): Promise<void> {
    await this.ready;
    await this.db.runAsync('DELETE FROM crate_entries WHERE id = ?', id);
  }

  async listReflections(): Promise<Reflection[]> {
    await this.ready;
    const rows = await this.db.getAllAsync<JsonRow>('SELECT json FROM reflections ORDER BY created_at');
    return rows.map((r) => Reflection.parse(JSON.parse(r.json)));
  }

  async addReflection(reflection: Reflection): Promise<void> {
    await this.ready;
    const valid = Reflection.parse(reflection);
    await this.db.runAsync(
      'INSERT OR REPLACE INTO reflections (id, lesson_id, created_at, json) VALUES (?, ?, ?, ?)',
      valid.id,
      valid.lessonId,
      valid.createdAt,
      JSON.stringify(valid)
    );
  }

  async removeReflection(id: string): Promise<void> {
    await this.ready;
    await this.db.runAsync('DELETE FROM reflections WHERE id = ?', id);
  }

  async listExplored(): Promise<string[]> {
    await this.ready;
    const rows = await this.db.getAllAsync<{ lesson_id: string }>('SELECT lesson_id FROM explored ORDER BY explored_at');
    return [...new Set(rows.map((r) => normalizeContentKey(r.lesson_id)))];
  }

  async setExplored(contentKey: string, explored: boolean): Promise<void> {
    await this.ready;
    const key = normalizeContentKey(contentKey);
    const legacyCoreId = key.startsWith('core-v1:') ? key.slice('core-v1:'.length) : key;
    if (explored) {
      await this.db.withTransactionAsync(async () => {
        if (legacyCoreId !== key) await this.db.runAsync('DELETE FROM explored WHERE lesson_id = ?', legacyCoreId);
        await this.db.runAsync(
          'INSERT OR IGNORE INTO explored (lesson_id, explored_at) VALUES (?, ?)',
          key,
          new Date().toISOString()
        );
      });
    } else {
      await this.db.runAsync('DELETE FROM explored WHERE lesson_id IN (?, ?)', key, legacyCoreId);
    }
  }

  async listUnitOverviewAcknowledgements(): Promise<UnitOverviewAcknowledgement[]> {
    await this.ready;
    const rows = await this.db.getAllAsync<JsonRow>(
      'SELECT json FROM unit_overview_acknowledgements ORDER BY acknowledged_at'
    );
    return rows.map((row) => UnitOverviewAcknowledgement.parse(JSON.parse(row.json)));
  }

  async addUnitOverviewAcknowledgement(acknowledgement: UnitOverviewAcknowledgement): Promise<void> {
    await this.ready;
    const valid = UnitOverviewAcknowledgement.parse(acknowledgement);
    await this.db.runAsync(
      'INSERT OR REPLACE INTO unit_overview_acknowledgements (unit_id, section_id, acknowledged_at, json) VALUES (?, ?, ?, ?)',
      valid.unitId,
      valid.section,
      valid.acknowledgedAt,
      JSON.stringify(valid)
    );
  }

  async listFinalProjectResponses(): Promise<FinalProjectResponse[]> {
    await this.ready;
    const rows = await this.db.getAllAsync<JsonRow>('SELECT json FROM project_responses ORDER BY updated_at');
    return rows.map((row) => FinalProjectResponse.parse(JSON.parse(row.json)));
  }

  async saveFinalProjectResponse(response: FinalProjectResponse): Promise<void> {
    await this.ready;
    const valid = FinalProjectResponse.parse(response);
    await this.db.runAsync(
      'INSERT OR REPLACE INTO project_responses (unit_id, updated_at, json) VALUES (?, ?, ?)',
      valid.unitId,
      valid.updatedAt,
      JSON.stringify(valid)
    );
  }

  async listInstalledPacks(): Promise<InstalledPack[]> {
    await this.ready;
    const rows = await this.db.getAllAsync<JsonRow>('SELECT json FROM installed_packs ORDER BY updated_at DESC');
    return rows.flatMap((row) => {
      const result = InstalledPack.safeParse(JSON.parse(row.json));
      return result.success ? [result.data] : [];
    });
  }

  async saveInstalledPack(pack: InstalledPack): Promise<void> {
    await this.ready;
    const valid = InstalledPack.parse(pack);
    await this.db.runAsync(
      'INSERT OR REPLACE INTO installed_packs (pack_id, version, updated_at, json) VALUES (?, ?, ?, ?)',
      valid.packId,
      valid.version,
      valid.updatedAt,
      JSON.stringify(valid)
    );
  }

  async removeInstalledPack(packId: string): Promise<void> {
    await this.ready;
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync('DELETE FROM installed_packs WHERE pack_id = ?', packId);
      await this.db.runAsync('DELETE FROM lesson_plan_items WHERE collection_id = ?', packId);
    });
  }

  async listLessonPlan(): Promise<LessonPlanItem[]> {
    await this.ready;
    const rows = await this.db.getAllAsync<JsonRow>('SELECT json FROM lesson_plan_items ORDER BY position');
    return normalizeLessonPlan(
      rows.flatMap((row) => {
        const result = LessonPlanItem.safeParse(JSON.parse(row.json));
        return result.success ? [result.data] : [];
      })
    );
  }

  async replaceLessonPlan(items: LessonPlanItem[]): Promise<void> {
    await this.ready;
    const valid = normalizeLessonPlan(items.map((item) => LessonPlanItem.parse(item)));
    await this.db.withTransactionAsync(async () => {
      await this.db.execAsync('DELETE FROM lesson_plan_items');
      for (const item of valid) {
        await this.db.runAsync(
          'INSERT INTO lesson_plan_items (id, position, collection_id, lesson_id, json) VALUES (?, ?, ?, ?, ?)',
          item.id,
          item.position,
          item.content.collectionId,
          item.content.lessonId,
          JSON.stringify(item)
        );
      }
    });
  }

  async getMusicLibrary(): Promise<MusicLibrarySnapshot> {
    await this.ready;
    const [savedRows, collectionRows, itemRows] = await Promise.all([
      this.db.getAllAsync<JsonRow>('SELECT json FROM saved_music_items ORDER BY added_at'),
      this.db.getAllAsync<JsonRow>('SELECT json FROM music_collections ORDER BY created_at'),
      this.db.getAllAsync<JsonRow>('SELECT json FROM music_collection_items ORDER BY collection_id, position'),
    ]);
    const parseJson = (row: JsonRow) => {
      try { return JSON.parse(row.json) as unknown; } catch { return row.json; }
    };
    return normalizeMusicLibrary({
      savedItems: savedRows.map(parseJson),
      collections: collectionRows.map(parseJson),
      collectionItems: itemRows.map(parseJson),
    });
  }

  async saveMusicItem(item: SavedMusicItem): Promise<void> {
    await this.ready;
    const valid = SavedMusicItem.parse(item);
    await this.db.runAsync(
      `INSERT INTO saved_music_items
       (id, entity_type, save_kind, catalog_id, track_version_id, added_at, unavailable_at, json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET entity_type = excluded.entity_type,
         save_kind = excluded.save_kind, catalog_id = excluded.catalog_id,
         track_version_id = excluded.track_version_id, unavailable_at = excluded.unavailable_at,
         json = excluded.json`,
      valid.id,
      valid.entityType,
      valid.kind,
      valid.catalogId,
      valid.trackVersionId,
      valid.addedAt,
      valid.unavailableAt,
      JSON.stringify(valid)
    );
  }

  async removeMusicItem(id: string, updatedCollections: MusicCollection[]): Promise<void> {
    await this.ready;
    const validCollections = updatedCollections.map((collection) => MusicCollection.parse(collection));
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync('DELETE FROM saved_music_items WHERE id = ?', id);
      for (const collection of validCollections) {
        await this.db.runAsync(
          `UPDATE music_collections SET name = ?, artwork_key = ?, updated_at = ?, json = ? WHERE id = ?`,
          collection.name,
          collection.artworkKey,
          collection.updatedAt,
          JSON.stringify(collection),
          collection.id,
        );
      }
    });
  }

  async saveMusicCollection(collection: MusicCollection): Promise<void> {
    await this.ready;
    const valid = MusicCollection.parse(collection);
    await this.db.runAsync(
      `INSERT INTO music_collections (id, name, artwork_key, created_at, updated_at, json)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, artwork_key = excluded.artwork_key,
         updated_at = excluded.updated_at, json = excluded.json`,
      valid.id,
      valid.name,
      valid.artworkKey,
      valid.createdAt,
      valid.updatedAt,
      JSON.stringify(valid)
    );
  }

  async removeMusicCollection(id: string): Promise<void> {
    await this.ready;
    await this.db.runAsync('DELETE FROM music_collections WHERE id = ?', id);
  }

  async replaceMusicCollectionItems(collection: MusicCollection, items: MusicCollectionItem[]): Promise<void> {
    await this.ready;
    const validCollection = MusicCollection.parse(collection);
    const valid = items.map((item, position) => MusicCollectionItem.parse({
      ...item,
      collectionId: validCollection.id,
      position,
    }));
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync('DELETE FROM music_collection_items WHERE collection_id = ?', validCollection.id);
      for (const item of valid) {
        await this.db.runAsync(
          `INSERT INTO music_collection_items (collection_id, item_id, position, added_at, json)
           VALUES (?, ?, ?, ?, ?)`,
          item.collectionId,
          item.itemId,
          item.position,
          item.addedAt,
          JSON.stringify(item)
        );
      }
      await this.db.runAsync(
        `UPDATE music_collections SET name = ?, artwork_key = ?, updated_at = ?, json = ? WHERE id = ?`,
        validCollection.name,
        validCollection.artworkKey,
        validCollection.updatedAt,
        JSON.stringify(validCollection),
        validCollection.id,
      );
    });
  }

  async exportAll(): Promise<FamilyExport> {
    const [
      settings,
      crate,
      reflections,
      explored,
      unitOverviewAcknowledgements,
      projectResponses,
      installedPacks,
      lessonPlan,
      musicLibrary,
    ] = await Promise.all([
      this.getSettings(),
      this.listCrate(),
      this.listReflections(),
      this.listExplored(),
      this.listUnitOverviewAcknowledgements(),
      this.listFinalProjectResponses(),
      this.listInstalledPacks(),
      this.listLessonPlan(),
      this.getMusicLibrary(),
    ]);
    return {
      exportedAt: new Date().toISOString(),
      settings,
      crate,
      reflections,
      explored,
      unitOverviewAcknowledgements,
      projectResponses,
      installedPacks,
      lessonPlan,
      musicLibrary,
    };
  }

  async deleteAll(): Promise<void> {
    await this.ready;
    await this.db.withTransactionAsync(async () => {
      await this.db.execAsync(
        'DELETE FROM settings; DELETE FROM crate_entries; DELETE FROM reflections; DELETE FROM explored; DELETE FROM unit_overview_acknowledgements; DELETE FROM project_responses; DELETE FROM installed_packs; DELETE FROM lesson_plan_items;'
      );
      await this.db.execAsync('DELETE FROM music_collection_items; DELETE FROM music_collections; DELETE FROM saved_music_items;');
    });
  }
}
