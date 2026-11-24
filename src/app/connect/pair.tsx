import { useEffect, useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import { useConnectedFamilyStore } from '../../stores/connected-family-store';
import { Body, Button, Chip, Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignPanel } from '../../ui/signage';
import { colors, space, type } from '../../ui/theme';

const POLL_INTERVAL_MS = 2500;

export function pairingDeepLink(code: string): string {
  return `https://paperweighthq.com/connect/join?code=${encodeURIComponent(code)}`;
}

/**
 * Caregiver side of real pairing: generate a code (shown as text and a QR), then poll the
 * challenge's status until a device claims it (docs/CONNECTED_FAMILIES_PLAN.md: "Begin with
 * foreground/pull-to-refresh sync" — no Realtime subscription yet).
 */
export default function PairScreen() {
  const { childId: paramChildId } = useLocalSearchParams<{ childId?: string }>();
  const mode = useConnectedFamilyStore((s) => s.mode);
  const children = useConnectedFamilyStore((s) => s.children);
  const pendingChallenge = useConnectedFamilyStore((s) => s.pendingChallenge);
  const startPairing = useConnectedFamilyStore((s) => s.startPairing);
  const refreshPairingStatus = useConnectedFamilyStore((s) => s.refreshPairingStatus);
  const cancelPairing = useConnectedFamilyStore((s) => s.cancelPairing);
  const approvePairing = useConnectedFamilyStore((s) => s.approvePairing);
  const rejectPairing = useConnectedFamilyStore((s) => s.rejectPairing);

  const [selectedChildId, setSelectedChildId] = useState(paramChildId ?? children[0]?.id);
  const [deviceLabel, setDeviceLabel] = useState("Listener's device");
  const [approvedMessage, setApprovedMessage] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!pendingChallenge || pendingChallenge.status !== 'pending') {
      if (pollRef.current) clearInterval(pollRef.current);
      return;
    }
    pollRef.current = setInterval(() => void refreshPairingStatus(), POLL_INTERVAL_MS);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [pendingChallenge, refreshPairingStatus]);

  if (mode !== 'caregiver') {
    return (
      <Screen>
        <SignPanel title="Set up Connected Families first">
          <Body>A grown-up needs to set up Connected Families and add a child before pairing a device.</Body>
        </SignPanel>
      </Screen>
    );
  }

  const onGenerate = async () => {
    if (!selectedChildId) return;
    setApprovedMessage(null);
    await startPairing(selectedChildId);
  };

  const onApprove = async () => {
    const membership = await approvePairing(deviceLabel);
    if (membership) setApprovedMessage(`${deviceLabel} is now connected.`);
  };

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Pairing</Kicker>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>Connect a listener device</Text>
      </View>
      <RoadDivider />

      <View style={{ gap: space.sm }}>
        <Kicker>Choose a child</Kicker>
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
        ) : !pendingChallenge || pendingChallenge.status === 'rejected' || pendingChallenge.status === 'cancelled' || pendingChallenge.status === 'expired' ? (
          <Button label="Generate pairing code" onPress={() => void onGenerate()} disabled={!selectedChildId} />
        ) : (
          <SignPanel title="Pairing code">
            <View style={{ alignItems: 'center', gap: space.sm }}>
              <View accessible accessibilityRole="image" accessibilityLabel="Pairing QR code">
                <QRCode value={pairingDeepLink(pendingChallenge.code)} size={180} />
              </View>
              <Text
                accessible
                accessibilityLabel={`Pairing code ${pendingChallenge.code.split('').join(' ')}`}
                style={[type.display, { color: colors.ink, letterSpacing: 4 }]}
              >
                {pendingChallenge.code}
              </Text>
            </View>
            <Body>
              Confirmation phrase: <Text style={{ fontWeight: '800' }}>{pendingChallenge.confirmationPhrase}</Text>
            </Body>
            <Body>Scan this QR code on the listener’s device, or enter the code by hand. Expires 10 minutes after it was created.</Body>
            {pendingChallenge.status === 'pending' ? <Body>Waiting for a device…</Body> : null}
            {pendingChallenge.status === 'claimed' ? (
              <>
                <Body>A device entered this code. The pairing secret alone never grants access — approve it below.</Body>
                <TextInput
                  value={deviceLabel}
                  onChangeText={setDeviceLabel}
                  placeholder="Device name (e.g. Kid's iPad)"
                  accessibilityLabel="Device name"
                  placeholderTextColor={colors.muted}
                  style={{ minHeight: 48, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: space.md, fontSize: 16, color: colors.ink, backgroundColor: colors.paper }}
                />
                <Button label="Approve this device" onPress={() => void onApprove()} />
                <Button label="Reject" variant="danger" onPress={() => void rejectPairing()} />
              </>
            ) : (
              <Button label="Cancel this code" variant="ghost" onPress={() => void cancelPairing()} />
            )}
          </SignPanel>
        )}
        {approvedMessage ? <Body>{approvedMessage}</Body> : null}
      </View>
    </Screen>
  );
}
