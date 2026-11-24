import { describe, expect, it } from 'vitest';
import { coreContentRef } from '../src/domain/content-ref';
import {
  DAY_MS,
  formatReminderTime,
  getFutureInactivityNudgeDate,
  getNextLessonNudgeTarget,
  normalizeReminderPreferences,
  shouldRequestReminderPermissionAfterFirstLesson,
} from '../src/domain/reminders';
import type { DisplayRoute } from '../src/domain/routes';

const route: DisplayRoute = {
  id: 'artist-one',
  number: 1,
  displayName: 'Artist One',
  monogram: 'AO',
  lessonIds: ['lesson-1', 'lesson-2'],
  requiresOverview: true,
  contentRef: coreContentRef,
  unitHref: '/unit/artist-one',
  lessonHref: (lessonId) => `/lesson/artist-one/${lessonId}`,
};

const completeBriefing = ['why', 'music', 'briefing'].map((section) => ({
  unitId: route.id,
  section: section as 'why' | 'music' | 'briefing',
  acknowledgedAt: '2026-11-20T00:00:00.000Z',
}));

describe('lesson reminder targeting', () => {
  it('opens the briefing before linking to a locked lesson', () => {
    expect(getNextLessonNudgeTarget([route], [], []))?.toMatchObject({
      href: '/unit/artist-one',
      lessonId: 'lesson-1',
      needsBriefing: true,
    });
  });

  it('links to the first unfinished lesson after the briefing is complete', () => {
    expect(getNextLessonNudgeTarget([route], ['core-v1:lesson-1'], completeBriefing)).toEqual({
      href: '/lesson/artist-one/lesson-2',
      routeName: 'Artist One',
      lessonId: 'lesson-2',
      needsBriefing: false,
    });
  });

  it('returns no target when every visible lesson is explored', () => {
    expect(getNextLessonNudgeTarget(
      [route],
      ['core-v1:lesson-1', 'core-v1:lesson-2'],
      completeBriefing
    )).toBeNull();
  });
});

describe('inactivity reminder timing', () => {
  const activity = '2026-11-20T12:00:00.000Z';
  const activityTime = Date.parse(activity);

  it('schedules a device notification exactly one day after activity while that time is still future', () => {
    expect(getFutureInactivityNudgeDate(activity, activityTime)?.toISOString()).toBe('2026-11-21T12:00:00.000Z');
    expect(getFutureInactivityNudgeDate(activity, activityTime + DAY_MS)).toBeNull();
  });

  it('formats local reminder times for caregiver settings', () => {
    expect(formatReminderTime(9, 0)).toBe('9:00 AM');
    expect(formatReminderTime(19, 30)).toBe('7:30 PM');
  });
});

describe('reminder preferences', () => {
  it('enables the inactivity nudge by default without enabling a recurring schedule', () => {
    expect(normalizeReminderPreferences()).toMatchObject({
      inactivityEnabled: true,
      scheduledEnabled: false,
    });
  });

  it('migrates the original combined reminder toggle', () => {
    expect(normalizeReminderPreferences({
      enabled: true,
      weekdays: [2, 4, 6],
      hour: 19,
      minute: 0,
    })).toMatchObject({
      inactivityEnabled: true,
      scheduledEnabled: true,
    });
  });

  it('defers the automatic permission request until the first lesson is complete', () => {
    const preferences = normalizeReminderPreferences();
    expect(shouldRequestReminderPermissionAfterFirstLesson(preferences, false, false)).toBe(false);
    expect(shouldRequestReminderPermissionAfterFirstLesson(preferences, true, false)).toBe(true);
    expect(shouldRequestReminderPermissionAfterFirstLesson(preferences, true, true)).toBe(false);
    expect(shouldRequestReminderPermissionAfterFirstLesson(
      { ...preferences, inactivityEnabled: false },
      true,
      false
    )).toBe(false);
  });
});
