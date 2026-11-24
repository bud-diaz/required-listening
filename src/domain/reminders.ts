import type { UnitOverviewAcknowledgement } from './crate';
import { isContentExplored } from './content-ref';
import { isUnitOverviewComplete } from './progress';
import type { DisplayRoute } from './routes';

export const DAY_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_REMINDER_PREFERENCES: ReminderPreferences = {
  inactivityEnabled: true,
  scheduledEnabled: false,
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  hour: 19,
  minute: 0,
};

export type ReminderPreferences = {
  inactivityEnabled: boolean;
  scheduledEnabled: boolean;
  weekdays: number[];
  hour: number;
  minute: number;
};

type StoredReminderPreferences = {
  enabled?: boolean;
  inactivityEnabled?: boolean;
  scheduledEnabled?: boolean;
  weekdays: number[];
  hour: number;
  minute: number;
};

/** Applies current defaults and migrates the original combined reminder toggle. */
export function normalizeReminderPreferences(
  stored?: StoredReminderPreferences
): ReminderPreferences {
  if (!stored) {
    return { ...DEFAULT_REMINDER_PREFERENCES, weekdays: [...DEFAULT_REMINDER_PREFERENCES.weekdays] };
  }
  return {
    inactivityEnabled: stored.inactivityEnabled ?? stored.enabled ?? true,
    scheduledEnabled: stored.scheduledEnabled ?? stored.enabled ?? false,
    weekdays: [...stored.weekdays],
    hour: stored.hour,
    minute: stored.minute,
  };
}

export function shouldRequestReminderPermissionAfterFirstLesson(
  preferences: ReminderPreferences,
  hasCompletedLesson: boolean,
  permissionWasPrompted: boolean
): boolean {
  return hasCompletedLesson &&
    !permissionWasPrompted &&
    (preferences.inactivityEnabled || preferences.scheduledEnabled);
}

export type LessonNudgeTarget = {
  href: string;
  routeName: string;
  lessonId: string;
  needsBriefing: boolean;
};

/** Finds the same first unfinished route/lesson that Home presents to the family. */
export function getNextLessonNudgeTarget(
  routes: readonly DisplayRoute[],
  explored: readonly string[],
  acknowledgements: readonly UnitOverviewAcknowledgement[]
): LessonNudgeTarget | null {
  for (const route of routes) {
    const lessonId = route.lessonIds.find((id) => !isContentExplored(explored, route.contentRef(id)));
    if (!lessonId) continue;
    const needsBriefing = route.requiresOverview && !isUnitOverviewComplete(acknowledgements, route.id);
    return {
      href: needsBriefing ? route.unitHref : route.lessonHref(lessonId),
      routeName: route.displayName,
      lessonId,
      needsBriefing,
    };
  }
  return null;
}

export function getFutureInactivityNudgeDate(lastActivityAt: string, now = Date.now()): Date | null {
  const activity = Date.parse(lastActivityAt);
  const notificationAt = activity + DAY_MS;
  if (!Number.isFinite(notificationAt) || notificationAt <= now) return null;
  return new Date(notificationAt);
}

export function formatReminderTime(hour: number, minute: number): string {
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${String(minute).padStart(2, '0')} ${suffix}`;
}
