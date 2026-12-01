import { CORE_COLLECTION_ID } from '../../domain/content-ref';
import type { InstalledPack } from '../../domain/lesson-packs';
import type {
  Artist,
  CatalogTrack,
  EducationalReference,
  NormalizedCatalog,
  Release,
  TrackVersion,
} from './schemas';

export type LocalCatalogSearchResults = {
  artists: Artist[];
  tracks: CatalogTrack[];
  releases: Release[];
};

export type LearningLink = {
  key: string;
  title: string;
  detail: string;
  href: string;
  relationship: EducationalReference['relationship'];
};

export type ArtistLearningContext = {
  heading: string;
  summary: string;
  routeHref: string;
  routeLabel: string;
} | null;

function normalized(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function score(value: string, query: string) {
  const candidate = normalized(value);
  const terms = normalized(query).split(' ').filter(Boolean);
  if (terms.length === 0 || !terms.every((term) => candidate.includes(term))) return -1;
  if (candidate === terms.join(' ')) return 0;
  if (candidate.startsWith(terms.join(' '))) return 1;
  return 2;
}

function ranked<T>(items: readonly T[], query: string, text: (item: T) => string): T[] {
  return items
    .map((item) => ({ item, rank: score(text(item), query) }))
    .filter((entry) => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank || text(a.item).localeCompare(text(b.item)))
    .map((entry) => entry.item);
}

/** Search only the already-filtered local catalog. No fuzzy provider match is promoted to an entity. */
export function searchLocalCatalog(
  catalog: NormalizedCatalog,
  query: string,
  limitPerType = 30,
): LocalCatalogSearchResults {
  if (!normalized(query)) return { artists: [], tracks: [], releases: [] };
  const artistsById = new Map(catalog.artists.map((artist) => [artist.id, artist]));
  return {
    artists: ranked(catalog.artists, query, (artist) => artist.name).slice(0, limitPerType),
    tracks: ranked(
      catalog.tracks,
      query,
      (track) => `${track.title} ${artistsById.get(track.artistId)?.name ?? ''}`,
    ).slice(0, limitPerType),
    // Partial release records cannot become public profiles or search results.
    releases: ranked(
      catalog.releases.filter((release) => release.metadataStatus === 'verified'),
      query,
      (release) => `${release.title} ${release.artistIds.map((id) => artistsById.get(id)?.name ?? '').join(' ')}`,
    ).slice(0, limitPerType),
  };
}

export function tracksForArtist(catalog: NormalizedCatalog, artistId: string) {
  return catalog.tracks.filter((track) => track.artistId === artistId);
}

export function versionsForTrack(catalog: NormalizedCatalog, trackId: string) {
  return catalog.trackVersions.filter((version) => version.trackId === trackId);
}

export function referencesForTrack(catalog: NormalizedCatalog, trackId: string) {
  const versionIds = new Set(versionsForTrack(catalog, trackId).map((version) => version.id));
  return catalog.educationalReferences.filter((reference) => versionIds.has(reference.trackVersionId));
}

export function verifiedRelease(catalog: NormalizedCatalog, releaseId: string) {
  return catalog.releases.find(
    (release) => release.id === releaseId && release.metadataStatus === 'verified',
  ) ?? null;
}

export function versionAvailability(version: TrackVersion | undefined) {
  if (!version) return 'unavailable' as const;
  if (version.requiresCaregiverPreview) return 'preview-required' as const;
  if (version.descriptor.vocalStatus === 'explicit') return 'explicit' as const;
  return 'available' as const;
}

const RELATIONSHIP_LABEL: Record<EducationalReference['relationship'], string> = {
  'lesson-listen': 'Required listening',
  'passed-down': 'Passed-down selection',
  'younger-listener': 'Younger-listener selection',
  'final-project-early': 'Final project · early selection',
  'final-project-later': 'Final project · later selection',
};

export function learningLinksForReferences(references: readonly EducationalReference[]): LearningLink[] {
  const links = references.map((reference) => {
    const core = reference.collectionId === CORE_COLLECTION_ID;
    const href = reference.lessonId
      ? core
        ? `/lesson/${reference.unitId}/${reference.lessonId}`
        : `/pack-lesson/${reference.collectionId}/${reference.lessonId}`
      : core
        ? `/unit/${reference.unitId}`
        : `/packs/${reference.collectionId}`;
    const detail = reference.lessonId
      ? core ? `Core lesson · ${reference.lessonId}` : `Installed pack lesson · ${reference.lessonId}`
      : core ? 'Core artist briefing' : 'Installed lesson pack';
    return {
      key: `${reference.id}:${href}`,
      title: RELATIONSHIP_LABEL[reference.relationship],
      detail,
      href,
      relationship: reference.relationship,
    };
  });
  const seen = new Set<string>();
  return links.filter((link) => {
    const identity = `${link.href}:${link.relationship}`;
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

export function artistLearningContext(
  artist: Artist,
  installedPacks: readonly InstalledPack[],
): ArtistLearningContext {
  if (artist.identityBasis === 'core-unit') {
    const source = artist.sources.find(
      (item) => item.collectionId === CORE_COLLECTION_ID && item.unitId,
    );
    if (!source?.unitId) return null;
    // The caller resolves core copy from the seeded content to avoid duplicating it here.
    return {
      heading: 'Cultural Context',
      summary: '',
      routeHref: `/unit/${source.unitId}`,
      routeLabel: 'Open artist briefing',
    };
  }
  if (artist.identityBasis === 'pack-section') {
    for (const source of artist.sources) {
      const pack = installedPacks.find((item) => item.packId === source.collectionId)?.manifest;
      const section = pack?.sections.find((item) => item.unitId === source.unitId);
      if (pack && section) {
        return {
          heading: 'Cultural Context',
          summary: section.summary,
          routeHref: `/packs/${pack.packId}`,
          routeLabel: `Open ${pack.title}`,
        };
      }
    }
  }
  return null;
}
