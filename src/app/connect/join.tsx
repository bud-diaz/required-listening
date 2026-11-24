import { useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { getConnectedFamilyRepository } from '../../data/connected-family-session';
import { signInListenerAnonymously } from '../../services/auth-session';
import { useConnectedFamilyStore } from '../../stores/connected-family-store';
import { Body, Button, Screen } from '../../ui/primitives';
import { RoadDivider, SignPanel } from '../../ui/signage';
import { colors, space, TOUCH, type } from '../../ui/theme';

/** Pulls a 6-character code out of either a scanned deep link or a bare string. */
export function extractPairingCode(scanned: string): string {
  const match = scanned.match(/code=([A-Z0-9]{4,8})/i);
  return (match ? match[1] : scanned).trim().toUpperCase();
}

/**
 * Listener side of real pairing: scan a QR code or type the code by hand, claim it (this is what
 * triggers the device's own anonymous sign-in if it doesn't have a session yet), then wait for
 * the grown-up to approve before continuing.
 */
export default function JoinScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const claimPairingByCode = useConnectedFamilyStore((s) => s.claimPairingByCode);
  const completeListenerPairing = useConnectedFamilyStore((s) => s.completeListenerPairing);

  const [enteredCode, setEnteredCode] = useState(code ? extractPairingCode(code) : '');
  const [scanning, setScanning] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimedPhrase, setClaimedPhrase] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const scannedOnce = useRef(false);
  const [permission, requestPermission] = useCameraPermissions();

  const claim = async (code: string) => {
    setClaimError(null);
    await signInListenerAnonymously().catch(() => undefined); // no-op if already signed in
    const result = await claimPairingByCode(code);
    if (result.ok) setClaimedPhrase(result.confirmationPhrase);
    else setClaimError(describeClaimFailure(result.reason));
  };

  const onScanned = ({ data }: { data: string }) => {
    if (scannedOnce.current) return;
    scannedOnce.current = true;
    setScanning(false);
    void claim(extractPairingCode(data));
  };

  const onContinue = async () => {
    setChecking(true);
    const childId = await completeListenerPairing(getConnectedFamilyRepository());
    setChecking(false);
    if (childId) router.replace('/listener');
    else setClaimError("Not approved yet — ask your grown-up to approve this device, then try again.");
  };

  if (scanning) {
    if (!permission?.granted) {
      return (
        <Screen>
          <Body>This app needs camera access to scan a pairing code.</Body>
          <Button label="Allow camera" onPress={() => void requestPermission()} />
          <Button label="Cancel" variant="ghost" onPress={() => setScanning(false)} />
        </Screen>
      );
    }
    return (
      <View style={{ flex: 1 }}>
        <CameraView
          style={{ flex: 1 }}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={onScanned}
        />
        <Button label="Cancel scanning" variant="secondary" onPress={() => setScanning(false)} />
      </View>
    );
  }

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>Connect to my grown-up</Text>
      </View>
      <RoadDivider />

      {!claimedPhrase ? (
        <View style={{ gap: space.sm }}>
          <Button
            label="Scan QR code"
            onPress={() => {
              scannedOnce.current = false;
              setScanning(true);
            }}
          />
          <Body>Or enter the code your grown-up shows you:</Body>
          <TextInput
            value={enteredCode}
            onChangeText={setEnteredCode}
            placeholder="6-character code"
            autoCapitalize="characters"
            accessibilityLabel="Pairing code"
            placeholderTextColor={colors.muted}
            style={{ minHeight: TOUCH, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: space.md, fontSize: 18, letterSpacing: 2, color: colors.ink, backgroundColor: colors.paper }}
          />
          <Button label="Connect" onPress={() => void claim(enteredCode.trim().toUpperCase())} disabled={!enteredCode} />
        </View>
      ) : (
        <SignPanel title="Code accepted">
          <Body>
            Confirmation phrase: <Text style={{ fontWeight: '800' }}>{claimedPhrase}</Text>
          </Body>
          <Body>Check this matches what your grown-up sees, then ask them to approve this device.</Body>
          <Button label="I've been approved — continue" onPress={() => void onContinue()} disabled={checking} />
        </SignPanel>
      )}

      {claimError ? (
        <Text accessibilityRole="alert" style={[type.small, { color: colors.danger, fontWeight: '700' }]}>{claimError}</Text>
      ) : null}
    </Screen>
  );
}

function describeClaimFailure(reason: 'wrong-code' | 'expired' | 'rate-limited' | 'already-claimed'): string {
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
