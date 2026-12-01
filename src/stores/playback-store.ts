import { create } from 'zustand';
import { createExternalHandoffProvider, createDeterministicMockProvider } from '../music/providers';
import {
  NO_PLAYBACK_CAPABILITIES,
  playbackContextKey,
  type PlaybackCapabilities,
  type PlaybackContext,
  type PlaybackEligibilityEvaluator,
  type PlaybackFailure,
  type PlaybackProvider,
  type PlaybackProviderId,
  type PlaybackQueueItem,
  type ProviderPlaybackEvent,
  type ResolvedRecording,
} from '../music/playback';
import {
  evaluateRuntimePlaybackEligibility,
  runtimeIsDevelopment,
} from '../music/playback/runtime';

export type PlaybackStatus =
  | 'idle'
  | 'resolving'
  | 'buffering'
  | 'playing'
  | 'paused'
  | 'completed'
  | 'stopped'
  | 'external-handoff-launched'
  | 'blocked'
  | 'error';

export type PlaybackState = {
  revision: number;
  context: PlaybackContext | null;
  status: PlaybackStatus;
  queue: PlaybackQueueItem[];
  queueIndex: number | null;
  activeItem: PlaybackQueueItem | null;
  activeRecording: ResolvedRecording | null;
  providerId: PlaybackProviderId | null;
  capabilities: PlaybackCapabilities;
  positionMs: number | null;
  durationMs: number | null;
  blockedReason: PlaybackFailure | null;
  message: string | null;

  setContext(context: PlaybackContext | null): void;
  play(item: PlaybackQueueItem): Promise<boolean>;
  playQueueIndex(index: number): Promise<boolean>;
  enqueue(items: readonly PlaybackQueueItem[]): Promise<{ added: number; blocked: number }>;
  removeFromQueue(id: string): void;
  clear(): void;
  pause(): Promise<void>;
  resume(): Promise<void>;
  seek(positionMs: number): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
  revalidate(reason: 'foreground' | 'catalog-change' | 'identity-change' | 'manual'): Promise<void>;
  advanceDevelopmentMock(ms: number): void;
};

type PlaybackDependencies = {
  providers: readonly PlaybackProvider[];
  evaluateEligibility: PlaybackEligibilityEvaluator;
};

const SESSION_EMPTY = {
  status: 'idle' as const,
  queueIndex: null,
  activeItem: null,
  activeRecording: null,
  providerId: null,
  capabilities: NO_PLAYBACK_CAPABILITIES,
  positionMs: null,
  durationMs: null,
  blockedReason: null,
  message: null,
};

export function createPlaybackStore({ providers, evaluateEligibility }: PlaybackDependencies) {
  const providerById = new Map(providers.map((provider) => [provider.id, provider]));
  let controller: AbortController | null = null;
  let unsubscribe: (() => void) | null = null;

  return create<PlaybackState>()((set, get) => {
    const beginRevision = () => {
      controller?.abort();
      controller = new AbortController();
      unsubscribe?.();
      unsubscribe = null;
      const revision = get().revision + 1;
      set({ revision });
      return { revision, signal: controller.signal };
    };

    const isCurrent = (revision: number) => get().revision === revision;

    const stopProvider = (
      providerId: PlaybackProviderId | null,
      disconnect = true,
      cleanupRevision = get().revision,
    ) => {
      if (!providerId) return;
      const provider = providerById.get(providerId);
      if (!provider) return;
      void provider.stop().finally(() => {
        if (disconnect && get().revision === cleanupRevision) return provider.disconnect();
        return undefined;
      });
    };

    const startAtIndex = async (index: number, queueOverride?: PlaybackQueueItem[]): Promise<boolean> => {
      const queue = queueOverride ?? get().queue;
      const item = queue[index];
      if (!item) return false;
      const previousProviderId = get().providerId;
      const { revision, signal } = beginRevision();
      stopProvider(previousProviderId, previousProviderId !== item.providerId);
      set({
        queue,
        queueIndex: index,
        activeItem: item,
        activeRecording: null,
        providerId: item.providerId,
        status: 'resolving',
        capabilities: NO_PLAYBACK_CAPABILITIES,
        positionMs: null,
        durationMs: null,
        blockedReason: null,
        message: null,
      });

      const eligibility = await evaluateEligibility(item, get().context);
      if (!isCurrent(revision)) return false;
      if (!eligibility.eligible) {
        set({
          status: 'blocked',
          blockedReason: eligibility.reason,
          message: eligibility.message,
          capabilities: NO_PLAYBACK_CAPABILITIES,
          positionMs: null,
          durationMs: null,
        });
        return false;
      }

      const eligibleItem = { ...item, eligibilitySnapshotRevision: eligibility.revision };
      const eligibleQueue = [...queue];
      eligibleQueue[index] = eligibleItem;
      set({ queue: eligibleQueue, activeItem: eligibleItem });

      const provider = providerById.get(eligibleItem.providerId);
      if (!provider) {
        set({ status: 'error', blockedReason: 'unsupported', message: 'This playback source is unavailable.' });
        return false;
      }
      const [capabilities, resolved] = await Promise.all([
        provider.getCapabilities(),
        provider.resolveTrack(eligibleItem, signal),
      ]);
      if (!isCurrent(revision)) return false;
      if (!resolved.ok) {
        set({
          status: resolved.reason === 'preview-required' || resolved.reason === 'eligibility-changed' ? 'blocked' : 'error',
          blockedReason: resolved.reason,
          message: `Playback could not start (${resolved.reason}).`,
          capabilities: NO_PLAYBACK_CAPABILITIES,
        });
        return false;
      }

      const handleProviderEvent = (event: ProviderPlaybackEvent) => {
        if (!isCurrent(revision)) return;
        switch (event.type) {
          case 'buffering':
            set({ status: 'buffering' });
            break;
          case 'playing':
            set({ status: 'playing', positionMs: event.positionMs, durationMs: event.durationMs });
            break;
          case 'paused':
            set({ status: 'paused', positionMs: event.positionMs, durationMs: event.durationMs });
            break;
          case 'progress':
            set({ positionMs: event.positionMs, durationMs: event.durationMs });
            break;
          case 'completed':
            set({ status: 'completed', positionMs: event.positionMs, durationMs: event.durationMs });
            if (index + 1 < get().queue.length) void startAtIndex(index + 1);
            break;
          case 'stopped':
            set({ status: 'stopped', positionMs: null, durationMs: null });
            break;
          case 'error':
            set({ status: 'error', blockedReason: event.reason, message: `Playback stopped (${event.reason}).` });
            break;
        }
      };
      unsubscribe = provider.subscribe(handleProviderEvent);
      set({
        activeRecording: resolved.value,
        capabilities,
        status: 'buffering',
      });
      const played = await provider.play(resolved.value, signal);
      if (!isCurrent(revision)) return false;
      if (!played.ok) {
        set({
          status: 'error',
          blockedReason: played.reason,
          message: `Playback could not start (${played.reason}).`,
          capabilities: NO_PLAYBACK_CAPABILITIES,
        });
        return false;
      }
      if (eligibleItem.providerId === 'external-handoff') {
        set({
          status: 'external-handoff-launched',
          capabilities,
          positionMs: null,
          durationMs: null,
          message: 'Opened in another music app. Listening state is not visible here.',
        });
      }
      return true;
    };

    return {
      revision: 0,
      context: null,
      queue: [],
      ...SESSION_EMPTY,

      setContext(context) {
        if (playbackContextKey(context) === playbackContextKey(get().context)) {
          set({ context });
          return;
        }
        const providerId = get().providerId;
        beginRevision();
        stopProvider(providerId);
        set({ context, queue: [], ...SESSION_EMPTY });
      },

      async play(item) {
        return startAtIndex(0, [item]);
      },

      async playQueueIndex(index) {
        return startAtIndex(index);
      },

      async enqueue(items) {
        let added = 0;
        let blocked = 0;
        const accepted: PlaybackQueueItem[] = [];
        for (const item of items) {
          const result = await evaluateEligibility(item, get().context);
          if (result.eligible) {
            accepted.push({ ...item, eligibilitySnapshotRevision: result.revision });
            added += 1;
          } else {
            blocked += 1;
          }
        }
        if (accepted.length) set({ queue: [...get().queue, ...accepted] });
        return { added, blocked };
      },

      removeFromQueue(id) {
        const state = get();
        const nextQueue = state.queue.filter((item) => item.id !== id);
        if (state.activeItem?.id === id) {
          const providerId = state.providerId;
          beginRevision();
          stopProvider(providerId);
          set({ queue: nextQueue, ...SESSION_EMPTY });
          return;
        }
        const activeIndex = state.activeItem
          ? nextQueue.findIndex((item) => item.id === state.activeItem?.id)
          : -1;
        set({ queue: nextQueue, queueIndex: activeIndex >= 0 ? activeIndex : null });
      },

      clear() {
        const providerId = get().providerId;
        beginRevision();
        stopProvider(providerId);
        set({ queue: [], ...SESSION_EMPTY });
      },

      async pause() {
        const state = get();
        if (!state.capabilities.pause || !state.providerId) return;
        await providerById.get(state.providerId)?.pause();
      },

      async resume() {
        const state = get();
        if (!state.capabilities.resume || !state.providerId) return;
        await providerById.get(state.providerId)?.resume();
      },

      async seek(positionMs) {
        const state = get();
        if (!state.capabilities.seek || !state.providerId) return;
        await providerById.get(state.providerId)?.seek(positionMs);
      },

      async next() {
        const state = get();
        if (state.queueIndex === null || state.queueIndex + 1 >= state.queue.length) return;
        await startAtIndex(state.queueIndex + 1);
      },

      async previous() {
        const state = get();
        if (state.queueIndex === null || state.queueIndex <= 0) return;
        await startAtIndex(state.queueIndex - 1);
      },

      async revalidate() {
        const state = get();
        const revision = state.revision;
        const results = await Promise.all(state.queue.map(async (item) => ({
          item,
          result: await evaluateEligibility(item, state.context),
        })));
        if (get().revision !== revision) return;
        const queue = results
          .filter((entry) => entry.result.eligible)
          .map((entry) => ({
            ...entry.item,
            eligibilitySnapshotRevision: entry.result.eligible
              ? entry.result.revision
              : entry.item.eligibilitySnapshotRevision,
          }));
        const activeStillEligible = !state.activeItem || queue.some((item) => item.id === state.activeItem?.id);
        if (!activeStillEligible) {
          const providerId = state.providerId;
          beginRevision();
          stopProvider(providerId);
          set({ queue, ...SESSION_EMPTY });
          return;
        }
        const queueIndex = state.activeItem
          ? queue.findIndex((item) => item.id === state.activeItem?.id)
          : null;
        set({ queue, queueIndex: typeof queueIndex === 'number' && queueIndex >= 0 ? queueIndex : null });
      },

      advanceDevelopmentMock(ms) {
        const provider = providerById.get('mock');
        if (provider && 'advanceVirtualTime' in provider) {
          (provider as ReturnType<typeof createDeterministicMockProvider>).advanceVirtualTime(ms);
        }
      },
    };
  });
}

const productionProviders: PlaybackProvider[] = [
  createExternalHandoffProvider(async (url) => {
    const Linking = await import('expo-linking');
    return Linking.openURL(url);
  }),
];
if (runtimeIsDevelopment) productionProviders.push(createDeterministicMockProvider(true));

/** The one non-persistent playback owner for the running application. */
export const usePlaybackStore = createPlaybackStore({
  providers: productionProviders,
  evaluateEligibility: evaluateRuntimePlaybackEligibility,
});
