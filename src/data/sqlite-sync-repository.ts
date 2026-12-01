import * as SQLite from 'expo-sqlite';
import { LessonAssignment } from '../domain/assignments';
import { CrateEntry, Reflection } from '../domain/crate';
import { SharedMusicCollection } from '../music/collections';
import type {
  ConnectedOutboxMutation,
  ConnectedSnapshot,
  ConnectedSyncCache,
} from './connected-sync-cache.types';

const DATABASE_VERSION = 2;
let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function database(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = (async () => {
      const db = await SQLite.openDatabaseAsync('connected-families.db');
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;
        CREATE TABLE IF NOT EXISTS connected_snapshots (
          child_id TEXT PRIMARY KEY NOT NULL,
          assignments_json TEXT NOT NULL,
          crate_json TEXT NOT NULL,
          reflections_json TEXT NOT NULL,
          sync_revision INTEGER NOT NULL DEFAULT 0,
          synced_at TEXT
        );
        CREATE TABLE IF NOT EXISTS connected_outbox (
          id TEXT PRIMARY KEY NOT NULL,
          child_id TEXT NOT NULL,
          kind TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          last_error TEXT
        );
        CREATE INDEX IF NOT EXISTS connected_outbox_child_created_idx
          ON connected_outbox (child_id, created_at, id);
      `);
      const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(connected_snapshots)');
      if (!columns.some((column) => column.name === 'shared_music_collections_json')) {
        await db.execAsync(
          `ALTER TABLE connected_snapshots ADD COLUMN shared_music_collections_json TEXT NOT NULL DEFAULT '[]';`
        );
      }
      await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION};`);
      return db;
    })();
  }
  return databasePromise;
}

type SnapshotRow = {
  child_id: string;
  assignments_json: string;
  crate_json: string;
  reflections_json: string;
  shared_music_collections_json: string;
  sync_revision: number;
  synced_at: string | null;
};

type OutboxRow = {
  id: string;
  child_id: string;
  kind: ConnectedOutboxMutation['kind'];
  payload_json: string;
  attempts: number;
  created_at: string;
  last_error: string | null;
};

function parseSnapshot(row: SnapshotRow): ConnectedSnapshot {
  return {
    childId: row.child_id,
    assignments: LessonAssignment.array().parse(JSON.parse(row.assignments_json)),
    crate: CrateEntry.array().parse(JSON.parse(row.crate_json)),
    reflections: Reflection.array().parse(JSON.parse(row.reflections_json)),
    sharedMusicCollections: SharedMusicCollection.array().parse(JSON.parse(row.shared_music_collections_json || '[]')),
    syncRevision: row.sync_revision,
    syncedAt: row.synced_at,
  };
}

export class SQLiteConnectedSyncCache implements ConnectedSyncCache {
  async loadSnapshot(childId: string): Promise<ConnectedSnapshot | null> {
    const db = await database();
    const row = await db.getFirstAsync<SnapshotRow>(
      'SELECT * FROM connected_snapshots WHERE child_id = ?',
      childId
    );
    return row ? parseSnapshot(row) : null;
  }

  async saveSnapshot(snapshot: ConnectedSnapshot): Promise<void> {
    const db = await database();
    await db.runAsync(
      `INSERT INTO connected_snapshots
        (child_id, assignments_json, crate_json, reflections_json, shared_music_collections_json, sync_revision, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(child_id) DO UPDATE SET
         assignments_json = excluded.assignments_json,
         crate_json = excluded.crate_json,
         reflections_json = excluded.reflections_json,
         shared_music_collections_json = excluded.shared_music_collections_json,
         sync_revision = excluded.sync_revision,
         synced_at = excluded.synced_at`,
      snapshot.childId,
      JSON.stringify(snapshot.assignments),
      JSON.stringify(snapshot.crate),
      JSON.stringify(snapshot.reflections),
      JSON.stringify(snapshot.sharedMusicCollections),
      snapshot.syncRevision,
      snapshot.syncedAt
    );
  }

  async enqueue(mutation: ConnectedOutboxMutation): Promise<void> {
    const db = await database();
    await db.runAsync(
      `INSERT OR IGNORE INTO connected_outbox
        (id, child_id, kind, payload_json, attempts, created_at, last_error)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      mutation.id,
      mutation.childId,
      mutation.kind,
      JSON.stringify(mutation.payload),
      mutation.attempts,
      mutation.createdAt,
      mutation.lastError
    );
  }

  async listOutbox(childId: string): Promise<ConnectedOutboxMutation[]> {
    const db = await database();
    const rows = await db.getAllAsync<OutboxRow>(
      'SELECT * FROM connected_outbox WHERE child_id = ? ORDER BY created_at, id',
      childId
    );
    return rows.map((row) => ({
      id: row.id,
      childId: row.child_id,
      kind: row.kind,
      payload: JSON.parse(row.payload_json) as Record<string, unknown>,
      attempts: row.attempts,
      createdAt: row.created_at,
      lastError: row.last_error,
    }));
  }

  async markSent(id: string): Promise<void> {
    const db = await database();
    await db.runAsync('DELETE FROM connected_outbox WHERE id = ?', id);
  }

  async markFailed(id: string, message: string): Promise<void> {
    const db = await database();
    await db.runAsync(
      'UPDATE connected_outbox SET attempts = attempts + 1, last_error = ? WHERE id = ?',
      message.slice(0, 500),
      id
    );
  }

  async clearChild(childId: string): Promise<void> {
    const db = await database();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM connected_outbox WHERE child_id = ?', childId);
      await db.runAsync('DELETE FROM connected_snapshots WHERE child_id = ?', childId);
    });
  }

  async clearAll(): Promise<void> {
    const db = await database();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM connected_outbox');
      await db.runAsync('DELETE FROM connected_snapshots');
    });
  }
}

export function createConnectedSyncCache(): ConnectedSyncCache {
  return new SQLiteConnectedSyncCache();
}

