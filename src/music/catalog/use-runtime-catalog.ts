import { useMemo } from 'react';
import { useFamilyStore } from '../../stores/family-store';
import { useMusicLibraryStore } from '../../stores/music-library-store';
import { historicalTrackReferences } from '../collections';
import { buildRuntimeCatalog } from './adapter';

/**
 * Rebuild the read-only catalog from the current family context. The adapter is
 * the single eligibility boundary for every Phase 4/5 browse surface.
 */
export function useRuntimeMusicCatalog() {
  const lane = useFamilyStore((state) => state.settings!.lane);
  const installedPacks = useFamilyStore((state) => state.installedPacks);
  const savedItems = useMusicLibraryStore((state) => state.savedItems);

  return useMemo(
    () => buildRuntimeCatalog({
      lane,
      installedPacks,
      audience: 'local-family',
      historicalReferences: historicalTrackReferences(savedItems),
    }),
    [installedPacks, lane, savedItems],
  );
}
