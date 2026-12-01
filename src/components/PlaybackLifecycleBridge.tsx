import { useEffect, useMemo } from 'react';
import { AppState } from 'react-native';
import { getRuntimePlaybackContext } from '../music/playback/runtime';
import { useConnectedFamilyStore } from '../stores/connected-family-store';
import { useFamilyStore } from '../stores/family-store';
import { usePlaybackStore } from '../stores/playback-store';

/** Keeps playback authorization aligned with identity, lane, installed packs, sync, and foreground. */
export function PlaybackLifecycleBridge() {
  const settings = useFamilyStore((state) => state.settings);
  const installedPacks = useFamilyStore((state) => state.installedPacks);
  const connectedMode = useConnectedFamilyStore((state) => state.mode);
  const familyId = useConnectedFamilyStore((state) => state.family?.id ?? null);
  const activeChildId = useConnectedFamilyStore((state) => state.activeChildId);
  const listenerChildId = useConnectedFamilyStore((state) => state.listenerChildId);
  const syncByChild = useConnectedFamilyStore((state) => state.syncByChild);
  const setContext = usePlaybackStore((state) => state.setContext);
  const revalidate = usePlaybackStore((state) => state.revalidate);
  const contextKey = useMemo(
    () => [settings?.onboardedAt, settings?.lane, connectedMode, familyId, activeChildId, listenerChildId].join('|'),
    [activeChildId, connectedMode, familyId, listenerChildId, settings?.lane, settings?.onboardedAt],
  );
  const catalogKey = useMemo(
    () => [
      settings?.providers.join(','),
      installedPacks.map((pack) => `${pack.manifest.packId}@${pack.manifest.version}`).join(','),
      JSON.stringify(syncByChild),
    ].join('|'),
    [installedPacks, settings?.providers, syncByChild],
  );

  useEffect(() => {
    setContext(getRuntimePlaybackContext());
  }, [contextKey, setContext]);

  useEffect(() => {
    void revalidate('catalog-change');
  }, [catalogKey, revalidate]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void revalidate('foreground');
    });
    return () => subscription.remove();
  }, [revalidate]);

  return null;
}
