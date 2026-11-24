import { Linking, Text, View } from 'react-native';
import type { Lesson } from '../content/schemas';
import type { DestinationPolicy, LessonAssignment } from '../domain/assignments';
import { listenerCapabilitiesFor } from '../domain/capabilities';
import { Blocks, Body, Button, Kicker } from '../ui/primitives';
import { SignPanel } from '../ui/signage';
import { colors, space, type } from '../ui/theme';

/**
 * Read-only lesson view for Listener mode and the caregiver's "Preview as listener": the same
 * content the full `LessonFlow` shows, minus anything that writes to local family data. Used by
 * the Now tab, the completed-lesson replay route, and the direct-link route.
 */
export function AssignmentLessonCard({
  assignment,
  sourceLabel,
  lesson,
  onMarkComplete,
  completing,
}: {
  assignment: LessonAssignment;
  sourceLabel: string;
  lesson: Lesson;
  /** Omit to render read-only, e.g. for completed lessons or a caregiver preview. */
  onMarkComplete?: () => void;
  completing?: boolean;
}) {
  const capabilities = listenerCapabilitiesFor(assignment.destinationPolicy);
  return (
    <View style={{ gap: space.md }}>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.muted}>{sourceLabel}</Kicker>
        <Text style={[type.h1, { color: colors.ink }]}>{lesson.title}</Text>
      </View>
      <Blocks blocks={lesson.body} />

      <SignPanel title="Listen">
        <ListenAction destinationPolicy={assignment.destinationPolicy} canOpen={capabilities.canOpenProviderDestination} />
      </SignPanel>

      <SignPanel title="Notice">
        <Body>{lesson.notice.text}</Body>
      </SignPanel>

      <SignPanel title="Talk">
        <Body>{lesson.talk.text}</Body>
      </SignPanel>

      {onMarkComplete ? (
        <Button
          label={assignment.state === 'completed' ? 'Completed ✓' : 'Mark this lesson complete'}
          disabled={assignment.state === 'completed' || completing}
          onPress={onMarkComplete}
        />
      ) : null}
    </View>
  );
}

function ListenAction({ destinationPolicy, canOpen }: { destinationPolicy: DestinationPolicy; canOpen: boolean }) {
  if (!canOpen || destinationPolicy.kind !== 'approved-exact') {
    return <Body>Listen together with your grown-up — there’s no approved link for this one yet.</Body>;
  }
  return (
    <Button
      label={`Open ${destinationPolicy.trackLabel}`}
      onPress={() => void Linking.openURL(destinationPolicy.url)}
    />
  );
}
