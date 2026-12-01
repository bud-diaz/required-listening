import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildRuntimeCatalog } from '../src/music/catalog/adapter';
import {
  learningLinksForReferences,
  searchLocalCatalog,
  verifiedRelease,
  versionAvailability,
} from '../src/music/catalog/discovery';
import { NormalizedCatalog } from '../src/music/catalog/schemas';

describe('Phase 4 eligible local discovery', () => {
  it('searches only the supplied lane-filtered catalog and matches artist plus title text', () => {
    const younger = buildRuntimeCatalog({ installedPacks: [], lane: 'younger' });
    const firstTrack = younger.tracks[0];
    const artist = younger.artists.find((candidate) => candidate.id === firstTrack.artistId)!;

    expect(searchLocalCatalog(younger, artist.name).artists.some((candidate) => candidate.id === artist.id)).toBe(true);
    expect(searchLocalCatalog(younger, `${firstTrack.title} ${artist.name}`).tracks).toContainEqual(firstTrack);
    expect(searchLocalCatalog(younger, '   ')).toEqual({ artists: [], tracks: [], releases: [] });

    const full = buildRuntimeCatalog({ installedPacks: [], lane: 'full' });
    const fullOnlyIds = new Set(full.tracks.map((track) => track.id).filter((id) => !younger.tracks.some((track) => track.id === id)));
    expect(searchLocalCatalog(younger, 'a').tracks.every((track) => !fullOnlyIds.has(track.id))).toBe(true);
  });

  it('handles punctuation and accents without merging source identities', () => {
    const catalog = buildRuntimeCatalog({ installedPacks: [], lane: 'full' });
    const punctuated = catalog.tracks.find((track) => /['’]/.test(track.title));
    expect(punctuated).toBeDefined();
    if (!punctuated) return;
    const plainQuery = punctuated.title.normalize('NFKD').replace(/[\u0300-\u036f'’]/g, ' ');
    expect(searchLocalCatalog(catalog, plainQuery).tracks.map((track) => track.id)).toContain(punctuated.id);
  });

  it('publishes only verified release metadata in results and release profiles', () => {
    const base = buildRuntimeCatalog({ installedPacks: [], lane: 'full' });
    const track = base.tracks[0];
    const artist = base.artists.find((candidate) => candidate.id === track.artistId)!;
    const verifiedId = 'release:fixture:verified-album';
    const partialId = 'release:fixture:partial-album';
    const fixture = NormalizedCatalog.parse({
      ...base,
      releases: [
        {
          id: verifiedId,
          title: 'Verified Album',
          artistIds: [artist.id],
          releaseType: 'album',
          releaseYear: 2001,
          metadataStatus: 'verified',
          source: track.source,
        },
        {
          id: partialId,
          title: 'Partial Album',
          artistIds: [artist.id],
          releaseType: 'unknown',
          releaseYear: null,
          metadataStatus: 'partial',
          source: track.source,
        },
      ],
      tracks: base.tracks.map((candidate, index) => index === 0 ? { ...candidate, releaseId: verifiedId } : candidate),
    });

    expect(searchLocalCatalog(fixture, 'album').releases.map((release) => release.id)).toEqual([verifiedId]);
    expect(verifiedRelease(fixture, verifiedId)?.title).toBe('Verified Album');
    expect(verifiedRelease(fixture, partialId)).toBeNull();
  });

  it('keeps changing provider searches out of track availability and playback truth', () => {
    const catalog = buildRuntimeCatalog({ installedPacks: [], lane: 'full' });
    const preview = catalog.trackVersions.find((version) => version.requiresCaregiverPreview)!;
    expect(versionAvailability(preview)).toBe('preview-required');
    expect(catalog.providerReferences).toEqual([]);
  });
});

describe('Phase 5 learning-linked profiles', () => {
  it('maps educational references back to the existing scoped lesson routes', () => {
    const links = learningLinksForReferences([
      {
        id: 'educational-ref:core-v1:chief-keef:lesson-one:song:lesson-listen',
        trackVersionId: 'version:fixture:core:unknown:unknown:unknown:audio',
        collectionId: 'core-v1',
        unitId: 'chief-keef',
        lessonId: 'lesson-one',
        relationship: 'lesson-listen',
        minLane: 'younger',
      },
      {
        id: 'educational-ref:pack-one:al-green:lesson-two:song:lesson-listen',
        trackVersionId: 'version:fixture:pack:unknown:unknown:unknown:audio',
        collectionId: 'pack-one',
        unitId: 'al-green',
        lessonId: 'lesson-two',
        relationship: 'lesson-listen',
        minLane: 'younger',
      },
      {
        id: 'educational-ref:core-v1:chief-keef:none:song:passed-down',
        trackVersionId: 'version:fixture:core:unknown:unknown:unknown:audio',
        collectionId: 'core-v1',
        unitId: 'chief-keef',
        lessonId: null,
        relationship: 'passed-down',
        minLane: 'younger',
      },
    ]);
    expect(links.map((link) => link.href)).toEqual([
      '/lesson/chief-keef/lesson-one',
      '/pack-lesson/pack-one/lesson-two',
      '/unit/chief-keef',
    ]);
  });

  it('guards discovery/profile routes with the local family group and leaves listeners isolated', () => {
    const root = readFileSync(resolve('src/app/_layout.tsx'), 'utf8');
    const listener = readFileSync(resolve('src/app/listener/(tabs)/_layout.tsx'), 'utf8');
    const protectedStart = root.indexOf('<Stack.Protected\n          guard={!!settings?.fieldManualCompletedAt');
    const protectedEnd = root.indexOf('</Stack.Protected>', protectedStart);
    const localGroup = root.slice(protectedStart, protectedEnd);
    for (const route of ['name="search"', 'name="artist/[artistId]"', 'name="track/[trackId]"', 'name="album/[albumId]"']) {
      expect(localGroup).toContain(route);
      expect(listener).not.toContain(route);
    }
  });

  it('uses the catalog adapter and existing learning engine instead of a second profile data source', () => {
    const listen = readFileSync(resolve('src/app/(tabs)/index.tsx'), 'utf8');
    const explore = readFileSync(resolve('src/app/(tabs)/explore.tsx'), 'utf8');
    const artist = readFileSync(resolve('src/app/artist/[artistId].tsx'), 'utf8');
    const track = readFileSync(resolve('src/app/track/[trackId].tsx'), 'utf8');
    const release = readFileSync(resolve('src/app/album/[albumId].tsx'), 'utf8');
    expect(listen).toContain('useRuntimeMusicCatalog');
    expect(listen).toContain('Continue Listening');
    expect(listen).toContain('ShowcaseUI');
    expect(listen).not.toContain('Recently played');
    expect(explore).toContain('Browse the Curriculum');
    expect(explore).toContain('Era and genre metadata stays hidden until verified');
    expect(readFileSync(resolve('src/app/search.tsx'), 'utf8')).toContain('This browser reports that it is offline');
    expect(artist).toContain('Cultural Context');
    expect(artist).toContain('Required Listening');
    expect(track).toContain('Open existing learning route');
    expect(track).toContain('does not mark this played');
    expect(release).toContain('verifiedRelease');
    expect([artist, track, release].join('\n')).not.toMatch(/artworkUrl|biography:|recentlyPlayed/);
  });
});
