import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { getConnectedFamilyRepository } from '../../data/connected-family-session';
import { useConnectedFamilyStore } from '../../stores/connected-family-store';
import { Body, Button, Chip, Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignPanel } from '../../ui/signage';
import { colors, space, TOUCH, type } from '../../ui/theme';

/**
 * Pairing demo. Phase 1 has no second physical device and no Universal Links yet, so this one
 * screen plays both parts: the caregiver generates a code, and the listener side below enters it.
 * The lifecycle (claim → explicit caregiver approval → device membership) is the real thing Phase 2
 * builds on; only the "two screens on two phones" part is simulated here.
 */
export default function PairScreen() {
  const { childId: paramChildId } = useLocalSearchParams<{ childId?: string }>();
  const mode = useConnectedFamilyStore((s) => s.mode);
  const children = useConnectedFamilyStore((s) => s.children);
  const pendingChallenge = useConnectedFamilyStore((s) => s.pendingChallenge);
  const startPairing = useConnectedFamilyStore((s) => s.startPairing);
  const cancelPairing = useConnectedFamilyStore((s) => s.cancelPairing);
  const claimPairing = useConnectedFamilyStore((s) => s.claimPairing);
  const approvePairing = useConnectedFamilyStore((s) => s.approvePairing);
  const rejectPairing = useConnectedFamilyStore((s) => s.rejectPairing);
  const initListener = useConnectedFamilyStore((s) => s.initListener);

  const [selectedChildId, setSelectedChildId] = useState(paramChildId ?? children[0]?.id);
  const [enteredCode, setEnteredCode] = useState('');
  const [deviceLabel, setDeviceLabel] = useState("Listener's device");
  const [claimError, setClaimError] = useState<string | null>(null);
  const [approvedDeviceId, setApprovedDeviceId] = useState<string | null>(null);

  if (mode !== 'caregiver') {
    return (
      <Screen>
        <SignPanel title="Set up Connected Families first">
          <Body>A grown-up needs to set up Connected Families and add a child before pairing a device.</Body>
          <Button label="Go set that up" onPress={() => router.replace('/connect')} />
        </SignPanel>
      </Screen>
    );
  }

  const onGenerate = async () => {
    if (!selectedChildId) return;
    setClaimError(null);
    setApprovedDeviceId(null);
    await startPairing(selectedChildId);
  };

  const onClaim = async () => {
    if (!pendingChallenge) return;
    const deviceId = `device_${Date.now().toString(36)}`;
    const result = await claimPairing(pendingChallenge.id, enteredCode, deviceId);
    setClaimError(result.ok ? null : describeClaimFailure(result.reason));
  };

  const onApprove = async () => {
    const membership = await approvePairing(deviceLabel);
    if (membership) setApprovedDeviceId(membership.id);
  };

  const onContinueAsListener = async () => {
    if (!selectedChildId || !approvedDeviceId) return;
    await initListener(getConnectedFamilyRepository(), selectedChildId, approvedDeviceId);
    router.replace('/listener');
  };

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Pairing</Kicker>
        <Text style={[type.display, { color: colors.ink }]}>Connect a listener device</Text>
      </View>
      <RoadDivider />

      <View style={{ gap: space.sm }}>
        <Kicker>1 · Grown-up: choose a child and generate a code</Kicker>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {children.map((child) => (
            <Chip
              key={child.id}
              label={`${child.avatar} ${child.nickname}`}
              selected={selectedChildId === child.id}
              onPress={() => setSelectedChildId(child.id)}
            />
          ))}
        </View>
        {children.length === 0 ? (
          <Body>Add a child first on the Children screen.</Body>
        ) : pendingChallenge ? (
          <SignPanel title="Pairing code">
            <Text style={[type.display, { color: colors.ink, letterSpacing: 4 }]}>{pendingChallenge.code}</Text>
            <Body>
              Confirmation phrase: <Text style={{ fontWeight: '800' }}>{pendingChallenge.confirmationPhrase}</Text>
            </Body>
            <Body>Expires 10 minutes after it was created. Enter this on the listener’s device below.</Body>
            <Button label="Cancel this code" variant="ghost" onPress={() => void cancelPairing()} />
          </SignPanel>
        ) : (
          <Button label="Generate pairing code" onPress={() => void onGenerate()} disabled={!selectedChildId} />
        )}
      </View>

      <RoadDivider />

      <View style={{ gap: space.sm }}>
        <Kicker>2 · Listener device: enter the code</Kicker>
        <TextInput
          value={enteredCode}
          onChangeText={setEnteredCode}
          placeholder="6-character code"
          autoCapitalize="characters"
          accessibilityLabel="Pairing code"
          placeholderTextColor={colors.muted}
          style={{ minHeight: TOUCH, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: space.md, fontSize: 18, letterSpacing: 2, color: colors.ink, backgroundColor: colors.paper }}
        />
        <TextInput
          value={deviceLabel}
          onChangeText={setDeviceLabel}
          placeholder="Device name (e.g. Kid's iPad)"
          accessibilityLabel="Device name"
          placeholderTextColor={colors.muted}
          style={{ minHeight: TOUCH, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: space.md, fontSize: 16, color: colors.ink, backgroundColor: colors.paper }}
        />
        <Button label="Connect" onPress={() => void onClaim()} disabled={!pendingChallenge || !enteredCode} />
        {claimError ? (
          <Text accessibilityRole="alert" style={[type.small, { color: colors.danger, fontWeight: '700' }]}>{claimError}</Text>
        ) : null}
        {pendingChallenge?.status === 'claimed' ? (
          <SignPanel title="Waiting for the grown-up to approve">
            <Body>A device claimed this code. The pairing secret alone never grants access — approve it below.</Body>
            <Button label="Approve this device" onPress={() => void onApprove()} />
            <Button label="Reject" variant="danger" onPress={() => void rejectPairing()} />
          </SignPanel>
        ) : null}
        {approvedDeviceId ? (
          <SignPanel title="Device approved">
            <Body>This device is now an active listener for the selected child.</Body>
            <Button label="Continue as the listener" onPress={() => void onContinueAsListener()} />
          </SignPanel>
        ) : null}
      </View>
    </Screen>
  );
}

function describeClaimFailure(reason: 'expired' | 'wrong-code' | 'rate-limited' | 'already-claimed'): string {
  switch (reason) {
    case 'expired':
      return 'This code expired. Ask your grown-up to generate a new one.';
    case 'wrong-code':
      return "That code doesn't match. Check it and try again.";
    case 'rate-limited':
      return 'Too many tries. Ask your grown-up to generate a new code.';
    case 'already-claimed':
      return 'This code was already used.';
  }
}
