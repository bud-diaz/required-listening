import type { LessonNudgeTarget, ReminderPreferences } from '../domain/reminders';
import type { ReminderPermissionResult } from './lesson-reminders';

export async function requestLessonReminderPermission(): Promise<ReminderPermissionResult> {
  return 'unavailable';
}

export async function clearLessonReminders(): Promise<void> {}

export async function syncLessonReminders(
  _preferences: ReminderPreferences,
  _target: LessonNudgeTarget | null,
  _lastActivityAt: string
): Promise<ReminderPermissionResult> {
  return 'unavailable';
}

export async function observeLessonNotificationResponses(
  _openUrl: (url: string) => void
): Promise<() => void> {
  return () => {};
}
