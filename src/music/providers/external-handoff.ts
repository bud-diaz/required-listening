import { isAllowedExactDestination } from '../../lib/links';
import {
  NO_PLAYBACK_CAPABILITIES,
  type PlaybackCapabilities,
  type PlaybackProvider,
  type PlaybackQueueItem,
  type PlaybackResult,
  type ResolvedRecording,
} from '../playback';

const HANDOFF_CAPABILITIES: PlaybackCapabilities = {
  ...NO_PLAYBACK_CAPABILITIES,
  externalPlayback: true,
};

const unsupported = async (): Promise<PlaybackResult<void>> => ({
  ok: false,
  reason: 'unsupported',
  retryable: false,
});

/**
 * Production fallback. A successful call means only that the OS accepted the exact destination.
 * It never reports playback, transport state, elapsed time, duration, or completion.
 */
export function createExternalHandoffProvider(
  openUrl: (url: string) => Promise<unknown>,
  now: () => string = () => new Date().toISOString(),
): PlaybackProvider {
  let destination: string | null = null;

  return {
    id: 'external-handoff',
    async getCapabilities() {
      return HANDOFF_CAPABILITIES;
    },
    async resolveTrack(item: PlaybackQueueItem, signal: AbortSignal) {
      if (signal.aborted) return { ok: false, reason: 'cancelled', retryable: false };
      if (!item.destination || !isAllowedExactDestination(item.destination.url, item.destination.provider)) {
        return { ok: false, reason: 'invalid-destination', retryable: false };
      }
      destination = item.destination.url;
      const recording: ResolvedRecording = {
        providerId: 'external-handoff',
        catalogTrackId: item.catalogTrackId,
        trackVersionId: item.trackVersionId,
        providerReference: item.destination.url,
        display: item.display,
        resolvedAt: now(),
        durationMs: null,
      };
      return { ok: true, value: recording };
    },
    async play(_recording, signal) {
      if (signal.aborted) return { ok: false, reason: 'cancelled', retryable: false };
      if (!destination) return { ok: false, reason: 'invalid-destination', retryable: false };
      try {
        await openUrl(destination);
        return { ok: true, value: undefined };
      } catch {
        return { ok: false, reason: 'provider-app-missing', retryable: true };
      }
    },
    pause: unsupported,
    resume: unsupported,
    seek: async () => unsupported(),
    stop: unsupported,
    subscribe() {
      return () => undefined;
    },
    async disconnect() {
      destination = null;
    },
  };
}
