import type { Track as SourceTrack } from '../../content/schemas';
import type { VersionDescriptor } from './schemas';

export function normalizeDisplayIdentity(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('en-US')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function displayCollisionKey(artistName: string, title: string) {
  return `${normalizeDisplayIdentity(artistName)}::${normalizeDisplayIdentity(title)}`;
}

export function trackIdForSource(collectionId: string, unitId: string | null, sourceTrackId: string) {
  return unitId
    ? `track:${collectionId}:${unitId}:${sourceTrackId}` as const
    : `track:${collectionId}:${sourceTrackId}` as const;
}

export function artistIdForCoreUnit(unitId: string) {
  return `artist:core:${unitId}` as const;
}

export function artistIdForPackSection(packId: string, unitId: string) {
  return `artist:pack:${packId}:${unitId}` as const;
}

export function artistIdForTrackCredit(collectionId: string, unitId: string | null, sourceTrackId: string) {
  return unitId
    ? `artist:credit:${collectionId}:${unitId}:${sourceTrackId}` as const
    : `artist:credit:${collectionId}:${sourceTrackId}` as const;
}

export function versionDescriptorForSource(track: SourceTrack): VersionDescriptor {
  const vocalStatus: VersionDescriptor['vocalStatus'] =
    track.type === 'instrumental' || track.cleanVersionStatus === 'instrumental'
      ? 'instrumental'
      : track.cleanVersionStatus === 'verified-clean'
        ? 'clean'
        : track.cleanVersionStatus === 'explicit'
          ? 'explicit'
          : 'unknown';
  return {
    vocalStatus,
    // The curriculum currently has no structured live/remaster fields. Never infer them from titles.
    performance: 'unknown',
    mastering: 'unknown',
    media: track.type === 'video' ? 'video' : track.type === 'album' || track.type === 'mixtape' ? 'collection' : 'audio',
  };
}

export function trackVersionId(trackId: string, descriptor: VersionDescriptor) {
  const sourceId = trackId.replace(/^track:/, '');
  return `version:${sourceId}:${descriptor.vocalStatus}:${descriptor.performance}:${descriptor.mastering}:${descriptor.media}` as const;
}

export function educationalReferenceId(parts: {
  collectionId: string;
  unitId: string;
  lessonId: string | null;
  sourceTrackId: string;
  relationship: string;
}) {
  return `educational-ref:${parts.collectionId}:${parts.unitId}:${parts.lessonId ?? 'unit'}:${parts.sourceTrackId}:${parts.relationship}` as const;
}
