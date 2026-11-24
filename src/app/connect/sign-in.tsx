import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { requestCaregiverOtp, verifyCaregiverOtp } from '../../services/auth-session';
import { getConnectedFamilyRepository } from '../../data/connected-family-session';
import { useConnectedFamilyStore } from '../../stores/connected-family-store';
import { Body, Button, Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignPanel } from '../../ui/signage';
import { colors, space, TOUCH, type } from '../../ui/theme';

/**
 * Caregiver sign-in: email OTP only (docs/CONNECTED_FAMILIES_PHASE0.md). Requires this local
 * Supabase instance's SMTP to actually be wired up to deliver the code — on a stock self-hosted
 * stack with no SMTP configured, `requestCaregiverOtp` will fail with a clear error instead of
 * silently hanging.
 */
export default function CaregiverSignIn() {
  const initCaregiver = useConnectedFamilyStore((s) => s.initCaregiver);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [stage, setStage] = useState<'email' | 'code'>('email');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onRequestCode = async () => {
    if (!email.trim()) {
      setError('Add your email.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await requestCaregiverOtp(email.trim());
      setStage('code');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  const onVerify = async () => {
    setBusy(true);
    setError(null);
    try {
      const session = await verifyCaregiverOtp(email.trim(), code.trim());
      if (!session) throw new Error('Sign-in did not complete. Try requesting a new code.');
      await initCaregiver(getConnectedFamilyRepository(), email.trim());
      router.replace('/caregiver/children');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Grown-up sign-in</Kicker>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>Connected Families</Text>
      </View>
      <RoadDivider />

      {stage === 'email' ? (
        <View style={{ gap: space.sm }}>
          <Body>We’ll email a one-time code. No password to remember.</Body>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
            accessibilityLabel="Email address"
            placeholderTextColor={colors.muted}
            style={{ minHeight: TOUCH, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: space.md, fontSize: 16, color: colors.ink, backgroundColor: colors.paper }}
          />
          <Button label="Send me a code" onPress={() => void onRequestCode()} disabled={busy} />
        </View>
      ) : (
        <View style={{ gap: space.sm }}>
          <SignPanel title="Check your email">
            <Body>Enter the 6-digit code sent to {email}.</Body>
          </SignPanel>
          <TextInput
            value={code}
            onChangeText={setCode}
            placeholder="123456"
            keyboardType="number-pad"
            accessibilityLabel="Verification code"
            placeholderTextColor={colors.muted}
            style={{ minHeight: TOUCH, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: space.md, fontSize: 18, letterSpacing: 2, color: colors.ink, backgroundColor: colors.paper }}
          />
          <Button label="Verify and continue" onPress={() => void onVerify()} disabled={busy || !code} />
          <Button label="Use a different email" variant="ghost" onPress={() => setStage('email')} />
        </View>
      )}

      {error ? (
        <Text accessibilityRole="alert" style={[type.small, { color: colors.danger, fontWeight: '700' }]}>{error}</Text>
      ) : null}
    </Screen>
  );
}
