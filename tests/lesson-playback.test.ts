import { describe, expect, it } from 'vitest';
import { units } from '../src/content';
import { CORE_COLLECTION_ID } from '../src/domain/content-ref';
import { buildRuntimeCatalog } from '../src/music/catalog/adapter';
import { developmentMockItemForLessonTrack } from '../src/music/playback/from-content-track';
import type { PlaybackContext } from '../src/music/playback/types';

const unit = units[0];
const track = unit.tracks[0];
const lesson = unit.lessons.find((candidate) => candidate.listen.includes(track.id)) ?? unit.lessons[0];
const catalog = buildRuntimeCatalog({ installedPacks: [], lane: 'full' });
const context: PlaybackContext = { identityId: 'local-family:test', mode: 'local-family', lane: 'full' };

describe('developmentMockItemForLessonTrack', () => {
  it('maps a real lesson track to the same catalog identity the normalized adapter derives', () => {
    const item = developmentMockItemForLessonTrack({
      collectionId: CORE_COLLECTION_ID,
      unitId: unit.id,
      track,
      catalog,
      context,
      educationalRef: { collectionId: CORE_COLLECTION_ID, lessonId: lesson.id },
    });
    expect(item).not.toBeNull();
    if (!item) return;
    expect(catalog.trackVersions.some((version) => version.id === item.trackVersionId)).toBe(true);
    expect(catalog.tracks.some((candidate) => candidate.id === item.catalogTrackId)).toBe(true);
    expect(item).toMatchObject({
      providerId: 'mock',
      source: 'development-fixture',
      display: { title: track.title, artist: track.artist },
      educationalRef: { collectionId: CORE_COLLECTION_ID, lessonId: lesson.id },
    });
    expect(item.mockDurationMs).toBeGreaterThan(0);
  });

  it('returns null rather than inventing an identity for a track outside the current catalog', () => {
    const item = developmentMockItemForLessonTrack({
      collectionId: 'not-an-installed-collection',
      unitId: unit.id,
      track,
      catalog,
      context,
      educationalRef: { collectionId: CORE_COLLECTION_ID, lessonId: lesson.id },
    });
    expect(item).toBeNull();
  });

  it('gives every lesson track a stable id that does not collide across lessons', () => {
    const first = developmentMockItemForLessonTrack({
      collectionId: CORE_COLLECTION_ID,
      unitId: unit.id,
      track,
      catalog,
      context,
      educationalRef: { collectionId: CORE_COLLECTION_ID, lessonId: lesson.id },
    });
    const otherLesson = unit.lessons.find((candidate) => candidate.id !== lesson.id);
    if (!otherLesson || !first) return;
    const second = developmentMockItemForLessonTrack({
      collectionId: CORE_COLLECTION_ID,
      unitId: unit.id,
      track,
      catalog,
      context,
      educationalRef: { collectionId: CORE_COLLECTION_ID, lessonId: otherLesson.id },
    });
    expect(second).not.toBeNull();
    expect(second?.id).not.toBe(first.id);
    // Same exact recording either way — the lesson differs, the catalog identity does not.
    expect(second?.trackVersionId).toBe(first.trackVersionId);
  });
});
