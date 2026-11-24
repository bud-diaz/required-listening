import { useState } from 'react';
import { Text, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { units } from '../../../../content';
import { CORE_COLLECTION_ID } from '../../../../domain/content-ref';
import { activeAssignmentFor, queuedAssignmentsFor } from '../../../../domain/assignments';
import { findAssignmentLessonContent } from '../../../../domain/assignment-content';
import { EMPTY_ASSIGNMENTS, useConnectedFamilyStore, type ContentContext } from '../../../../stores/connected-family-store';
import { Body, Button, Card, Chip, Kicker, Screen } from '../../../../ui/primitives';
import { RoadDivider, SignPanel } from '../../../../ui/signage';
import { colors, space, type } from '../../../../ui/theme';

const CONTENT_CONTEXT: ContentContext = { installedPacks: [], isDev: __DEV__, appVersion: '0.1.0' };

export default function QueueScreen() {
  const { childId } = useLocalSearchParams<{ childId: string }>();
  const mode = useConnectedFamilyStore((s) => s.mode);
  const children = useConnectedFamilyStore((s) => s.children);
  const assignments = useConnectedFamilyStore((s) => s.assignmentsByChild[childId] ?? EMPTY_ASSIGNMENTS);
  const approveAndAddAssignment = useConnectedFamilyStore((s) => s.approveAndAddAssignment);
  const reorderAssignment = useConnectedFamilyStore((s) => s.reorderAssignment);
  const reconcileChild = useConnectedFamilyStore((s) => s.reconcileChild);
  const skipAssignment = useConnectedFamilyStore((s) => s.skipAssignment);
  const withdrawAssignment = useConnectedFamilyStore((s) => s.withdrawAssignment);

  const [unitId, setUnitId] = useState(units[0]?.id);
  const [lessonId, setLessonId] = useState<string | undefined>(units[0]?.lessons[0]?.id);
  const [releaseMessage, setReleaseMessage] = useState<string | null>(null);

  if (mode !== 'caregiver') return <Redirect href="/connect" />;
  const child = children.find((c) => c.id === childId);
  if (!child) return <Redirect href="/caregiver/children" />;

  const unit = units.find((u) => u.id === unitId);
  const active = activeAssignmentFor(assignments, childId);
  const queued = queuedAssignmentsFor(assignments, childId);

  const onApproveAndAdd = async () => {
    if (!unitId || !lessonId) return;
    await approveAndAddAssignment(
      {
        childId,
        collectionId: CORE_COLLECTION_ID,
        lessonId,
        contentVersion: 'v1',
        destinationPolicy: { kind: 'listen-together' },
        approvedBy: 'local-caregiver',
      },
      CONTENT_CONTEXT
    );
    setReleaseMessage(null);
  };

  const onReleaseNow = async () => {
    const result = await reconcileChild(childId, CONTENT_CONTEXT, { explicitReleaseNow: true });
    setReleaseMessage(
      result.activated ? `Released: ${result.activated.lessonId}` : result.blockReason ? `Blocked: ${result.blockReason}` : 'Nothing to release.'
    );
  };

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>{child.avatar} {child.nickname}</Kicker>
        <Text style={[type.display, { color: colors.ink }]}>Approved queue</Text>
      </View>
      <RoadDivider />

      {active ? (
        <SignPanel title="Currently active">
          <Body>{findAssignmentLessonContent(active, [])?.lesson.title ?? active.lessonId}</Body>
        </SignPanel>
      ) : (
        <Button label="Release now" onPress={() => void onReleaseNow()} disabled={queued.length === 0} />
      )}
      {releaseMessage ? <Body>{releaseMessage}</Body> : null}

      <View style={{ gap: space.sm }}>
        <Kicker>Queued, in release order</Kicker>
        {queued.length === 0 ? <Body>Nothing queued yet.</Body> : null}
        {queued.map((assignment, index) => {
          const content = findAssignmentLessonContent(assignment, []);
          return (
            <Card key={assignment.id}>
              <View style={{ gap: space.xs }}>
                <Text style={[type.body, { color: colors.ink, fontWeight: '700' }]}>
                  {index + 1}. {content?.lesson.title ?? assignment.lessonId}
                </Text>
                {assignment.blockReason ? (
                  <Text style={[type.small, { color: colors.danger, fontWeight: '700' }]}>Blocked: {assignment.blockReason}</Text>
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                  <Button label="↑" variant="secondary" onPress={() => void reorderAssignment(childId, assignment.id, -1)} />
                  <Button label="↓" variant="secondary" onPress={() => void reorderAssignment(childId, assignment.id, 1)} />
                  <Button label="Skip" variant="secondary" onPress={() => void skipAssignment(childId, assignment.id, CONTENT_CONTEXT)} />
                  <Button label="Withdraw" variant="danger" onPress={() => void withdrawAssignment(childId, assignment.id, CONTENT_CONTEXT)} />
                </View>
              </View>
            </Card>
          );
        })}
      </View>

      <RoadDivider />

      <View style={{ gap: space.sm }}>
        <Kicker>Approve & add a lesson</Kicker>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {units.map((u) => (
            <Chip
              key={u.id}
              label={u.displayName}
              selected={unitId === u.id}
              onPress={() => {
                setUnitId(u.id);
                setLessonId(u.lessons[0]?.id);
              }}
            />
          ))}
        </View>
        {unit ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {unit.lessons.map((lesson) => (
              <Chip
                key={lesson.id}
                label={`${lesson.number}. ${lesson.title}`}
                selected={lessonId === lesson.id}
                onPress={() => setLessonId(lesson.id)}
              />
            ))}
          </View>
        ) : null}
        <Body>New lessons start as “listen together” — approving an exact listening link comes in a later phase.</Body>
        <Button label="Approve & add" onPress={() => void onApproveAndAdd()} disabled={!lessonId} />
      </View>
    </Screen>
  );
}
