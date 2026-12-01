import type { LessonAssignment } from '../domain/assignments';
import type { CrateEntry, Reflection } from '../domain/crate';
import type { SharedMusicCollection } from '../music/collections';
import type {
  OperationalEventType,
  OperationalOutcome,
  OperationalReasonCode,
} from '../domain/operational-monitoring';

export type ConnectedSnapshot = {
  childId: string;
  assignments: LessonAssignment[];
  crate: CrateEntry[];
  reflections: Reflection[];
  /** Caregiver-shared collections visible to this child; empty when sharing is off or none exist. */
  sharedMusicCollections: SharedMusicCollection[];
  syncRevision: number;
  syncedAt: string | null;
};

export type ConnectedOutboxMutation = {
  id: string;
  childId: string;
  kind: 'complete-assignment' | 'add-crate-entry' | 'add-reflection' | 'record-progress' | 'operational-event';
  payload: Record<string, unknown>;
  attempts: number;
  createdAt: string;
  lastError: string | null;
};

export interface ConnectedSyncCache {
  loadSnapshot(childId: string): Promise<ConnectedSnapshot | null>;
  saveSnapshot(snapshot: ConnectedSnapshot): Promise<void>;
  enqueue(mutation: ConnectedOutboxMutation): Promise<void>;
  listOutbox(childId: string): Promise<ConnectedOutboxMutation[]>;
  markSent(id: string): Promise<void>;
  markFailed(id: string, message: string): Promise<void>;
  clearChild(childId: string): Promise<void>;
  clearAll(): Promise<void>;
}

export type OperationalEventPayload = {
  eventType: OperationalEventType;
  outcome: OperationalOutcome;
  reasonCode: OperationalReasonCode;
  platform: string;
  appVersion: string;
};
