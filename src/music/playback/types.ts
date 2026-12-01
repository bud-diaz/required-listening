import type { Lane } from '../../content';
import type { Provider } from '../../lib/links';

export type PlaybackProviderId = 'external-handoff' | 'mock';

export type PlaybackCapabilities = {
  embeddedPlayback: boolean;
  externalPlayback: boolean;
  pause: boolean;
  resume: boolean;
  seek: boolean;
  queue: boolean;
  shuffle: boolean;
  repeat: boolean;
  backgroundPlayback: boolean;
  offlinePlayback: boolean;
  observableProgress: boolean;
  observableCompletion: boolean;
};

export const NO_PLAYBACK_CAPABILITIES: PlaybackCapabilities = {
  embeddedPlayback: false,
  externalPlayback: false,
  pause: false,
  resume: false,
  seek: false,
  queue: false,
  shuffle: false,
  repeat: false,
  backgroundPlayback: false,
  offlinePlayback: false,
  observableProgress: false,
  observableCompletion: false,
};

export type PlaybackContext = {
  identityId: string;
  mode: 'local-family' | 'caregiver' | 'listener';
  childId?: string;
  lane: Lane;
  assignmentId?: string;
};

export type PlaybackQueueItem = {
  id: string;
  catalogTrackId: string;
  trackVersionId: string;
  display: { title: string; artist: string; monogram?: string };
  providerId: PlaybackProviderId;
  context: PlaybackContext;
  educationalRef?: { collectionId: string; lessonId: string };
  eligibilitySnapshotRevision: string;
  source: 'catalog' | 'development-fixture';
  destination?: { provider: Provider; url: string };
  mockDurationMs?: number;
};

export type ResolvedRecording = {
  providerId: PlaybackProviderId;
  catalogTrackId: string;
  trackVersionId: string;
  providerReference: string;
  display: PlaybackQueueItem['display'];
  resolvedAt: string;
  durationMs: number | null;
};

export type PlaybackFailure =
  | 'unsupported'
  | 'cancelled'
  | 'not-authorized'
  | 'subscription-required'
  | 'provider-app-missing'
  | 'no-network'
  | 'unavailable-in-market'
  | 'version-mismatch'
  | 'preview-required'
  | 'eligibility-changed'
  | 'interrupted'
  | 'provider-disconnected'
  | 'invalid-destination'
  | 'development-only'
  | 'unknown';

export type PlaybackResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: PlaybackFailure; retryable: boolean };

export type ProviderPlaybackEvent =
  | { type: 'buffering' }
  | { type: 'playing'; positionMs: number; durationMs: number }
  | { type: 'paused'; positionMs: number; durationMs: number }
  | { type: 'progress'; positionMs: number; durationMs: number }
  | { type: 'completed'; positionMs: number; durationMs: number }
  | { type: 'stopped' }
  | { type: 'error'; reason: PlaybackFailure };

export interface PlaybackProvider {
  readonly id: PlaybackProviderId;
  getCapabilities(): Promise<PlaybackCapabilities>;
  resolveTrack(item: PlaybackQueueItem, signal: AbortSignal): Promise<PlaybackResult<ResolvedRecording>>;
  play(recording: ResolvedRecording, signal: AbortSignal): Promise<PlaybackResult<void>>;
  pause(): Promise<PlaybackResult<void>>;
  resume(): Promise<PlaybackResult<void>>;
  seek(positionMs: number): Promise<PlaybackResult<void>>;
  stop(): Promise<PlaybackResult<void>>;
  subscribe(listener: (event: ProviderPlaybackEvent) => void): () => void;
  disconnect(): Promise<void>;
}

export type PlaybackEligibilityResult =
  | { eligible: true; revision: string }
  | { eligible: false; reason: PlaybackFailure; message: string };

export type PlaybackEligibilityEvaluator = (
  item: PlaybackQueueItem,
  context: PlaybackContext | null,
) => Promise<PlaybackEligibilityResult> | PlaybackEligibilityResult;

export function playbackContextKey(context: PlaybackContext | null) {
  if (!context) return 'none';
  return [
    context.identityId,
    context.mode,
    context.childId ?? '',
    context.lane,
    context.assignmentId ?? '',
  ].join('|');
}
