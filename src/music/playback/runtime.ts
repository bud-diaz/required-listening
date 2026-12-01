import { units } from '../../content';
import { isAllowedExactDestination } from '../../lib/links';
import { useConnectedFamilyStore } from '../../stores/connected-family-store';
import { useFamilyStore } from '../../stores/family-store';
import { buildNormalizedCatalog } from '../catalog';
import {
  playbackContextKey,
  type PlaybackContext,
  type PlaybackEligibilityEvaluator,
} from './types';

export const runtimeIsDevelopment = typeof __DEV__ !== 'undefined' && __DEV__;

export function getRuntimePlaybackContext(): PlaybackContext | null {
  const settings = useFamilyStore.getState().settings;
  const connected = useConnectedFamilyStore.getState();
  if (!settings || connected.mode === 'listener' || connected.mode === 'pending-listener' || connected.mode === 'revoked') {
    return null;
  }
  if (connected.mode === 'caregiver') {
    if (!connected.family) return null;
    return {
      identityId: `caregiver:${connected.family.id}`,
      mode: 'caregiver',
      childId: connected.activeChildId ?? undefined,
      lane: settings.lane,
    };
  }
  return {
    identityId: `local-family:${settings.onboardedAt}`,
    mode: 'local-family',
    lane: settings.lane,
  };
}

export const evaluateRuntimePlaybackEligibility: PlaybackEligibilityEvaluator = (item, context) => {
  const current = getRuntimePlaybackContext();
  if (!current || !context || playbackContextKey(current) !== playbackContextKey(context)) {
    return {
      eligible: false,
      reason: 'eligibility-changed',
      message: 'The active family profile changed. Choose this recording again.',
    };
  }
  if (current.mode === 'listener') {
    return {
      eligible: false,
      reason: 'not-authorized',
      message: 'Independent listener playback is not enabled.',
    };
  }
  if (item.source === 'development-fixture') {
    return runtimeIsDevelopment && item.providerId === 'mock'
      ? { eligible: true, revision: `development-fixture:${playbackContextKey(current)}` }
      : {
          eligible: false,
          reason: 'development-only',
          message: 'The deterministic playback fixture is available only in development.',
        };
  }

  const family = useFamilyStore.getState();
  const catalog = buildNormalizedCatalog({
    coreUnits: units,
    installedPacks: family.installedPacks,
    lane: current.lane,
    audience: current.mode,
  });
  const version = catalog.trackVersions.find((candidate) => candidate.id === item.trackVersionId);
  if (!version || version.trackId !== item.catalogTrackId) {
    return {
      eligible: false,
      reason: 'version-mismatch',
      message: 'This exact recording is no longer in the eligible catalog.',
    };
  }
  if (version.requiresCaregiverPreview) {
    return {
      eligible: false,
      reason: 'preview-required',
      message: 'A grown-up must preview the exact recording again before playback.',
    };
  }
  if (item.providerId !== 'external-handoff' || !item.destination) {
    return {
      eligible: false,
      reason: 'not-authorized',
      message: 'No approved production playback source is available for this recording.',
    };
  }
  const enabledProviders = family.settings?.providers ?? [];
  if (
    !enabledProviders.includes(item.destination.provider) ||
    !isAllowedExactDestination(item.destination.url, item.destination.provider)
  ) {
    return {
      eligible: false,
      reason: 'invalid-destination',
      message: 'The exact provider destination is missing or no longer approved.',
    };
  }
  return {
    eligible: true,
    revision: [
      playbackContextKey(current),
      item.trackVersionId,
      catalog.generatedFrom.installedPacks.map((pack) => `${pack.packId}@${pack.version}`).join(','),
      enabledProviders.join(','),
    ].join('|'),
  };
};
