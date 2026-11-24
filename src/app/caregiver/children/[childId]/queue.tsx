import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { laneAllows, units } from '../../../../content';
import { CORE_COLLECTION_ID } from '../../../../domain/content-ref';
import { activeAssignmentFor, completedAssignmentsFor, queuedAssignmentsFor, type DestinationPolicy } from '../../../../domain/assignments';
import { findAssignmentLessonContent } from '../../../../domain/assignment-content';
import { isAllowedExactDestination, PROVIDER_LABELS, type Provider } from '../../../../lib/links';
import { useFamilyStore } from '../../../../stores/family-store';
import { EMPTY_ASSIGNMENTS, useConnectedFamilyStore, type ContentContext } from '../../../../stores/connected-family-store';
import { Body, Button, Card, Chip, Kicker, Screen } from '../../../../ui/primitives';
import { RoadDivider, SignPanel } from '../../../../ui/signage';
import { colors, space, TOUCH, type } from '../../../../ui/theme';

export default function QueueScreen() {
  const { childId } = useLocalSearchParams<{ childId: string }>();
  const mode = useConnectedFamilyStore((s) => s.mode);
  const children = useConnectedFamilyStore((s) => s.children);
  const installedPacks = useFamilyStore((s) => s.installedPacks);
  const assignments = useConnectedFamilyStore((s) => s.assignmentsByChild[childId] ?? EMPTY_ASSIGNMENTS);
  const approveAndAddAssignment = useConnectedFamilyStore((s) => s.approveAndAddAssignment);
  const reorderAssignment = useConnectedFamilyStore((s) => s.reorderAssignment);
  const reconcileChild = useConnectedFamilyStore((s) => s.reconcileChild);
  const skipAssignment = useConnectedFamilyStore((s) => s.skipAssignment);
  const withdrawAssignment = useConnectedFamilyStore((s) => s.withdrawAssignment);

  const [sourceId, setSourceId] = useState(`${CORE_COLLECTION_ID}:${units[0]?.id ?? ''}`);
  const [lessonId, setLessonId] = useState<string | undefined>(units[0]?.lessons[0]?.id);
  const [releaseMessage, setReleaseMessage] = useState<string | null>(null);
  const [destinationKind, setDestinationKind] = useState<'listen-together' | 'approved-exact'>('listen-together');
  const [provider, setProvider] = useState<Provider>('spotify');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [trackLabel, setTrackLabel] = useState('');
  const [approvalError, setApprovalError] = useState<string | null>(null);

  if (mode !== 'caregiver') return <Redirect href="/connect" />;
  const child = children.find((c) => c.id === childId);
  if (!child) return <Redirect href="/caregiver/children" />;

  const contentContext: ContentContext = { installedPacks, isDev: __DEV__, appVersion: '0.1.0' };
  const sources = [
    ...units.map((unit) => ({
      id: `${CORE_COLLECTION_ID}:${unit.id}`,
      collectionId: CORE_COLLECTION_ID,
      contentVersion: 'v1',
      label: unit.displayName,
      lessons: unit.lessons,
    })),
    ...installedPacks.map((pack) => ({
      id: `${pack.packId}:${pack.packId}`,
      collectionId: pack.packId,
      contentVersion: String(pack.version),
      label: pack.manifest.title,
      lessons: pack.manifest.lessons,
    })),
  ];
  const source = sources.find((item) => item.id === sourceId) ?? sources[0];
  const active = activeAssignmentFor(assignments, childId);
  const queued = queuedAssignmentsFor(assignments, childId);
  const completed = completedAssignmentsFor(assignments, childId);

  const onApproveAndAdd = async () => {
    if (!source || !lessonId) return;
    let destinationPolicy: DestinationPolicy = { kind: 'listen-together' };
    if (destinationKind === 'approved-exact') {
      if (!child.providers.includes(provider)) {
        setApprovalError('Choose one of this listener’s allowed music services.');
        return;
      }
      if (!trackLabel.trim() || !isAllowedExactDestination(destinationUrl.trim(), provider)) {
        setApprovalError('Add a track label and a direct recording URL, not a provider search-results page.');
        return;
      }
      destinationPolicy = {
        kind: 'approved-exact',
        provider,
        url: destinationUrl.trim(),
        trackLabel: trackLabel.trim(),
        approvedAt: new Date().toISOString(),
        approvedBy: 'caregiver',
      };
    }
    await approveAndAddAssignment(
      {
        childId,
        collectionId: source.collectionId,
        lessonId,
        contentVersion: source.contentVersion,
        destinationPolicy,
        approvedBy: 'local-caregiver',
      },
      contentContext
    );
    setApprovalError(null);
    setReleaseMessage(null);
  };

  const onReleaseNow = async () => {
    const result = await reconcileChild(childId, contentContext, { explicitReleaseNow: true });
    setReleaseMessage(
      result.activated ? `Released: ${result.activated.lessonId}` : result.blockReason ? `Blocked: ${result.blockReason}` : 'Nothing to release.'
    );
  };

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>{child.avatar} {child.nickname}</Kicker>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>Approved queue</Text>
      </View>
      <RoadDivider />

      {active ? (
        <SignPanel title="Currently active">
          <Body>{findAssignmentLessonContent(active, installedPacks)?.lesson.title ?? active.lessonId}</Body>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <Button label="Skip and continue" variant="secondary" onPress={() => void skipAssignment(childId, active.id, contentContext)} />
            <Button label="Withdraw and continue" variant="danger" onPress={() => void withdrawAssignment(childId, active.id, contentContext)} />
          </View>
        </SignPanel>
      ) : (
        <Button label="Release now" onPress={() => void onReleaseNow()} disabled={queued.length === 0} />
      )}
      {releaseMessage ? <Body>{releaseMessage}</Body> : null}

      <View style={{ gap: space.sm }}>
        <Kicker>Queued, in release order</Kicker>
        {queued.length === 0 ? <Body>Nothing queued yet.</Body> : null}
        {queued.map((assignment, index) => {
          const content = findAssignmentLessonContent(assignment, installedPacks);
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
                  <Button label="Move earlier" variant="secondary" onPress={() => void reorderAssignment(childId, assignment.id, -1)} />
                  <Button label="Move later" variant="secondary" onPress={() => void reorderAssignment(childId, assignment.id, 1)} />
                  <Button label="Skip" variant="secondary" onPress={() => void skipAssignment(childId, assignment.id, contentContext)} />
                  <Button label="Withdraw" variant="danger" onPress={() => void withdrawAssignment(childId, assignment.id, contentContext)} />
                </View>
              </View>
            </Card>
          );
        })}
      </View>

      {completed.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <Kicker>Completed</Kicker>
          {completed.map((assignment) => (
            <Card key={assignment.id}>
              <View style={{ gap: space.sm }}>
                <Body>{findAssignmentLessonContent(assignment, installedPacks)?.lesson.title ?? assignment.lessonId}</Body>
                <Button
                  label={active ? 'Reopen and replace current lesson' : 'Reopen lesson'}
                  variant="secondary"
                  onPress={() => void useConnectedFamilyStore.getState().reopenAssignment(childId, assignment.id, { replaceActive: Boolean(active) })}
                />
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      <RoadDivider />

      <View style={{ gap: space.sm }}>
        <Kicker>Approve & add a lesson</Kicker>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {sources.map((item) => (
            <Chip
              key={item.id}
              label={item.label}
              selected={sourceId === item.id}
              onPress={() => {
                setSourceId(item.id);
                setLessonId(item.lessons.find((lesson) => laneAllows(child.lane, lesson.minLane))?.id);
              }}
            />
          ))}
        </View>
        {source ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {source.lessons.filter((lesson) => laneAllows(child.lane, lesson.minLane)).map((lesson) => (
              <Chip
                key={lesson.id}
                label={`${lesson.number}. ${lesson.title}`}
                selected={lessonId === lesson.id}
                onPress={() => setLessonId(lesson.id)}
              />
            ))}
          </View>
        ) : null}
        <Kicker>Listen-stage approval</Kicker>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Chip label="Listen together (no link)" selected={destinationKind === 'listen-together'} onPress={() => setDestinationKind('listen-together')} />
          <Chip label="Approve an exact recording" selected={destinationKind === 'approved-exact'} onPress={() => setDestinationKind('approved-exact')} />
        </View>
        {destinationKind === 'approved-exact' ? (
          <View style={{ gap: space.sm }}>
            <Body>Paste the canonical page for one recording. Search-results pages are never released to a Listener.</Body>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {child.providers.map((item) => (
                <Chip key={item} label={PROVIDER_LABELS[item]} selected={provider === item} onPress={() => setProvider(item)} />
              ))}
            </View>
            <TextInput
              value={trackLabel}
              onChangeText={setTrackLabel}
              placeholder="Track and version label"
              accessibilityLabel="Track and version label"
              placeholderTextColor={colors.muted}
              style={{ minHeight: TOUCH, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: space.md, fontSize: 16, color: colors.ink, backgroundColor: colors.paper }}
            />
            <TextInput
              value={destinationUrl}
              onChangeText={setDestinationUrl}
              autoCapitalize="none"
              keyboardType="url"
              placeholder="https:// direct recording URL"
              accessibilityLabel="Exact recording URL"
              placeholderTextColor={colors.muted}
              style={{ minHeight: TOUCH, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: space.md, fontSize: 16, color: colors.ink, backgroundColor: colors.paper }}
            />
          </View>
        ) : (
          <Body>The lesson stays usable, but the Listener will be told to listen with a grown-up.</Body>
        )}
        {approvalError ? <Text accessibilityRole="alert" style={[type.small, { color: colors.danger, fontWeight: '700' }]}>{approvalError}</Text> : null}
        <Button label="Approve & add" onPress={() => void onApproveAndAdd()} disabled={!lessonId} />
      </View>
    </Screen>
  );
}
