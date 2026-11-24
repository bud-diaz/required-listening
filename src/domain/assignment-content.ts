import { isPublishable, laneAllows, units as coreUnits } from '../content';
import type { Lane, Lesson } from '../content/schemas';
import type { EligibilityContext, LessonAssignment } from './assignments';
import { CORE_COLLECTION_ID } from './content-ref';
import { compareVersions } from './lesson-pack-catalog';
import type { InstalledPack } from './lesson-packs';

/**
 * Resolves `EligibilityContext` for one assignment against the real content catalog, so Phase 1's
 * fixture repository exercises the same eligibility rules Phase 2's server will enforce, rather
 * than a hand-wired stub. `contentNotesAcknowledged` is read off the assignment itself: the
 * caregiver acknowledges content notes at approval time (see `approveAndAddAssignment`).
 */
export function resolveAssignmentEligibility(
  assignment: LessonAssignment,
  options: { lane: Lane; installedPacks: readonly InstalledPack[]; isDev: boolean; appVersion: string }
): EligibilityContext {
  const contentNotesAcknowledged = assignment.contentNoteAcknowledgedAt !== null;

  if (assignment.collectionId === CORE_COLLECTION_ID) {
    const unit = coreUnits.find((u) => u.lessons.some((lesson) => lesson.id === assignment.lessonId));
    const lesson = unit?.lessons.find((item) => item.id === assignment.lessonId);
    return {
      contentExists: Boolean(unit && lesson),
      editorialApproved: Boolean(unit && isPublishable(unit.review, options.isDev)),
      withdrawn: false,
      laneAllows: Boolean(lesson && laneAllows(options.lane, lesson.minLane)),
      contentNotesAcknowledged,
      appVersionCompatible: true,
    };
  }

  const pack = options.installedPacks.find((item) => item.packId === assignment.collectionId);
  const lesson = pack?.manifest.lessons.find((item) => item.id === assignment.lessonId);
  return {
    contentExists: Boolean(pack && lesson),
    editorialApproved: Boolean(pack && isPublishable(pack.manifest.review, options.isDev)),
    withdrawn: false,
    laneAllows: Boolean(lesson && laneAllows(options.lane, lesson.minLane)),
    contentNotesAcknowledged,
    appVersionCompatible: pack ? compareVersions(options.appVersion, pack.manifest.minAppVersion) >= 0 : false,
  };
}

export type AssignmentLessonContent = { lesson: Lesson; sourceLabel: string };

/** The read-only lesson text a Listener-mode screen renders for one assignment, if it still exists. */
export function findAssignmentLessonContent(
  assignment: Pick<LessonAssignment, 'collectionId' | 'lessonId'>,
  installedPacks: readonly InstalledPack[]
): AssignmentLessonContent | null {
  if (assignment.collectionId === CORE_COLLECTION_ID) {
    const unit = coreUnits.find((u) => u.lessons.some((lesson) => lesson.id === assignment.lessonId));
    const lesson = unit?.lessons.find((item) => item.id === assignment.lessonId);
    return unit && lesson ? { lesson, sourceLabel: unit.displayName } : null;
  }
  const pack = installedPacks.find((item) => item.packId === assignment.collectionId);
  const lesson = pack?.manifest.lessons.find((item) => item.id === assignment.lessonId);
  return pack && lesson ? { lesson, sourceLabel: pack.manifest.title } : null;
}
