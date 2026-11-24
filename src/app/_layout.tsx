import { useEffect, useMemo, useRef } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { units } from '../content';
import { createRepository } from '../data/repository';
import {
  DEFAULT_REMINDER_PREFERENCES,
  getNextLessonNudgeTarget,
  normalizeReminderPreferences,
  shouldRequestReminderPermissionAfterFirstLesson,
} from '../domain/reminders';
import { activatedPackRoutes, coreRoutes } from '../domain/routes';
import {
  observeLessonNotificationResponses,
  requestLessonReminderPermission,
  syncLessonReminders,
} from '../services/lesson-reminders';
import { useFamilyStore } from '../stores/family-store';
import { colors, space, type } from '../ui/theme';

export default function RootLayout() {
  const status = useFamilyStore((s) => s.status);
  const error = useFamilyStore((s) => s.error);
  const init = useFamilyStore((s) => s.init);

  useEffect(() => {
    if (status === 'idle') void init(createRepository());
  }, [status, init]);

  if (status !== 'ready') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream, padding: space.lg }}>
        {status === 'error' ? (
          <Text style={[type.body, { color: colors.danger, textAlign: 'center' }]}>
            Couldn’t open your family’s saved data. {error}
          </Text>
        ) : (
          <ActivityIndicator color={colors.gold} />
        )}
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <ReadyApp />
    </SafeAreaProvider>
  );
}

function ReadyApp() {
  const settings = useFamilyStore((s) => s.settings);
  const explored = useFamilyStore((s) => s.explored);
  const acknowledgements = useFamilyStore((s) => s.unitOverviewAcknowledgements);
  const installedPacks = useFamilyStore((s) => s.installedPacks);
  const lessonPlan = useFamilyStore((s) => s.lessonPlan);
  const saveSettings = useFamilyStore((s) => s.saveSettings);
  const autoPermissionAttempted = useRef(false);
  const lane = settings?.lane;

  const availableRoutes = useMemo(
    () => lane
      ? [...coreRoutes(units, lane), ...activatedPackRoutes(installedPacks, lessonPlan, lane)]
      : [],
    [installedPacks, lane, lessonPlan]
  );
  const target = useMemo(
    () => getNextLessonNudgeTarget(availableRoutes, explored, acknowledgements),
    [acknowledgements, availableRoutes, explored]
  );
  const reminders = useMemo(
    () => settings ? normalizeReminderPreferences(settings.reminders) : DEFAULT_REMINDER_PREFERENCES,
    [settings]
  );
  const lastActivityAt = settings?.lastLessonActivityAt;
  const hasCompletedLesson = explored.length > 0;
  const permissionWasPrompted = !!settings?.reminderPermissionPromptedAt;

  useEffect(() => {
    let dispose: (() => void) | undefined;
    let cancelled = false;
    void observeLessonNotificationResponses((url) => {
      router.push(url as Parameters<typeof router.push>[0]);
    }).then((nextDispose) => {
      if (cancelled) nextDispose();
      else dispose = nextDispose;
    });
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, []);

  useEffect(() => {
    if (
      !lastActivityAt ||
      !settings?.fieldManualCompletedAt ||
      (!hasCompletedLesson && !permissionWasPrompted)
    ) return;
    let cancelled = false;
    void (async () => {
      if (
        !autoPermissionAttempted.current &&
        shouldRequestReminderPermissionAfterFirstLesson(
          reminders,
          hasCompletedLesson,
          permissionWasPrompted
        )
      ) {
        autoPermissionAttempted.current = true;
        const permission = await requestLessonReminderPermission();
        if (permission !== 'unavailable' && !cancelled) {
          const currentSettings = useFamilyStore.getState().settings;
          if (currentSettings && !currentSettings.reminderPermissionPromptedAt) {
            await saveSettings({
              ...currentSettings,
              reminderPermissionPromptedAt: new Date().toISOString(),
            });
          }
        }
      }
      if (!cancelled) await syncLessonReminders(reminders, target, lastActivityAt);
    })();
    return () => {
      cancelled = true;
    };
  }, [
    hasCompletedLesson,
    lastActivityAt,
    permissionWasPrompted,
    reminders,
    saveSettings,
    settings?.fieldManualCompletedAt,
    target,
  ]);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.yellow },
          headerTintColor: colors.ink,
          headerTitleStyle: { fontWeight: '800' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.yellow },
          headerBackButtonDisplayMode: 'minimal',
        }}
      >
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Protected guard={!!settings && !settings.fieldManualCompletedAt} redirectTo={settings ? '/' : '/welcome'}>
          <Stack.Screen name="field-manual" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected
          guard={!!settings?.fieldManualCompletedAt}
          redirectTo={settings ? '/field-manual' : '/welcome'}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="unit/[id]" options={{ title: '' }} />
          <Stack.Screen name="lesson/[unitId]/[lessonId]" options={{ title: '', headerShown: false }} />
          <Stack.Screen name="project/[unitId]" options={{ title: 'Final Project' }} />
          <Stack.Screen name="packs/index" options={{ title: 'Lesson Packs' }} />
          <Stack.Screen name="packs/[packId]" options={{ title: 'Lesson Pack' }} />
          <Stack.Screen name="plan" options={{ title: 'Lesson Plan' }} />
          <Stack.Screen name="pack-lesson/[packId]/[lessonId]" options={{ title: '', headerShown: false }} />
          <Stack.Screen name="crate/add" options={{ title: 'Add to My Crate', presentation: 'modal', headerStyle: { backgroundColor: colors.red }, headerTintColor: colors.paper }} />
          <Stack.Screen name="settings" options={{ title: 'Grown-up settings' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
