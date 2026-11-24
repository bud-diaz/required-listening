import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { getConnectedFamilyRepository } from '../../data/connected-family-session';
import { useConnectedFamilyStore } from '../../stores/connected-family-store';
import { Body, Button, Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignPanel } from '../../ui/signage';
import { colors, space, type } from '../../ui/theme';

/**
 * Entry point from Grown-up Settings' "Connect family devices" panel
 * (docs/CONNECTED_FAMILIES_PLAN.md, "Existing-install upgrade"). Phase 1 only: no import of
 * existing local data into a child profile yet, and no real second device — see
 * `src/app/connect/pair.tsx` for how pairing is demoed on one device for now.
 */
export default function ConnectIndex() {
  const mode = useConnectedFamilyStore((s) => s.mode);
  const initCaregiver = useConnectedFamilyStore((s) => s.initCaregiver);
  const [starting, setStarting] = useState(false);

  const onSetUp = async () => {
    setStarting(true);
    if (mode !== 'caregiver') {
      await initCaregiver(getConnectedFamilyRepository(), 'local-caregiver');
    }
    setStarting(false);
    router.push('/caregiver/children');
  };

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Optional</Kicker>
        <Text style={[type.display, { color: colors.ink }]}>Connect family devices</Text>
      </View>
      <RoadDivider />
      <Body>
        Connected Families lets one grown-up approve lessons for a child on their own device. This is
        completely optional — your local family keeps working exactly as it does today either way.
      </Body>
      <SignPanel title="What this is (Phase 1 preview)">
        <Body>
          This build demonstrates the caregiver and listener experience with local, in-memory data only.
          No account, email, or child data is sent anywhere yet — that arrives in a later phase after a
          privacy/store review.
        </Body>
      </SignPanel>

      <View style={{ gap: space.sm }}>
        <Button label="Keep this family on this device" variant="secondary" onPress={() => router.back()} />
        <Button label="Set up Connected Families (preview)" onPress={() => void onSetUp()} disabled={starting} />
        <Button label="Connect to my grown-up" variant="ghost" onPress={() => router.push('/connect/pair')} />
      </View>
    </Screen>
  );
}
