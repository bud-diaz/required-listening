import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { completedAssignmentsFor } from '../../../domain/assignments';
import { findAssignmentLessonContent } from '../../../domain/assignment-content';
import { EMPTY_ASSIGNMENTS, useConnectedFamilyStore } from '../../../stores/connected-family-store';
import { useFamilyStore } from '../../../stores/family-store';
import { Body, Button, Card, Screen } from '../../../ui/primitives';
import { colors, space, type } from '../../../ui/theme';

export default function ListenerCompletedScreen() {
  const listenerChildId = useConnectedFamilyStore((s) => s.listenerChildId)!;
  const assignments = useConnectedFamilyStore((s) => s.assignmentsByChild[listenerChildId] ?? EMPTY_ASSIGNMENTS);
  const installedPacks = useFamilyStore((s) => s.installedPacks);
  const completed = completedAssignmentsFor(assignments, listenerChildId);

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>Completed</Text>
      </View>
      {completed.length === 0 ? <Body>Nothing completed yet.</Body> : null}
      {completed.map((assignment) => {
        const content = findAssignmentLessonContent(assignment, installedPacks);
        return (
          <Card key={assignment.id}>
            <View style={{ gap: space.xs }}>
              <Text style={[type.body, { color: colors.ink, fontWeight: '700' }]}>
                {content?.lesson.title ?? assignment.lessonId}
              </Text>
              <Text style={[type.small, { color: colors.muted }]}>
                {assignment.completedAt ? new Date(assignment.completedAt).toLocaleDateString() : ''}
              </Text>
              <Button
                label="Replay"
                variant="secondary"
                onPress={() => router.push(`/listener/lesson/${assignment.id}`)}
              />
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}
