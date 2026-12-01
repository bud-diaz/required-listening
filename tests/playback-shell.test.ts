import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createExternalHandoffProvider } from '../src/music/providers/external-handoff';
import { createDeterministicMockProvider } from '../src/music/providers/mock';
import type {
  PlaybackContext,
  PlaybackEligibilityEvaluator,
  PlaybackQueueItem,
} from '../src/music/playback';
import { createPlaybackStore } from '../src/stores/playback-store';

const context: PlaybackContext = {
  identityId: 'local-family:fixture',
  mode: 'local-family',
  lane: 'full',
};

function item(id: string, overrides: Partial<PlaybackQueueItem> = {}): PlaybackQueueItem {
  return {
    id,
    catalogTrackId: `track:fixture:${id}`,
    trackVersionId: `version:fixture:${id}`,
    display: { title: `Fixture ${id}`, artist: 'Fixture Artist' },
    providerId: 'mock',
    context,
    eligibilitySnapshotRevision: 'fixture-1',
    source: 'development-fixture',
    mockDurationMs: 100,
    ...overrides,
  };
}

const allow: PlaybackEligibilityEvaluator = async (candidate, activeContext) => activeContext?.identityId === candidate.context.identityId
  ? { eligible: true, revision: 'eligible-1' }
  : { eligible: false, reason: 'eligibility-changed', message: 'Profile changed.' };

describe('provider truth boundaries', () => {
  it('rejects a changing search URL and launches only an exact allow-listed destination', async () => {
    const openUrl = vi.fn(async () => true);
    const provider = createExternalHandoffProvider(openUrl, () => '2026-11-30T12:00:00.000Z');
    const controller = new AbortController();
    const invalid = await provider.resolveTrack(item('bad', {
      providerId: 'external-handoff',
      source: 'catalog',
      destination: { provider: 'spotify', url: 'https://open.spotify.com/search/fixture' },
    }), controller.signal);
    expect(invalid).toEqual({ ok: false, reason: 'invalid-destination', retryable: false });

    const events = vi.fn();
    provider.subscribe(events);
    const resolved = await provider.resolveTrack(item('exact', {
      providerId: 'external-handoff',
      source: 'catalog',
      destination: { provider: 'spotify', url: 'https://open.spotify.com/track/abc123' },
    }), controller.signal);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(await provider.play(resolved.value, controller.signal)).toEqual({ ok: true, value: undefined });
    expect(openUrl).toHaveBeenCalledWith('https://open.spotify.com/track/abc123');
    expect(events).not.toHaveBeenCalled();
    expect(resolved.value.durationMs).toBeNull();
    expect((await provider.getCapabilities()).observableProgress).toBe(false);
    expect((await provider.getCapabilities()).observableCompletion).toBe(false);
  });

  it('cannot construct the deterministic mock when development/test access is disabled', () => {
    expect(() => createDeterministicMockProvider(false)).toThrow(/development\/test only/i);
  });
});

describe('single playback owner', () => {
  it('cancels a stale asynchronous play resolution before it can replace the newer session', async () => {
    let releaseFirst: (() => void) | undefined;
    const firstGate = new Promise<void>((resolveGate) => { releaseFirst = resolveGate; });
    const evaluator: PlaybackEligibilityEvaluator = async (candidate) => {
      if (candidate.id === 'first') await firstGate;
      return { eligible: true, revision: `eligible-${candidate.id}` };
    };
    const store = createPlaybackStore({
      providers: [createDeterministicMockProvider(true)],
      evaluateEligibility: evaluator,
    });
    store.getState().setContext(context);
    const first = store.getState().play(item('first'));
    const second = store.getState().play(item('second'));
    expect(await second).toBe(true);
    releaseFirst?.();
    expect(await first).toBe(false);
    expect(store.getState().activeItem?.id).toBe('second');
    expect(store.getState().status).toBe('playing');
  });

  it('revalidates the next exact item on automatic advance and stops at the first blocked item', async () => {
    const checks = new Map<string, number>();
    const evaluator: PlaybackEligibilityEvaluator = async (candidate) => {
      const count = (checks.get(candidate.id) ?? 0) + 1;
      checks.set(candidate.id, count);
      if (candidate.id === 'second' && count > 1) {
        return { eligible: false, reason: 'eligibility-changed', message: 'Assignment was revoked.' };
      }
      return { eligible: true, revision: `eligible-${candidate.id}-${count}` };
    };
    const store = createPlaybackStore({
      providers: [createDeterministicMockProvider(true)],
      evaluateEligibility: evaluator,
    });
    store.getState().setContext(context);
    expect(await store.getState().enqueue([item('first'), item('second'), item('third')])).toEqual({ added: 3, blocked: 0 });
    expect(await store.getState().playQueueIndex(0)).toBe(true);
    store.getState().advanceDevelopmentMock(100);
    await vi.waitFor(() => expect(store.getState().status).toBe('blocked'));
    expect(store.getState().queueIndex).toBe(1);
    expect(store.getState().activeItem?.id).toBe('second');
    expect(checks.get('second')).toBe(2);
    expect(checks.get('third')).toBe(1);
  });

  it('clears session and queue immediately when the active identity context changes', async () => {
    const store = createPlaybackStore({
      providers: [createDeterministicMockProvider(true)],
      evaluateEligibility: allow,
    });
    store.getState().setContext(context);
    expect(await store.getState().play(item('active'))).toBe(true);
    store.getState().setContext({ ...context, identityId: 'local-family:other' });
    expect(store.getState().status).toBe('idle');
    expect(store.getState().activeItem).toBeNull();
    expect(store.getState().queue).toEqual([]);
    expect(store.getState().positionMs).toBeNull();
  });

  it('keeps external handoff state free of fabricated transport and progress', async () => {
    const external = createExternalHandoffProvider(async () => true);
    const store = createPlaybackStore({ providers: [external], evaluateEligibility: allow });
    store.getState().setContext(context);
    const launched = await store.getState().play(item('external', {
      providerId: 'external-handoff',
      source: 'catalog',
      destination: { provider: 'youtube', url: 'https://www.youtube.com/watch?v=abc123' },
    }));
    expect(launched).toBe(true);
    expect(store.getState().status).toBe('external-handoff-launched');
    expect(store.getState().positionMs).toBeNull();
    expect(store.getState().durationMs).toBeNull();
    expect(store.getState().capabilities.pause).toBe(false);
    expect(store.getState().capabilities.seek).toBe(false);
  });
});

describe('Phase 3 navigation compatibility and listener isolation', () => {
  it('keeps canonical routes while exposing only four renamed local tabs', () => {
    const layout = readFileSync(resolve('src/app/(tabs)/_layout.tsx'), 'utf8');
    expect(layout).toContain('name="index" options={{ title: \'Listen\'');
    expect(layout).toContain('name="explore" options={{ title: \'Explore\'');
    expect(layout).toContain('name="crate" options={{ title: \'Crate\'');
    expect(layout).toContain('name="profile" options={{ title: \'Profile\'');
    expect(layout).toContain('name="units" options={{ href: null }}');
    expect(layout).toContain('name="about" options={{ href: null }}');
    for (const path of ['index.tsx', 'units.tsx', 'crate.tsx', 'about.tsx', 'explore.tsx', 'profile.tsx']) {
      expect(readFileSync(resolve(`src/app/(tabs)/${path}`), 'utf8').length).toBeGreaterThan(0);
    }
  });

  it('guards player routes in the local group and does not add them to the listener shell', () => {
    const root = readFileSync(resolve('src/app/_layout.tsx'), 'utf8');
    const listener = readFileSync(resolve('src/app/listener/(tabs)/_layout.tsx'), 'utf8');
    const protectedStart = root.indexOf('<Stack.Protected\n          guard={!!settings?.fieldManualCompletedAt');
    const protectedEnd = root.indexOf('</Stack.Protected>', protectedStart);
    const localGroup = root.slice(protectedStart, protectedEnd);
    expect(localGroup).toContain('name="player/index"');
    expect(localGroup).toContain('name="player/queue"');
    expect(listener).not.toContain('name="explore"');
    expect(listener).not.toContain('name="profile"');
    expect(listener).not.toContain('name="player');
  });

  it('places the mini-player in the tab-bar flow instead of an absolute overlay', () => {
    const layout = readFileSync(resolve('src/app/(tabs)/_layout.tsx'), 'utf8');
    expect(layout).toContain('<BottomTabBar {...props} />');
    expect(layout).not.toMatch(/miniPlayerWrap[^\n]*position:\s*['"]absolute/);
  });
});
