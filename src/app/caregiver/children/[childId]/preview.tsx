import { Text, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { AssignmentLessonCard } from '../../../../components/AssignmentLessonCard';
import { activeAssignmentFor } from '../../../../domain/assignments';
import { findAssignmentLessonContent } from '../../../../domain/assignment-content';
import { EMPTY_ASSIGNMENTS, useConnectedFamilyStore } from '../../../../stores/connected-family-store';
import { useFamilyStore } from '../../../../stores/family-store';
import { Body, Screen } from '../../../../ui/primitives';
import { RoadDivider, SignPanel } from '../../../../ui/signage';
import { colors, space, type } from '../../../../ui/theme';

/**
 * "Preview as listener" (plan: "uses the same selector and UI as Listener mode without changing
 * the caregiver device's membership"). `onMarkComplete` is intentionally omitted so a caregiver
 * can't accidentally complete the real assignment from a preview.
 */
export default function PreviewAsListenerScreen() {
  const { childId } = useLocalSearchParams<{ childId: string }>();
  const mode = useConnectedFamilyStore((s) => s.mode);
  const children = useConnectedFamilyStore((s) => s.children);
  const assignments = useConnectedFamilyStore((s) => s.assignmentsByChild[childId] ?? EMPTY_ASSIGNMENTS);
  const installedPacks = useFamilyStore((s) => s.installedPacks);

  if (mode !== 'caregiver') return <Redirect href="/connect" />;
  const child = children.find((c) => c.id === childId);
  if (!child) return <Redirect href="/caregiver/children" />;

  const active = activeAssignmentFor(assignments, childId);
  const content = active ? findAssignmentLessonContent(active, installedPacks) : null;

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>Preview: {child.nickname}’s “Now” screen</Text>
        <Body>Read-only. Actions here don’t affect the real listener device.</Body>
      </View>
      <RoadDivider />
      {active && content ? (
        <AssignmentLessonCard assignment={active} sourceLabel={content.sourceLabel} lesson={content.lesson} />
      ) : (
        <SignPanel title="Waiting">
          <Body>You’re caught up — your grown-up will send the next lesson.</Body>
        </SignPanel>
      )}
    </Screen>
  );
}
