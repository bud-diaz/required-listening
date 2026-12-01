import { units as seededUnits, type Lane, type Track as SourceTrack, type Unit } from '../../content';
import { LANES, type Review } from '../../content/schemas';
import { CORE_COLLECTION_ID, contentKey } from '../../domain/content-ref';
import type { InstalledPack, LessonPack, PackSection } from '../../domain/lesson-packs';
import {
  evaluateCatalogSourceEligibility,
  listenerMayBrowseTrack,
  type CatalogAudience,
} from '../eligibility/catalog-eligibility';
import {
  artistIdForCoreUnit,
  artistIdForPackSection,
  artistIdForTrackCredit,
  displayCollisionKey,
  educationalReferenceId,
  normalizeDisplayIdentity,
  trackIdForSource,
  trackVersionId,
  versionDescriptorForSource,
} from './identity';
import {
  Artist,
  CatalogTrack,
  EducationalReference,
  HistoricalTrackReference,
  NormalizedCatalog,
  TrackVersion,
  UnavailableCatalogItem,
  type Artist as ArtistType,
  type CatalogTrack as CatalogTrackType,
  type EducationalReference as EducationalReferenceType,
  type EducationalRelationship,
  type HistoricalTrackReference as HistoricalTrackReferenceType,
  type NormalizedCatalog as NormalizedCatalogType,
  type SourceIdentity,
  type TrackVersion as TrackVersionType,
  type UnavailableCatalogItem as UnavailableCatalogItemType,
} from './schemas';

export type BuildCatalogInput = {
  coreUnits: readonly Unit[];
  installedPacks: readonly InstalledPack[];
  lane: Lane;
  audience?: CatalogAudience;
  /** Active/completed assignment keys already authorized by Connected Families. */
  visibleAssignmentContentKeys?: ReadonlySet<string>;
  /** Optional durable labels supplied by a future library; Phase 2 never persists them. */
  historicalReferences?: readonly HistoricalTrackReferenceType[];
};

type ArtistSeed = Omit<ArtistType, 'sources'> & { sources: SourceIdentity[] };

type CatalogAccumulator = {
  artists: Map<string, ArtistSeed>;
  tracks: Map<string, CatalogTrackType>;
  versions: Map<string, TrackVersionType>;
  educationalReferences: Map<string, EducationalReferenceType>;
};

function laneMax(a: Lane, b: Lane): Lane {
  return LANES[Math.max(LANES.indexOf(a), LANES.indexOf(b))];
}

function addArtist(accumulator: CatalogAccumulator, artist: ArtistSeed) {
  const existing = accumulator.artists.get(artist.id);
  if (!existing) {
    accumulator.artists.set(artist.id, artist);
    return;
  }
  const sourceKeys = new Set(existing.sources.map((source) => JSON.stringify(source)));
  for (const source of artist.sources) {
    if (!sourceKeys.has(JSON.stringify(source))) existing.sources.push(source);
  }
}

function addEducationalReference(
  accumulator: CatalogAccumulator,
  input: {
    trackVersionId: string;
    collectionId: string;
    unitId: string;
    lessonId: string | null;
    sourceTrackId: string;
    relationship: EducationalRelationship;
    minLane: Lane;
  },
) {
  const reference = EducationalReference.parse({
    id: educationalReferenceId(input),
    trackVersionId: input.trackVersionId,
    collectionId: input.collectionId,
    unitId: input.unitId,
    lessonId: input.lessonId,
    relationship: input.relationship,
    minLane: input.minLane,
  });
  accumulator.educationalReferences.set(reference.id, reference);
}

function addSourceTrack(
  accumulator: CatalogAccumulator,
  input: {
    collectionId: string;
    unitId: string | null;
    track: SourceTrack;
    primaryArtist: { id: string; name: string; monogram: string; basis: 'core-unit' | 'pack-section' } | null;
    lane: Lane;
    review: Review;
    developmentOnly: boolean;
  },
) {
  const eligibility = evaluateCatalogSourceEligibility({
    sourceInstalled: true,
    developmentOnly: input.developmentOnly,
    review: input.review,
    familyLane: input.lane,
    minLane: input.track.minLane,
  });
  if (!eligibility.eligible) return null;

  const source: SourceIdentity = {
    collectionId: input.collectionId,
    unitId: input.unitId,
    sourceTrackId: input.track.id,
  };
  const primaryMatches = input.primaryArtist &&
    normalizeDisplayIdentity(input.primaryArtist.name) === normalizeDisplayIdentity(input.track.artist);
  const artistId = primaryMatches
    ? input.primaryArtist!.id
    : artistIdForTrackCredit(input.collectionId, input.collectionId === CORE_COLLECTION_ID ? input.unitId : null, input.track.id);
  const artistName = primaryMatches ? input.primaryArtist!.name : input.track.artist;
  addArtist(accumulator, Artist.parse({
    id: artistId,
    name: artistName,
    monogram: primaryMatches ? input.primaryArtist!.monogram : null,
    identityBasis: primaryMatches ? input.primaryArtist!.basis : 'track-credit',
    displayCollisionKey: normalizeDisplayIdentity(artistName),
    sources: [source],
  }));

  const trackId = trackIdForSource(input.collectionId, input.unitId, input.track.id);
  const track = CatalogTrack.parse({
    id: trackId,
    title: input.track.title,
    artistId,
    releaseId: null,
    selectionType: input.track.type,
    displayCollisionKey: displayCollisionKey(input.track.artist, input.track.title),
    source,
  });
  const descriptor = versionDescriptorForSource(input.track);
  const version = TrackVersion.parse({
    id: trackVersionId(track.id, descriptor),
    trackId: track.id,
    descriptor,
    minLane: input.track.minLane,
    requiresCaregiverPreview: input.track.requiresCaregiverPreview,
    contentFlags: input.track.contentFlags,
    caregiverNote: input.track.caregiverNote ?? null,
    sourceNotes: input.track.sourceNotes ?? null,
  });
  accumulator.tracks.set(track.id, track);
  accumulator.versions.set(version.id, version);
  return version;
}

function addCoreUnit(accumulator: CatalogAccumulator, unit: Unit, lane: Lane) {
  const sourceEligibility = evaluateCatalogSourceEligibility({
    sourceInstalled: true,
    developmentOnly: false,
    review: unit.review,
    familyLane: lane,
    minLane: 'younger',
  });
  if (!sourceEligibility.eligible) return false;

  for (const track of unit.tracks) {
    const version = addSourceTrack(accumulator, {
      collectionId: CORE_COLLECTION_ID,
      unitId: unit.id,
      track,
      primaryArtist: {
        id: artistIdForCoreUnit(unit.id),
        name: unit.displayName,
        monogram: unit.monogram,
        basis: 'core-unit',
      },
      lane,
      review: unit.review,
      developmentOnly: false,
    });
    if (!version) continue;
    for (const lesson of unit.lessons) {
      if (!lesson.listen.includes(track.id) || LANES.indexOf(lesson.minLane) > LANES.indexOf(lane)) continue;
      addEducationalReference(accumulator, {
        trackVersionId: version.id,
        collectionId: CORE_COLLECTION_ID,
        unitId: unit.id,
        lessonId: lesson.id,
        sourceTrackId: track.id,
        relationship: 'lesson-listen',
        minLane: laneMax(track.minLane, lesson.minLane),
      });
    }
    const unitRelationships: [boolean, EducationalRelationship][] = [
      [unit.passedDown.trackId === track.id, 'passed-down'],
      [unit.youngerListener.trackIds.includes(track.id), 'younger-listener'],
      [unit.finalProject.earlyOptions.includes(track.id), 'final-project-early'],
      [unit.finalProject.laterOptions.includes(track.id), 'final-project-later'],
    ];
    for (const [included, relationship] of unitRelationships) {
      if (!included) continue;
      addEducationalReference(accumulator, {
        trackVersionId: version.id,
        collectionId: CORE_COLLECTION_ID,
        unitId: unit.id,
        lessonId: null,
        sourceTrackId: track.id,
        relationship,
        minLane: track.minLane,
      });
    }
  }
  return true;
}

function sectionsForTrack(pack: LessonPack, trackId: string): PackSection[] {
  const lessonIds = new Set(pack.lessons.filter((lesson) => lesson.listen.includes(trackId)).map((lesson) => lesson.id));
  return [...pack.sections]
    .filter((section) => section.lessonIds.some((lessonId) => lessonIds.has(lessonId)))
    .sort((a, b) => a.unitId.localeCompare(b.unitId));
}

function addInstalledPack(accumulator: CatalogAccumulator, installed: InstalledPack, lane: Lane) {
  const pack = installed.manifest;
  const sourceEligibility = evaluateCatalogSourceEligibility({
    sourceInstalled: true,
    developmentOnly: pack.developmentOnly,
    review: pack.review,
    familyLane: lane,
    minLane: 'younger',
  });
  if (!sourceEligibility.eligible) return false;

  for (const track of pack.tracks) {
    const relatedSections = sectionsForTrack(pack, track.id);
    const primarySection = relatedSections.find(
      (section) => normalizeDisplayIdentity(section.title) === normalizeDisplayIdentity(track.artist),
    ) ?? null;
    const version = addSourceTrack(accumulator, {
      collectionId: pack.packId,
      // Pack tracks are pack-global; educational references carry section identity separately.
      unitId: null,
      track,
      primaryArtist: primarySection ? {
        id: artistIdForPackSection(pack.packId, primarySection.unitId),
        name: primarySection.title,
        monogram: primarySection.monogram,
        basis: 'pack-section',
      } : null,
      lane,
      review: pack.review,
      developmentOnly: pack.developmentOnly,
    });
    if (!version) continue;
    for (const lesson of pack.lessons) {
      if (!lesson.listen.includes(track.id) || LANES.indexOf(lesson.minLane) > LANES.indexOf(lane)) continue;
      const section = pack.sections.find((item) => item.lessonIds.includes(lesson.id));
      if (!section) continue;
      addEducationalReference(accumulator, {
        trackVersionId: version.id,
        collectionId: pack.packId,
        unitId: section.unitId,
        lessonId: lesson.id,
        sourceTrackId: track.id,
        relationship: 'lesson-listen',
        minLane: laneMax(track.minLane, lesson.minLane),
      });
    }
  }
  return true;
}

function unavailableItems(
  historicalReferences: readonly HistoricalTrackReferenceType[],
  tracks: ReadonlyMap<string, CatalogTrackType>,
  versions: ReadonlyMap<string, TrackVersionType>,
): UnavailableCatalogItemType[] {
  return historicalReferences
    .map((raw) => HistoricalTrackReference.parse(raw))
    .filter((reference) => !versions.has(reference.trackVersionId))
    .map((reference) => UnavailableCatalogItem.parse({
      ...reference,
      availability: 'unavailable',
      reason: tracks.has(reference.trackId) ? 'version-removed' : 'source-removed',
    }))
    .sort((a, b) => a.trackVersionId.localeCompare(b.trackVersionId));
}

function filterForAudience(
  catalog: NormalizedCatalogType,
  audience: CatalogAudience,
  visibleAssignmentContentKeys: ReadonlySet<string>,
): NormalizedCatalogType {
  if (audience !== 'listener') return catalog;
  const referencesByVersion = new Map<string, EducationalReferenceType[]>();
  for (const reference of catalog.educationalReferences) {
    const current = referencesByVersion.get(reference.trackVersionId) ?? [];
    current.push(reference);
    referencesByVersion.set(reference.trackVersionId, current);
  }
  const allowedVersionIds = new Set(catalog.trackVersions
    .filter((version) => {
      const keys = (referencesByVersion.get(version.id) ?? [])
        .filter((reference) => reference.lessonId)
        .map((reference) => contentKey({ collectionId: reference.collectionId, lessonId: reference.lessonId! }));
      return listenerMayBrowseTrack(audience, keys, visibleAssignmentContentKeys);
    })
    .map((version) => version.id));
  const versions = catalog.trackVersions.filter((version) => allowedVersionIds.has(version.id));
  const trackIds = new Set(versions.map((version) => version.trackId));
  const tracks = catalog.tracks.filter((track) => trackIds.has(track.id));
  const artistIds = new Set(tracks.map((track) => track.artistId));
  const releaseIds = new Set(tracks.flatMap((track) => track.releaseId ? [track.releaseId] : []));
  return NormalizedCatalog.parse({
    ...catalog,
    artists: catalog.artists.filter((artist) => artistIds.has(artist.id)),
    releases: catalog.releases.filter((release) => releaseIds.has(release.id)),
    tracks,
    trackVersions: versions,
    providerReferences: catalog.providerReferences.filter((reference) => allowedVersionIds.has(reference.trackVersionId)),
    educationalReferences: catalog.educationalReferences.filter((reference) => {
      if (!allowedVersionIds.has(reference.trackVersionId) || !reference.lessonId) return false;
      return visibleAssignmentContentKeys.has(contentKey({ collectionId: reference.collectionId, lessonId: reference.lessonId }));
    }),
    // A historical label is not listener authorization. Phase 2 has no listener library.
    unavailableItems: [],
  });
}

export function buildNormalizedCatalog(input: BuildCatalogInput): NormalizedCatalogType {
  const accumulator: CatalogAccumulator = {
    artists: new Map(),
    tracks: new Map(),
    versions: new Map(),
    educationalReferences: new Map(),
  };
  const coreUnitIds = input.coreUnits
    .filter((unit) => addCoreUnit(accumulator, unit, input.lane))
    .map((unit) => unit.id)
    .sort();
  const installedPacks = input.installedPacks
    .filter((installed) => addInstalledPack(accumulator, installed, input.lane))
    .map((installed) => ({ packId: installed.packId, version: installed.version }))
    .sort((a, b) => a.packId.localeCompare(b.packId));
  const catalog = NormalizedCatalog.parse({
    schemaVersion: 1,
    generatedFrom: { coreUnitIds, installedPacks },
    artists: [...accumulator.artists.values()].sort((a, b) => a.id.localeCompare(b.id)),
    releases: [],
    tracks: [...accumulator.tracks.values()].sort((a, b) => a.id.localeCompare(b.id)),
    trackVersions: [...accumulator.versions.values()].sort((a, b) => a.id.localeCompare(b.id)),
    providerReferences: [],
    educationalReferences: [...accumulator.educationalReferences.values()].sort((a, b) => a.id.localeCompare(b.id)),
    unavailableItems: unavailableItems(input.historicalReferences ?? [], accumulator.tracks, accumulator.versions),
  });
  return filterForAudience(
    catalog,
    input.audience ?? 'local-family',
    input.visibleAssignmentContentKeys ?? new Set(),
  );
}

export function buildRuntimeCatalog(input: Omit<BuildCatalogInput, 'coreUnits'>): NormalizedCatalogType {
  return buildNormalizedCatalog({ ...input, coreUnits: seededUnits });
}

export function snapshotCatalogTrack(
  catalog: NormalizedCatalogType,
  trackVersionIdValue: string,
): HistoricalTrackReferenceType | null {
  const version = catalog.trackVersions.find((item) => item.id === trackVersionIdValue);
  const track = version && catalog.tracks.find((item) => item.id === version.trackId);
  const artist = track && catalog.artists.find((item) => item.id === track.artistId);
  if (!version || !track || !artist) return null;
  return HistoricalTrackReference.parse({
    trackId: track.id,
    trackVersionId: version.id,
    title: track.title,
    artistName: artist.name,
    source: track.source,
    educationalReferences: catalog.educationalReferences.filter((reference) => reference.trackVersionId === version.id),
  });
}
