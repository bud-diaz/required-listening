import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { AssignmentLessonCard } from '../../../components/AssignmentLessonCard';
import { activeAssignmentFor } from '../../../domain/assignments';
import { findAssignmentLessonContent } from '../../../domain/assignment-content';
import { newId } from '../../../domain/crate';
import { EMPTY_ASSIGNMENTS, useConnectedFamilyStore, type ContentContext } from '../../../stores/connected-family-store';
import { Body, Screen } from '../../../ui/primitives';
import { SignPanel } from '../../../ui/signage';
import { colors, space, type } from '../../../ui/theme';

const CONTENT_CONTEXT: ContentContext = { installedPacks: [], isDev: __DEV__, appVersion: '0.1.0' };

export default function ListenerNowScreen() {
  const listenerChildId = useConnectedFamilyStore((s) => s.listenerChildId)!;
  const assignments = useConnectedFamilyStore((s) => s.assignmentsByChild[listenerChildId] ?? EMPTY_ASSIGNMENTS);
  const reconcileChild = useConnectedFamilyStore((s) => s.reconcileChild);
  const completeAssignment = useConnectedFamilyStore((s) => s.completeAssignment);
  const [completing, setCompleting] = useState(false);
  const syncedOnce = useRef(false);

  useEffect(() => {
    if (syncedOnce.current) return;
    syncedOnce.current = true;
    // Foreground sync: picks up a just-released lesson the same way a real reconnect would.
    void reconcileChild(listenerChildId, CONTENT_CONTEXT);
  }, [listenerChildId, reconcileChild]);

  const active = activeAssignmentFor(assignments, listenerChildId);
  const content = active ? findAssignmentLessonContent(active, []) : null;

  const onMarkComplete = async () => {
    if (!active) return;
    setCompleting(true);
    await completeAssignment(listenerChildId, active.id, newId('mut'), CONTENT_CONTEXT);
    setCompleting(false);
  };

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Text style={[type.display, { color: colors.ink }]}>Now</Text>
      </View>
      {active && content ? (
        <AssignmentLessonCard
          assignment={active}
          sourceLabel={content.sourceLabel}
          lesson={content.lesson}
          onMarkComplete={() => void onMarkComplete()}
          completing={completing}
        />
      ) : (
        <SignPanel title="You're caught up">
          <Body>Your grown-up will send the next lesson.</Body>
        </SignPanel>
      )}
    </Screen>
  );
}
