import { Text, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { activeAssignmentFor, queuedAssignmentsFor } from '../../../../domain/assignments';
import { findAssignmentLessonContent } from '../../../../domain/assignment-content';
import { EMPTY_ASSIGNMENTS, useConnectedFamilyStore, type ContentContext } from '../../../../stores/connected-family-store';
import { Body, Button, Card, Kicker, Screen } from '../../../../ui/primitives';
import { LANE_INFO } from '../../../../ui/lanes';
import { RoadDivider, SignPanel } from '../../../../ui/signage';
import { colors, space, type } from '../../../../ui/theme';

const CONTENT_CONTEXT: ContentContext = { installedPacks: [], isDev: __DEV__, appVersion: '0.1.0' };

export default function ChildDetailScreen() {
  const { childId } = useLocalSearchParams<{ childId: string }>();
  const mode = useConnectedFamilyStore((s) => s.mode);
  const children = useConnectedFamilyStore((s) => s.children);
  const assignments = useConnectedFamilyStore((s) => s.assignmentsByChild[childId] ?? EMPTY_ASSIGNMENTS);
  const setAutoRelease = useConnectedFamilyStore((s) => s.setAutoRelease);

  if (mode !== 'caregiver') return <Redirect href="/connect" />;
  const child = children.find((c) => c.id === childId);
  if (!child) {
    return (
      <Screen>
        <Body>This child profile wasn’t found on this device.</Body>
        <Button label="Back to Children" variant="secondary" onPress={() => router.replace('/caregiver/children')} />
      </Screen>
    );
  }

  const active = activeAssignmentFor(assignments, childId);
  const queued = queuedAssignmentsFor(assignments, childId);
  const activeContent = active ? findAssignmentLessonContent(active, []) : null;
  const blockedFirst = queued.find((a) => a.blockReason);

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Grown-up mode</Kicker>
        <Text style={[type.display, { color: colors.ink }]}>
          {child.avatar} {child.nickname}
        </Text>
        <Body>{LANE_INFO[child.lane].label} lane</Body>
      </View>
      <RoadDivider />

      <SignPanel title="Up next">
        {active ? (
          <Body>{activeContent ? activeContent.lesson.title : active.lessonId}</Body>
        ) : (
          <Body>
            {queued.length === 0
              ? 'Nothing queued yet.'
              : blockedFirst
                ? `Blocked: ${blockedFirst.blockReason}`
                : 'Nothing released yet.'}
          </Body>
        )}
      </SignPanel>

      <View style={{ gap: space.sm }}>
        <Kicker>Automatic release</Kicker>
        <Body>
          {child.autoReleaseNext
            ? 'On — the next approved lesson releases automatically when this listener completes the current one.'
            : 'Off — you release each lesson yourself.'}
        </Body>
        <Button
          label={child.autoReleaseNext ? 'Turn automatic release off' : 'Turn automatic release on'}
          variant={child.autoReleaseNext ? 'secondary' : 'primary'}
          onPress={() => void setAutoRelease(childId, !child.autoReleaseNext, CONTENT_CONTEXT)}
        />
      </View>

      <Card>
        <View style={{ gap: space.sm }}>
          <Button label="Manage approved queue" onPress={() => router.push(`/caregiver/children/${childId}/queue`)} />
          <Button label="Devices" variant="secondary" onPress={() => router.push(`/caregiver/children/${childId}/devices`)} />
          <Button label="Preview as listener" variant="ghost" onPress={() => router.push(`/caregiver/children/${childId}/preview`)} />
        </View>
      </Card>
    </Screen>
  );
}
