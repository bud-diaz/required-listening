import {
  NO_PLAYBACK_CAPABILITIES,
  type PlaybackCapabilities,
  type PlaybackProvider,
  type PlaybackQueueItem,
  type PlaybackResult,
  type ProviderPlaybackEvent,
  type ResolvedRecording,
} from '../playback';

const MOCK_CAPABILITIES: PlaybackCapabilities = {
  ...NO_PLAYBACK_CAPABILITIES,
  embeddedPlayback: true,
  pause: true,
  resume: true,
  seek: true,
  queue: true,
  observableProgress: true,
  observableCompletion: true,
};

export type DeterministicMockProvider = PlaybackProvider & {
  advanceVirtualTime(ms: number): void;
};

/** A no-audio, deterministic provider for development and unit tests only. */
export function createDeterministicMockProvider(
  enabled: boolean,
  now: () => string = () => '2000-01-01T00:00:00.000Z',
): DeterministicMockProvider {
  if (!enabled) throw new Error('The deterministic playback mock is development/test only.');

  const listeners = new Set<(event: ProviderPlaybackEvent) => void>();
  let recording: ResolvedRecording | null = null;
  let positionMs = 0;
  let playing = false;
  const emit = (event: ProviderPlaybackEvent) => listeners.forEach((listener) => listener(event));
  const unsupported = async (): Promise<PlaybackResult<void>> => ({
    ok: false,
    reason: 'unsupported',
    retryable: false,
  });

  return {
    id: 'mock',
    async getCapabilities() {
      return MOCK_CAPABILITIES;
    },
    async resolveTrack(item: PlaybackQueueItem, signal: AbortSignal) {
      if (signal.aborted) return { ok: false, reason: 'cancelled', retryable: false };
      if (item.source !== 'development-fixture') {
        return { ok: false, reason: 'development-only', retryable: false };
      }
      recording = {
        providerId: 'mock',
        catalogTrackId: item.catalogTrackId,
        trackVersionId: item.trackVersionId,
        providerReference: `development-mock:${item.trackVersionId}`,
        display: item.display,
        resolvedAt: now(),
        durationMs: item.mockDurationMs ?? 180_000,
      };
      positionMs = 0;
      playing = false;
      return { ok: true, value: recording };
    },
    async play(nextRecording, signal) {
      if (signal.aborted) return { ok: false, reason: 'cancelled', retryable: false };
      recording = nextRecording;
      positionMs = 0;
      playing = true;
      emit({ type: 'buffering' });
      emit({ type: 'playing', positionMs, durationMs: recording.durationMs ?? 0 });
      return { ok: true, value: undefined };
    },
    async pause() {
      if (!recording || !playing) return unsupported();
      playing = false;
      emit({ type: 'paused', positionMs, durationMs: recording.durationMs ?? 0 });
      return { ok: true, value: undefined };
    },
    async resume() {
      if (!recording || playing) return unsupported();
      playing = true;
      emit({ type: 'playing', positionMs, durationMs: recording.durationMs ?? 0 });
      return { ok: true, value: undefined };
    },
    async seek(nextPositionMs) {
      if (!recording) return unsupported();
      const durationMs = recording.durationMs ?? 0;
      positionMs = Math.max(0, Math.min(nextPositionMs, durationMs));
      emit({ type: 'progress', positionMs, durationMs });
      return { ok: true, value: undefined };
    },
    async stop() {
      if (!recording) return { ok: true, value: undefined };
      playing = false;
      emit({ type: 'stopped' });
      return { ok: true, value: undefined };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async disconnect() {
      recording = null;
      playing = false;
      positionMs = 0;
      listeners.clear();
    },
    advanceVirtualTime(ms) {
      if (!recording || !playing || ms <= 0) return;
      const durationMs = recording.durationMs ?? 0;
      positionMs = Math.min(durationMs, positionMs + ms);
      if (positionMs >= durationMs) {
        playing = false;
        emit({ type: 'completed', positionMs, durationMs });
      } else {
        emit({ type: 'progress', positionMs, durationMs });
      }
    },
  };
}
