import { useEffect, useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';
import type { Lesson } from '../content/schemas';
import type { DestinationPolicy, LessonAssignment } from '../domain/assignments';
import { listenerCapabilitiesFor } from '../domain/capabilities';
import { FEELINGS } from '../domain/crate';
import { Blocks, Body, Button, Chip, Kicker } from '../ui/primitives';
import { SignPanel } from '../ui/signage';
import { colors, space, TOUCH, type } from '../ui/theme';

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
  onSaveReflection,
  onProgress,
}: {
  assignment: LessonAssignment;
  sourceLabel: string;
  lesson: Lesson;
  /** Omit to render read-only, e.g. for completed lessons or a caregiver preview. */
  onMarkComplete?: () => void;
  completing?: boolean;
  onSaveReflection?: (input: { feelings: string[]; text?: string }) => Promise<void>;
  onProgress?: (stage: 'briefing' | 'listen' | 'notice' | 'talk' | 'crate') => void;
}) {
  const capabilities = listenerCapabilitiesFor(assignment.destinationPolicy);
  const [feelings, setFeelings] = useState<string[]>([]);
  const [reflection, setReflection] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    onProgress?.('briefing');
  }, [onProgress]);

  const toggleFeeling = (feeling: string) => {
    setSaved(false);
    setFeelings((current) => current.includes(feeling)
      ? current.filter((item) => item !== feeling)
      : [...current, feeling]);
  };

  const saveReflection = async () => {
    if (!onSaveReflection || (feelings.length === 0 && !reflection.trim())) return;
    setSaving(true);
    await onSaveReflection({ feelings, text: reflection.trim() || undefined });
    onProgress?.('talk');
    setSaving(false);
    setSaved(true);
  };
  return (
    <View style={{ gap: space.md }}>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.muted}>{sourceLabel}</Kicker>
        <Text accessibilityRole="header" style={[type.h1, { color: colors.ink }]}>{lesson.title}</Text>
      </View>
      <Blocks blocks={lesson.body} />

      <SignPanel title="Listen">
        <ListenAction
          destinationPolicy={assignment.destinationPolicy}
          canOpen={capabilities.canOpenProviderDestination}
          onListened={onProgress ? () => onProgress('listen') : undefined}
        />
      </SignPanel>

      <SignPanel title="Notice">
        <Body>{lesson.notice.text}</Body>
        {onProgress ? <Button label="I noticed something" variant="secondary" onPress={() => onProgress('notice')} /> : null}
      </SignPanel>

      <SignPanel title="Talk">
        <Body>{lesson.talk.text}</Body>
        {onSaveReflection ? (
          <View style={{ gap: space.sm }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
              {FEELINGS.map((feeling) => (
                <Chip key={feeling} label={feeling} selected={feelings.includes(feeling)} onPress={() => toggleFeeling(feeling)} />
              ))}
            </View>
            <TextInput
              value={reflection}
              onChangeText={(value) => { setReflection(value); setSaved(false); }}
              placeholder="Save a thought (optional)"
              accessibilityLabel="Family-visible reflection"
              placeholderTextColor={colors.muted}
              multiline
              maxLength={1000}
              style={{ minHeight: TOUCH * 2, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 6, padding: space.md, fontSize: 16, color: colors.ink, backgroundColor: colors.paper, textAlignVertical: 'top' }}
            />
            <Body>Saved for you and your grown-up.</Body>
            <Button
              label={saved ? 'Saved ✓' : 'Save reflection'}
              disabled={saving || saved || (feelings.length === 0 && !reflection.trim())}
              onPress={() => void saveReflection()}
            />
          </View>
        ) : null}
      </SignPanel>

      {onMarkComplete ? (
        <Button
          label={assignment.state === 'completed' ? 'Completed ✓' : 'Mark this lesson complete'}
          disabled={assignment.state === 'completed' || completing}
          onPress={() => { onProgress?.('crate'); onMarkComplete(); }}
        />
      ) : null}
    </View>
  );
}

function ListenAction({
  destinationPolicy,
  canOpen,
  onListened,
}: {
  destinationPolicy: DestinationPolicy;
  canOpen: boolean;
  onListened?: () => void;
}) {
  if (!canOpen || destinationPolicy.kind !== 'approved-exact') {
    return (
      <View style={{ gap: space.sm }}>
        <Body>Listen together with your grown-up — there’s no approved link for this one yet.</Body>
        {onListened ? <Button label="We listened together" variant="secondary" onPress={onListened} /> : null}
      </View>
    );
  }
  return (
    <Button
      label={`Open ${destinationPolicy.trackLabel}`}
      onPress={() => { onListened?.(); void Linking.openURL(destinationPolicy.url); }}
    />
  );
}
