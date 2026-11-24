import type {
  ConnectedOutboxMutation,
  ConnectedSnapshot,
  ConnectedSyncCache,
} from './connected-sync-cache.types';

/** Browser previews intentionally keep connected caches in memory; native devices use SQLite. */
class MemoryConnectedSyncCache implements ConnectedSyncCache {
  private snapshots = new Map<string, ConnectedSnapshot>();
  private outbox = new Map<string, ConnectedOutboxMutation>();

  async loadSnapshot(childId: string) { return this.snapshots.get(childId) ?? null; }
  async saveSnapshot(snapshot: ConnectedSnapshot) { this.snapshots.set(snapshot.childId, snapshot); }
  async enqueue(mutation: ConnectedOutboxMutation) { if (!this.outbox.has(mutation.id)) this.outbox.set(mutation.id, mutation); }
  async listOutbox(childId: string) {
    return [...this.outbox.values()]
      .filter((item) => item.childId === childId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  }
  async markSent(id: string) { this.outbox.delete(id); }
  async markFailed(id: string, message: string) {
    const item = this.outbox.get(id);
    if (item) this.outbox.set(id, { ...item, attempts: item.attempts + 1, lastError: message.slice(0, 500) });
  }
  async clearChild(childId: string) {
    this.snapshots.delete(childId);
    for (const [id, item] of this.outbox) if (item.childId === childId) this.outbox.delete(id);
  }
  async clearAll() { this.snapshots.clear(); this.outbox.clear(); }
}

export function createConnectedSyncCache(): ConnectedSyncCache {
  return new MemoryConnectedSyncCache();
}

