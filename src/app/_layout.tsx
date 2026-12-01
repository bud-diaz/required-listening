import { useEffect, useMemo, useRef } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { units } from '../content';
import { createRepository } from '../data/repository';
import { getConnectedFamilyRepository } from '../data/connected-family-session';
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
import { useConnectedFamilyStore } from '../stores/connected-family-store';
import { getCurrentSession } from '../services/auth-session';
import { isSupabaseConfigured } from '../services/supabase-client';
import { colors, space, type } from '../ui/theme';
import { PlaybackLifecycleBridge } from '../components/PlaybackLifecycleBridge';
import { useMusicLibraryStore } from '../stores/music-library-store';

export default function RootLayout() {
  const status = useFamilyStore((s) => s.status);
  const error = useFamilyStore((s) => s.error);
  const init = useFamilyStore((s) => s.init);
  const libraryStatus = useMusicLibraryStore((s) => s.status);
  const libraryError = useMusicLibraryStore((s) => s.error);
  const initLibrary = useMusicLibraryStore((s) => s.init);

  useEffect(() => {
    if (status !== 'idle' || libraryStatus !== 'idle') return;
    const repository = createRepository();
    void Promise.all([init(repository), initLibrary(repository)]);
  }, [status, libraryStatus, init, initLibrary]);

  if (status !== 'ready' || libraryStatus !== 'ready') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream, padding: space.lg }}>
        {status === 'error' || libraryStatus === 'error' ? (
          <Text style={[type.body, { color: colors.danger, textAlign: 'center' }]}> 
            Couldn’t open your family’s saved data. {error ?? libraryError}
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
  const connectedMode = useConnectedFamilyStore((s) => s.mode);
  const completeListenerPairing = useConnectedFamilyStore((s) => s.completeListenerPairing);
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
    if (!isSupabaseConfigured || connectedMode !== 'unconfigured') return;
    let cancelled = false;
    void (async () => {
      const session = await getCurrentSession();
      if (cancelled || !session?.user.is_anonymous) return;
      const childId = await completeListenerPairing(getConnectedFamilyRepository());
      if (!cancelled && childId) router.replace('/listener');
    })();
    return () => { cancelled = true; };
  }, [completeListenerPairing, connectedMode]);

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
      <PlaybackLifecycleBridge />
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
          guard={!!settings?.fieldManualCompletedAt && connectedMode !== 'listener' && connectedMode !== 'pending-listener' && connectedMode !== 'revoked'}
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
          <Stack.Screen name="crate/liked" options={{ title: 'Liked songs' }} />
          <Stack.Screen name="crate/saved" options={{ title: 'Saved artists & releases' }} />
          <Stack.Screen name="crate/collection/new" options={{ title: 'New collection', presentation: 'modal' }} />
          <Stack.Screen name="crate/collection/[collectionId]" options={{ title: 'Collection' }} />
          <Stack.Screen name="settings" options={{ title: 'Grown-up settings' }} />
          <Stack.Screen name="request-unit" options={{ title: 'Suggest an artist' }} />
          <Stack.Screen name="search" options={{ title: 'Search approved music' }} />
          <Stack.Screen name="artist/[artistId]" options={{ headerShown: false }} />
          <Stack.Screen name="track/[trackId]" options={{ title: 'Track' }} />
          <Stack.Screen name="album/[albumId]" options={{ title: 'Release' }} />
          <Stack.Screen name="player/index" options={{ headerShown: false }} />
          <Stack.Screen name="player/queue" options={{ title: 'Playback queue' }} />
        </Stack.Protected>
        <Stack.Protected guard={__DEV__} redirectTo="/">
          <Stack.Screen name="dev/music-ui" options={{ title: 'Music UI gallery' }} />
        </Stack.Protected>
        <Stack.Screen name="connect" options={{ headerShown: false }} />
        <Stack.Protected guard={connectedMode === 'caregiver'} redirectTo="/connect">
          <Stack.Screen name="caregiver" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={connectedMode === 'listener'} redirectTo="/connect">
          <Stack.Screen name="listener" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
