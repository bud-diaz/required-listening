import { useState } from 'react';
import { Text, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { activeAssignmentFor, queuedAssignmentsFor } from '../../../../domain/assignments';
import { findAssignmentLessonContent } from '../../../../domain/assignment-content';
import {
  EMPTY_ASSIGNMENTS,
  EMPTY_CRATE,
  EMPTY_REFLECTIONS,
  EMPTY_SHARED_COLLECTIONS,
  useConnectedFamilyStore,
  type ContentContext,
} from '../../../../stores/connected-family-store';
import { useFamilyStore } from '../../../../stores/family-store';
import { Body, Button, Card, Kicker, Screen } from '../../../../ui/primitives';
import { LANE_INFO } from '../../../../ui/lanes';
import { RoadDivider, SignPanel } from '../../../../ui/signage';
import { colors, space, type } from '../../../../ui/theme';

export default function ChildDetailScreen() {
  const { childId } = useLocalSearchParams<{ childId: string }>();
  const mode = useConnectedFamilyStore((s) => s.mode);
  const children = useConnectedFamilyStore((s) => s.children);
  const assignments = useConnectedFamilyStore((s) => s.assignmentsByChild[childId] ?? EMPTY_ASSIGNMENTS);
  const syncState = useConnectedFamilyStore((s) => s.syncByChild[childId]);
  const crate = useConnectedFamilyStore((s) => s.crateByChild[childId] ?? EMPTY_CRATE);
  const reflections = useConnectedFamilyStore((s) => s.reflectionsByChild[childId] ?? EMPTY_REFLECTIONS);
  const sharedCollections = useConnectedFamilyStore((s) => s.sharedCollectionsByChild[childId] ?? EMPTY_SHARED_COLLECTIONS);
  const setAutoRelease = useConnectedFamilyStore((s) => s.setAutoRelease);
  const setMusicLibrarySharing = useConnectedFamilyStore((s) => s.setMusicLibrarySharing);
  const unshareMusicCollection = useConnectedFamilyStore((s) => s.unshareMusicCollection);
  const syncChild = useConnectedFamilyStore((s) => s.syncChild);
  const installedPacks = useFamilyStore((s) => s.installedPacks);
  const [confirmAutoRelease, setConfirmAutoRelease] = useState(false);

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
  const activeContent = active ? findAssignmentLessonContent(active, installedPacks) : null;
  const blockedFirst = queued.find((a) => a.blockReason);
  const nextContent = queued[0] ? findAssignmentLessonContent(queued[0], installedPacks) : null;
  const contentContext: ContentContext = { installedPacks, isDev: __DEV__, appVersion: '0.1.0' };

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Grown-up mode</Kicker>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>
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
      <Body>
        {syncState?.lastSyncedAt
          ? `Last successful device sync: ${new Date(syncState.lastSyncedAt).toLocaleString()}.`
          : 'No successful listener sync yet.'}
        {syncState?.pendingCount ? ` ${syncState.pendingCount} change${syncState.pendingCount === 1 ? '' : 's'} waiting to sync.` : ''}
      </Body>
      <Button label="Refresh status" variant="ghost" onPress={() => void syncChild(childId)} />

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
          onPress={() => {
            if (!child.autoReleaseNext && !active && queued.length > 0) setConfirmAutoRelease(true);
            else void setAutoRelease(childId, !child.autoReleaseNext, contentContext);
          }}
        />
        {confirmAutoRelease ? (
          <Card>
            <View style={{ gap: space.sm }}>
              <Body>
                Turning this on will release {nextContent?.lesson.title ?? queued[0]?.lessonId} immediately because no lesson is active.
                Only lessons already in Approved queue can be released automatically.
              </Body>
              <Button label="Turn on and release it" onPress={() => { setConfirmAutoRelease(false); void setAutoRelease(childId, true, contentContext); }} />
              <Button label="Cancel" variant="ghost" onPress={() => setConfirmAutoRelease(false)} />
            </View>
          </Card>
        ) : null}
      </View>

      <View style={{ gap: space.sm }}>
        <Kicker>Music library sharing</Kicker>
        <Body>
          {child.shareMusicLibrary
            ? `On — collections you share from My Collections reach ${child.nickname}'s own device.`
            : `Off — nothing shared with ${child.nickname} is visible on their device right now.`}
        </Body>
        <Button
          label={child.shareMusicLibrary ? 'Turn sharing off for this listener' : 'Turn sharing on for this listener'}
          variant={child.shareMusicLibrary ? 'secondary' : 'primary'}
          onPress={() => void setMusicLibrarySharing(childId, !child.shareMusicLibrary)}
        />
        {sharedCollections.length === 0 ? (
          <Body>No collections shared with {child.nickname} yet. Share one from a collection in My Collections.</Body>
        ) : (
          sharedCollections.map((collection) => (
            <Card key={collection.id}>
              <View style={{ gap: space.xs }}>
                <Body>{collection.name} — {collection.items.length} item{collection.items.length === 1 ? '' : 's'}</Body>
                <Button
                  label="Stop sharing this collection"
                  variant="ghost"
                  onPress={() => void unshareMusicCollection(childId, collection.id)}
                />
              </View>
            </Card>
          ))
        )}
      </View>

      <Card>
        <View style={{ gap: space.sm }}>
          <Button label="Manage approved queue" onPress={() => router.push(`/caregiver/children/${childId}/queue`)} />
          <Button label="Devices" variant="secondary" onPress={() => router.push(`/caregiver/children/${childId}/devices`)} />
          <Button label="Preview as listener" variant="ghost" onPress={() => router.push(`/caregiver/children/${childId}/preview`)} />
        </View>
      </Card>

      <View style={{ gap: space.sm }}>
        <Kicker>Listener activity</Kicker>
        <Body>{crate.length} crate entr{crate.length === 1 ? 'y' : 'ies'} · {reflections.length} family-visible reflection{reflections.length === 1 ? '' : 's'}</Body>
        {reflections.map((reflection) => (
          <Card key={reflection.id}>
            <View style={{ gap: space.xs }}>
              <Body>{reflection.feelings.join(', ') || 'Saved thought'}</Body>
              {reflection.text ? <Body>{reflection.text}</Body> : null}
              <Text style={[type.small, { color: colors.muted }]}>{reflection.lessonId}</Text>
            </View>
          </Card>
        ))}
        {crate.map((entry) => (
          <Card key={entry.id}>
            <Body>{entry.title} — {entry.artist}</Body>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
