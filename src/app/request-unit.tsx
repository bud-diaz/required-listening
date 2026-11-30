import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { router } from 'expo-router';
import type { Lane } from '../content/schemas';
import {
  LISTENER_AGES,
  REQUEST_TYPES,
  UNIT_REQUEST_FAILURE_COPY,
  UNIT_REQUEST_LIMITS,
  validateUnitRequest,
  type ListenerAge,
  type RequestType,
} from '../domain/unit-requests';
import { newUnitRequestId, submitUnitRequest } from '../services/unit-requests';
import { isSupabaseConfigured } from '../services/supabase-client';
import { useFamilyStore } from '../stores/family-store';
import { Button, Chip, Kicker, Screen } from '../ui/primitives';
import { LANE_INFO } from '../ui/lanes';
import { RoadDivider, SignPanel } from '../ui/signage';
import { colors, space, TOUCH, type } from '../ui/theme';

const SUBJECT_PLACEHOLDER: Record<RequestType, string> = {
  artist: 'e.g. Missy Elliott',
  album: 'e.g. The Miseducation of Lauryn Hill',
  'genre-era': 'e.g. 70s Philly soul',
  theme: 'e.g. Songs about cities',
  other: 'Tell us what you have in mind',
};

/** Families suggest an artist, album, era or theme they'd like to see as a future unit. */
export default function RequestUnitScreen() {
  const familyLane = useFamilyStore((s) => s.settings?.lane);
  const [requestType, setRequestType] = useState<RequestType>('artist');
  const [subject, setSubject] = useState('');
  const [why, setWhy] = useState('');
  const [mustHear, setMustHear] = useState('');
  const [listenerAge, setListenerAge] = useState<ListenerAge | undefined>();
  const [lane, setLane] = useState<Lane | undefined>(familyLane);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const requestId = useRef(newUnitRequestId());

  const reset = () => {
    setRequestType('artist');
    setSubject('');
    setWhy('');
    setMustHear('');
    setListenerAge(undefined);
    setLane(familyLane);
    setError(null);
    setSent(false);
    requestId.current = newUnitRequestId();
  };

  const onSubmit = async () => {
    const validation = validateUnitRequest({
      requestType,
      subject,
      why,
      mustHear,
      listenerAge,
      lane,
      contactName,
      contactEmail,
    });
    if (!validation.ok) {
      setError(validation.message);
      return;
    }
    setError(null);
    setSending(true);
    const result = await submitUnitRequest(validation.draft, requestId.current);
    setSending(false);
    if (result.ok) setSent(true);
    else setError(UNIT_REQUEST_FAILURE_COPY[result.reason]);
  };

  if (sent) {
    return (
      <Screen>
        <SignPanel tone="yellow" title="Request received">
          <Text style={[type.body, { color: colors.ink, fontWeight: '700' }]}>
            Thanks! “{subject.trim()}” is on the list for the Required Listening team to consider.
          </Text>
          <Text style={[type.small, { color: colors.ink }]}>
            We read every request. New units arrive as Lesson Packs.
          </Text>
          <Button label="Back to About" onPress={() => router.back()} />
          <Button label="Suggest another" variant="secondary" onPress={reset} />
        </SignPanel>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Help build the route</Kicker>
        <Text style={[type.display, { color: colors.ink }]}>Suggest an artist</Text>
        <Text style={[type.small, { color: colors.ink }]}>
          Who should the next unit be about? This form sends only what you type here to the Required Listening
          team. Nothing else from your family’s data is included.
        </Text>
      </View>
      <RoadDivider />

      {!isSupabaseConfigured ? (
        <SignPanel tone="warning" title="Not available in this build">
          <Text style={[type.small, { color: colors.ink }]}>{UNIT_REQUEST_FAILURE_COPY['not-configured']}</Text>
        </SignPanel>
      ) : null}

      <Field label="What kind of request?">
        <View style={styles.chips}>
          {REQUEST_TYPES.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={requestType === option.value}
              onPress={() => setRequestType(option.value)}
            />
          ))}
        </View>
      </Field>

      <Field label={requestType === 'artist' ? 'Artist' : 'Artist or topic'} required>
        <Input
          value={subject}
          onChangeText={setSubject}
          placeholder={SUBJECT_PLACEHOLDER[requestType]}
          accessibilityLabel="Artist or topic"
          maxLength={UNIT_REQUEST_LIMITS.subject}
          autoCapitalize="words"
          returnKeyType="next"
        />
      </Field>

      <Field label="Why should families hear it?" hint="What makes it a banger worth passing down?">
        <Input
          value={why}
          onChangeText={setWhy}
          placeholder="Their influence, a story behind it, why your family loves it…"
          accessibilityLabel="Why should families hear it"
          maxLength={UNIT_REQUEST_LIMITS.why}
          multiline
          style={styles.multiline}
        />
      </Field>

      <Field label="Must-hear tracks or albums" hint="Up to a few starting points.">
        <Input
          value={mustHear}
          onChangeText={setMustHear}
          placeholder="Song or album titles"
          accessibilityLabel="Must-hear tracks or albums"
          maxLength={UNIT_REQUEST_LIMITS.mustHear}
          multiline
          style={styles.multilineShort}
        />
      </Field>

      <Field label="Who’s listening?" hint="Helps us pitch the unit for the right ages.">
        <View style={styles.chips}>
          {LISTENER_AGES.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={listenerAge === option.value}
              onPress={() => setListenerAge(listenerAge === option.value ? undefined : option.value)}
            />
          ))}
        </View>
        <Text style={[type.small, styles.subLabel]}>Listening lane</Text>
        <View style={styles.chips}>
          {(Object.keys(LANE_INFO) as Lane[]).map((value) => (
            <Chip
              key={value}
              label={LANE_INFO[value].label}
              selected={lane === value}
              onPress={() => setLane(lane === value ? undefined : value)}
            />
          ))}
        </View>
      </Field>

      <Field label="Your name and email (optional)" hint="Only used if we need to follow up about this request.">
        <Input
          value={contactName}
          onChangeText={setContactName}
          placeholder="First name"
          accessibilityLabel="Your name, optional"
          maxLength={UNIT_REQUEST_LIMITS.contactName}
          autoComplete="given-name"
          textContentType="givenName"
        />
        <Input
          value={contactEmail}
          onChangeText={setContactEmail}
          placeholder="you@example.com"
          accessibilityLabel="Your email, optional"
          maxLength={UNIT_REQUEST_LIMITS.contactEmail}
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
        />
      </Field>

      {error ? (
        <Text accessibilityRole="alert" style={[type.small, styles.error]}>
          {error}
        </Text>
      ) : null}
      <Button
        label={sending ? 'Sending…' : 'Send request'}
        disabled={sending || !isSupabaseConfigured}
        onPress={() => void onSubmit()}
      />
    </Screen>
  );
}

function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ gap: 2 }}>
        <Kicker color={colors.ink}>{required ? `${label} *` : label}</Kicker>
        {hint ? <Text style={[type.small, { color: colors.muted }]}>{hint}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function Input({ style, ...props }: TextInputProps) {
  return <TextInput {...props} placeholderTextColor={colors.muted} style={[styles.input, style]} />;
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  subLabel: { color: colors.ink, fontWeight: '800' },
  input: {
    minHeight: TOUCH,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: 6,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.paper,
  },
  multiline: { minHeight: 110, textAlignVertical: 'top' },
  multilineShort: { minHeight: 72, textAlignVertical: 'top' },
  error: { color: colors.danger, fontWeight: '700' },
});
