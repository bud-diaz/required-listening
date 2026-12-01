import { z } from 'zod';
import { ContentFlag, Lane, TrackType } from '../../content/schemas';
import { PROVIDERS } from '../../lib/links';

const entityId = (prefix: string) => z
  .string()
  .regex(new RegExp(`^${prefix}:[a-z0-9]+(?:[a-z0-9:-]*[a-z0-9])?$`));

export const ArtistId = entityId('artist');
export const ReleaseId = entityId('release');
export const CatalogTrackId = entityId('track');
export const TrackVersionId = entityId('version');
export const ProviderReferenceId = entityId('provider-ref');
export const EducationalReferenceId = entityId('educational-ref');

export const SourceIdentity = z.object({
  collectionId: z.string().min(1),
  unitId: z.string().min(1).nullable(),
  sourceTrackId: z.string().min(1).nullable(),
}).strict();
export type SourceIdentity = z.infer<typeof SourceIdentity>;

export const Artist = z.object({
  id: ArtistId,
  name: z.string().min(1),
  monogram: z.string().min(1).max(3).nullable(),
  identityBasis: z.enum(['core-unit', 'pack-section', 'track-credit']),
  displayCollisionKey: z.string().min(1),
  sources: z.array(SourceIdentity).min(1),
}).strict();
export type Artist = z.infer<typeof Artist>;

export const Release = z.object({
  id: ReleaseId,
  title: z.string().min(1),
  artistIds: z.array(ArtistId).min(1),
  releaseType: z.enum(['album', 'single', 'ep', 'mixtape', 'compilation', 'unknown']),
  releaseYear: z.number().int().min(1860).max(2200).nullable(),
  metadataStatus: z.enum(['verified', 'partial']),
  source: SourceIdentity,
}).strict();
export type Release = z.infer<typeof Release>;

export const CatalogTrack = z.object({
  id: CatalogTrackId,
  title: z.string().min(1),
  artistId: ArtistId,
  releaseId: ReleaseId.nullable(),
  selectionType: TrackType,
  displayCollisionKey: z.string().min(1),
  source: SourceIdentity,
}).strict();
export type CatalogTrack = z.infer<typeof CatalogTrack>;

export const VersionDescriptor = z.object({
  vocalStatus: z.enum(['unknown', 'clean', 'explicit', 'instrumental']),
  performance: z.enum(['unknown', 'studio', 'live']),
  mastering: z.enum(['unknown', 'original', 'remaster']),
  media: z.enum(['audio', 'video', 'collection']),
}).strict();
export type VersionDescriptor = z.infer<typeof VersionDescriptor>;

export const TrackVersion = z.object({
  id: TrackVersionId,
  trackId: CatalogTrackId,
  descriptor: VersionDescriptor,
  minLane: Lane,
  requiresCaregiverPreview: z.boolean(),
  contentFlags: z.array(ContentFlag),
  caregiverNote: z.string().min(1).nullable(),
  sourceNotes: z.string().min(1).nullable(),
}).strict().superRefine((version, ctx) => {
  if (version.requiresCaregiverPreview !== (version.descriptor.vocalStatus === 'unknown')) {
    ctx.addIssue({
      code: 'custom',
      path: ['requiresCaregiverPreview'],
      message: 'Only an unknown exact version uses the repeated caregiver-preview requirement.',
    });
  }
});
export type TrackVersion = z.infer<typeof TrackVersion>;

export const ProviderReference = z.object({
  id: ProviderReferenceId,
  trackVersionId: TrackVersionId,
  provider: z.enum(PROVIDERS),
  providerItemId: z.string().min(1),
  market: z.string().min(2).nullable(),
  resolvedAt: z.string().datetime(),
  provenance: z.enum(['caregiver-approved-exact', 'provider-resolution']),
  capabilities: z.object({
    playback: z.enum(['none', 'preview', 'full']),
    canSeek: z.boolean(),
    canQueue: z.boolean(),
    canBackground: z.boolean(),
  }).strict(),
}).strict();
export type ProviderReference = z.infer<typeof ProviderReference>;

export const EducationalRelationship = z.enum([
  'lesson-listen',
  'passed-down',
  'younger-listener',
  'final-project-early',
  'final-project-later',
]);
export type EducationalRelationship = z.infer<typeof EducationalRelationship>;

export const EducationalReference = z.object({
  id: EducationalReferenceId,
  trackVersionId: TrackVersionId,
  collectionId: z.string().min(1),
  unitId: z.string().min(1),
  lessonId: z.string().min(1).nullable(),
  relationship: EducationalRelationship,
  minLane: Lane,
}).strict().superRefine((reference, ctx) => {
  if (reference.relationship === 'lesson-listen' && !reference.lessonId) {
    ctx.addIssue({ code: 'custom', path: ['lessonId'], message: 'Lesson references need a lesson ID.' });
  }
  if (reference.relationship !== 'lesson-listen' && reference.lessonId) {
    ctx.addIssue({ code: 'custom', path: ['lessonId'], message: 'Unit-level references cannot claim a lesson.' });
  }
});
export type EducationalReference = z.infer<typeof EducationalReference>;

export const HistoricalTrackReference = z.object({
  trackId: CatalogTrackId,
  trackVersionId: TrackVersionId,
  title: z.string().min(1),
  artistName: z.string().min(1),
  source: SourceIdentity,
  educationalReferences: z.array(EducationalReference),
}).strict();
export type HistoricalTrackReference = z.infer<typeof HistoricalTrackReference>;

export const UnavailableCatalogItem = HistoricalTrackReference.extend({
  availability: z.literal('unavailable'),
  reason: z.enum(['source-removed', 'version-removed']),
}).strict();
export type UnavailableCatalogItem = z.infer<typeof UnavailableCatalogItem>;

export const NormalizedCatalog = z.object({
  schemaVersion: z.literal(1),
  generatedFrom: z.object({
    coreUnitIds: z.array(z.string().min(1)),
    installedPacks: z.array(z.object({ packId: z.string().min(1), version: z.number().int().positive() }).strict()),
  }).strict(),
  artists: z.array(Artist),
  releases: z.array(Release),
  tracks: z.array(CatalogTrack),
  trackVersions: z.array(TrackVersion),
  providerReferences: z.array(ProviderReference),
  educationalReferences: z.array(EducationalReference),
  unavailableItems: z.array(UnavailableCatalogItem),
}).strict().superRefine((catalog, ctx) => {
  const unique = <T extends { id: string }>(items: T[], path: string) => {
    if (new Set(items.map((item) => item.id)).size !== items.length) {
      ctx.addIssue({ code: 'custom', path: [path], message: `${path} IDs must be unique.` });
    }
  };
  unique(catalog.artists, 'artists');
  unique(catalog.releases, 'releases');
  unique(catalog.tracks, 'tracks');
  unique(catalog.trackVersions, 'trackVersions');
  unique(catalog.providerReferences, 'providerReferences');
  unique(catalog.educationalReferences, 'educationalReferences');

  const artistIds = new Set(catalog.artists.map((item) => item.id));
  const releaseIds = new Set(catalog.releases.map((item) => item.id));
  const trackIds = new Set(catalog.tracks.map((item) => item.id));
  const versionIds = new Set(catalog.trackVersions.map((item) => item.id));
  catalog.releases.forEach((release, index) => release.artistIds.forEach((artistId) => {
    if (!artistIds.has(artistId)) ctx.addIssue({ code: 'custom', path: ['releases', index, 'artistIds'], message: `Unknown artist: ${artistId}` });
  }));
  catalog.tracks.forEach((track, index) => {
    if (!artistIds.has(track.artistId)) ctx.addIssue({ code: 'custom', path: ['tracks', index, 'artistId'], message: `Unknown artist: ${track.artistId}` });
    if (track.releaseId && !releaseIds.has(track.releaseId)) ctx.addIssue({ code: 'custom', path: ['tracks', index, 'releaseId'], message: `Unknown release: ${track.releaseId}` });
  });
  catalog.trackVersions.forEach((version, index) => {
    if (!trackIds.has(version.trackId)) ctx.addIssue({ code: 'custom', path: ['trackVersions', index, 'trackId'], message: `Unknown track: ${version.trackId}` });
  });
  catalog.providerReferences.forEach((reference, index) => {
    if (!versionIds.has(reference.trackVersionId)) ctx.addIssue({ code: 'custom', path: ['providerReferences', index, 'trackVersionId'], message: `Unknown version: ${reference.trackVersionId}` });
  });
  catalog.educationalReferences.forEach((reference, index) => {
    if (!versionIds.has(reference.trackVersionId)) ctx.addIssue({ code: 'custom', path: ['educationalReferences', index, 'trackVersionId'], message: `Unknown version: ${reference.trackVersionId}` });
  });
});
export type NormalizedCatalog = z.infer<typeof NormalizedCatalog>;
