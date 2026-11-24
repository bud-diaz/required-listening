import { Redirect, useLocalSearchParams } from 'expo-router';
import { AssignmentLessonCard } from '../../../components/AssignmentLessonCard';
import { findAssignmentLessonContent } from '../../../domain/assignment-content';
import { resolveListenerAssignmentAccess } from '../../../domain/assignments';
import { EMPTY_ASSIGNMENTS, useConnectedFamilyStore } from '../../../stores/connected-family-store';
import { useFamilyStore } from '../../../stores/family-store';
import { Body, Screen } from '../../../ui/primitives';

/**
 * Direct/notification-link target. Guards every load with `resolveListenerAssignmentAccess`: a
 * queued, skipped, withdrawn, other-child, or unknown assignment id renders a plain refusal, never
 * the lesson (docs/CONNECTED_FAMILIES_PLAN.md, "Listener surface").
 */
export default function ListenerLessonScreen() {
  const { assignmentId } = useLocalSearchParams<{ assignmentId: string }>();
  const mode = useConnectedFamilyStore((s) => s.mode);
  const listenerChildId = useConnectedFamilyStore((s) => s.listenerChildId);
  const assignments = useConnectedFamilyStore((s) => s.assignmentsByChild[listenerChildId ?? ''] ?? EMPTY_ASSIGNMENTS);
  const installedPacks = useFamilyStore((s) => s.installedPacks);

  if (mode !== 'listener' || !listenerChildId) return <Redirect href="/connect" />;

  const access = resolveListenerAssignmentAccess(assignments, listenerChildId, assignmentId);
  if (!access.ok) {
    return (
      <Screen>
        <Body>This lesson isn’t available right now.</Body>
      </Screen>
    );
  }

  const content = findAssignmentLessonContent(access.assignment, installedPacks);
  if (!content) {
    return (
      <Screen>
        <Body>This lesson’s content couldn’t be found on this device.</Body>
      </Screen>
    );
  }

  return (
    <Screen>
      <AssignmentLessonCard assignment={access.assignment} sourceLabel={content.sourceLabel} lesson={content.lesson} />
    </Screen>
  );
}
