import { useCallback, useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { AssignmentLessonCard } from '../../../components/AssignmentLessonCard';
import { activeAssignmentFor } from '../../../domain/assignments';
import { findAssignmentLessonContent } from '../../../domain/assignment-content';
import { newId } from '../../../domain/crate';
import { EMPTY_ASSIGNMENTS, useConnectedFamilyStore, type ContentContext } from '../../../stores/connected-family-store';
import { useFamilyStore } from '../../../stores/family-store';
import { Body, Button, Screen } from '../../../ui/primitives';
import { SignPanel } from '../../../ui/signage';
import { colors, space, type } from '../../../ui/theme';

export default function ListenerNowScreen() {
  const listenerChildId = useConnectedFamilyStore((s) => s.listenerChildId)!;
  const assignments = useConnectedFamilyStore((s) => s.assignmentsByChild[listenerChildId] ?? EMPTY_ASSIGNMENTS);
  const completeAssignment = useConnectedFamilyStore((s) => s.completeAssignment);
  const syncChild = useConnectedFamilyStore((s) => s.syncChild);
  const addChildReflection = useConnectedFamilyStore((s) => s.addChildReflection);
  const recordAssignmentProgress = useConnectedFamilyStore((s) => s.recordAssignmentProgress);
  const syncState = useConnectedFamilyStore((s) => s.syncByChild[listenerChildId]);
  const installedPacks = useFamilyStore((s) => s.installedPacks);
  const [completing, setCompleting] = useState(false);

  useEffect(() => {
    void syncChild(listenerChildId);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncChild(listenerChildId);
    });
    return () => subscription.remove();
  }, [listenerChildId, syncChild]);

  const active = activeAssignmentFor(assignments, listenerChildId);
  const activeId = active?.id;
  const contentContext: ContentContext = { installedPacks, isDev: __DEV__, appVersion: '0.1.0' };
  const content = active ? findAssignmentLessonContent(active, installedPacks) : null;
  const onProgress = useCallback((stage: 'briefing' | 'listen' | 'notice' | 'talk' | 'crate') => {
    if (activeId) void recordAssignmentProgress(listenerChildId, activeId, stage);
  }, [activeId, listenerChildId, recordAssignmentProgress]);

  const onMarkComplete = async () => {
    if (!active) return;
    setCompleting(true);
    await completeAssignment(listenerChildId, active.id, newId('mut'), contentContext);
    setCompleting(false);
  };

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>Now</Text>
      </View>
      {syncState?.status === 'offline' || syncState?.pendingCount ? (
        <SignPanel title={syncState.pendingCount ? 'Waiting to sync' : 'Offline'}>
          <Body>
            {syncState.pendingCount
              ? 'Your change is saved on this device. A new lesson can appear only after this device reconnects and the server confirms it.'
              : `Showing the last authorized copy from this device${syncState.lastSyncedAt ? `, synced ${new Date(syncState.lastSyncedAt).toLocaleString()}` : ''}.`}
          </Body>
          <Button label="Try syncing again" variant="secondary" onPress={() => void syncChild(listenerChildId)} />
        </SignPanel>
      ) : null}
      {active && content ? (
        <AssignmentLessonCard
          assignment={active}
          sourceLabel={content.sourceLabel}
          lesson={content.lesson}
          onMarkComplete={() => void onMarkComplete()}
          completing={completing}
          onSaveReflection={async (input) => {
            await addChildReflection(listenerChildId, {
              unitId: active.collectionId,
              collectionId: active.collectionId,
              lessonId: active.lessonId,
              feelings: input.feelings,
              text: input.text,
            });
          }}
          onProgress={onProgress}
        />
      ) : (
        <SignPanel title={syncState?.pendingCount ? 'Waiting for the server' : "You're caught up"}>
          <Body>
            {syncState?.pendingCount
              ? 'Your completion is saved here and will sync when this device reconnects.'
              : 'Your grown-up will send the next lesson.'}
          </Body>
        </SignPanel>
      )}
    </Screen>
  );
}
