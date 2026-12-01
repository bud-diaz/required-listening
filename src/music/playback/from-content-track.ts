import type { Track as SourceTrack } from '../../content/schemas';
import { trackIdForSource, trackVersionId, versionDescriptorForSource } from '../catalog/identity';
import type { NormalizedCatalog } from '../catalog/schemas';
import type { PlaybackContext, PlaybackQueueItem } from './types';

const DEVELOPMENT_MOCK_DURATION_MS = 180_000;

/**
 * Maps one lesson's content track to the same catalog identity the normalized adapter derives
 * for it, then wraps it as a development-only mock playback item — so a lesson exercises the
 * real single playback session with its real track/version identity instead of a placeholder.
 * Returns null when the track isn't in the current eligible catalog (draft review, wrong lane,
 * removed pack); callers then keep the existing provider-search action instead of claiming a
 * recording that isn't actually there.
 */
export function developmentMockItemForLessonTrack(params: {
  collectionId: string;
  unitId: string | null;
  track: SourceTrack;
  catalog: NormalizedCatalog;
  context: PlaybackContext;
  educationalRef: { collectionId: string; lessonId: string };
}): PlaybackQueueItem | null {
  const catalogTrackId = trackIdForSource(params.collectionId, params.unitId, params.track.id);
  const versionId = trackVersionId(catalogTrackId, versionDescriptorForSource(params.track));
  if (!params.catalog.trackVersions.some((version) => version.id === versionId)) return null;

  return {
    id: `lesson-mock:${params.educationalRef.collectionId}:${params.educationalRef.lessonId}:${versionId}`,
    catalogTrackId,
    trackVersionId: versionId,
    display: {
      title: params.track.title,
      artist: params.track.artist,
      monogram: params.track.artist.split(/\s+/).map((word) => word[0]).join('').slice(0, 2).toUpperCase(),
    },
    providerId: 'mock',
    context: params.context,
    educationalRef: params.educationalRef,
    eligibilitySnapshotRevision: 'development-fixture',
    source: 'development-fixture',
    mockDurationMs: DEVELOPMENT_MOCK_DURATION_MS,
  };
}
