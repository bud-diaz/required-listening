import { Platform } from 'react-native';
import {
  getFutureInactivityNudgeDate,
  type LessonNudgeTarget,
  type ReminderPreferences,
} from '../domain/reminders';

const CHANNEL_ID = 'lesson-reminders';
const REMINDER_KIND = 'lesson-reminder';

type NotificationsModule = typeof import('expo-notifications');

export type ReminderPermissionResult = 'granted' | 'denied' | 'unavailable';
let scheduleQueue: Promise<ReminderPermissionResult> = Promise.resolve('granted');

async function loadNotifications(): Promise<NotificationsModule> {
  return import('expo-notifications');
}

async function prepareAndroidChannel(notifications: NotificationsModule): Promise<void> {
  if (Platform.OS !== 'android') return;
  await notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Lesson reminders',
    description: 'Private reminders to continue your family listening route.',
    importance: notifications.AndroidImportance.DEFAULT,
    sound: 'default',
  });
}

function hasPermission(
  notifications: NotificationsModule,
  response: Awaited<ReturnType<NotificationsModule['getPermissionsAsync']>>
): boolean {
  if (Platform.OS === 'ios') {
    return [
      notifications.IosAuthorizationStatus.AUTHORIZED,
      notifications.IosAuthorizationStatus.PROVISIONAL,
      notifications.IosAuthorizationStatus.EPHEMERAL,
    ].includes(response.ios?.status ?? notifications.IosAuthorizationStatus.NOT_DETERMINED);
  }
  return response.granted || response.status === 'granted';
}

export async function requestLessonReminderPermission(): Promise<ReminderPermissionResult> {
  try {
    const notifications = await loadNotifications();
    await prepareAndroidChannel(notifications);
    const existing = await notifications.getPermissionsAsync();
    if (hasPermission(notifications, existing)) return 'granted';
    if (!existing.canAskAgain) return 'denied';
    const requested = await notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: true },
    });
    return hasPermission(notifications, requested) ? 'granted' : 'denied';
  } catch {
    // Covers an older development client that does not yet contain expo-notifications.
    return 'unavailable';
  }
}

async function cancelLessonReminders(notifications: NotificationsModule): Promise<void> {
  const scheduled = await notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((request) => request.content.data?.kind === REMINDER_KIND)
      .map((request) => notifications.cancelScheduledNotificationAsync(request.identifier))
  );
}

export function clearLessonReminders(): Promise<void> {
  const clear = async (): Promise<ReminderPermissionResult> => {
    try {
      const notifications = await loadNotifications();
      await cancelLessonReminders(notifications);
      return 'granted';
    } catch {
      // Nothing to clear on web or in a development client without this native module.
      return 'unavailable';
    }
  };
  scheduleQueue = scheduleQueue.then(clear, clear);
  return scheduleQueue.then(() => undefined);
}

/** Replaces only this feature's local notifications, leaving future notification types untouched. */
async function replaceLessonReminders(
  preferences: ReminderPreferences,
  target: LessonNudgeTarget | null,
  lastActivityAt: string
): Promise<ReminderPermissionResult> {
  try {
    const notifications = await loadNotifications();
    await prepareAndroidChannel(notifications);
    await cancelLessonReminders(notifications);
    if ((!preferences.inactivityEnabled && !preferences.scheduledEnabled) || !target) return 'granted';

    const permission = await notifications.getPermissionsAsync();
    if (!hasPermission(notifications, permission)) return 'denied';

    const content = {
      title: target.needsBriefing ? 'Your next route is ready' : 'Your next lesson is ready',
      body: target.needsBriefing
        ? `Start the ${target.routeName} briefing when your family has a minute.`
        : `Continue the ${target.routeName} route together.`,
      data: { kind: REMINDER_KIND, url: target.href },
      sound: 'default' as const,
    };

    if (preferences.scheduledEnabled) {
      for (const weekday of [...new Set(preferences.weekdays)].sort((a, b) => a - b)) {
        await notifications.scheduleNotificationAsync({
          content,
          trigger: {
            type: notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday,
            hour: preferences.hour,
            minute: preferences.minute,
            channelId: CHANNEL_ID,
          },
        });
      }
    }

    const inactivityAt = getFutureInactivityNudgeDate(lastActivityAt);
    if (preferences.inactivityEnabled && inactivityAt) {
      await notifications.scheduleNotificationAsync({
        content: {
          ...content,
          title: 'Ready for the next stop?',
          body: `It’s been a day. Continue the ${target.routeName} route when you’re ready.`,
        },
        trigger: {
          type: notifications.SchedulableTriggerInputTypes.DATE,
          date: inactivityAt,
          channelId: CHANNEL_ID,
        },
      });
    }
    return 'granted';
  } catch {
    return 'unavailable';
  }
}

/** Serializes rapid day/time edits so the newest schedule always replaces the prior one. */
export function syncLessonReminders(
  preferences: ReminderPreferences,
  target: LessonNudgeTarget | null,
  lastActivityAt: string
): Promise<ReminderPermissionResult> {
  scheduleQueue = scheduleQueue.then(
    () => replaceLessonReminders(preferences, target, lastActivityAt),
    () => replaceLessonReminders(preferences, target, lastActivityAt)
  );
  return scheduleQueue;
}

export async function observeLessonNotificationResponses(
  openUrl: (url: string) => void
): Promise<() => void> {
  try {
    const notifications = await loadNotifications();
    notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: false,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    const redirect = (response: ReturnType<NotificationsModule['getLastNotificationResponse']>) => {
      const url = response?.notification.request.content.data?.url;
      if (typeof url === 'string' && url.startsWith('/')) {
        openUrl(url);
        notifications.clearLastNotificationResponse();
      }
    };

    redirect(notifications.getLastNotificationResponse());
    const subscription = notifications.addNotificationResponseReceivedListener(redirect);
    return () => subscription.remove();
  } catch {
    return () => {};
  }
}
