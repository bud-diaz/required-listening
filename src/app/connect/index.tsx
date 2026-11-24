import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { getConnectedFamilyRepository } from '../../data/connected-family-session';
import { getCurrentSession } from '../../services/auth-session';
import { isSupabaseConfigured } from '../../services/supabase-client';
import { useConnectedFamilyStore } from '../../stores/connected-family-store';
import { Body, Button, Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignPanel } from '../../ui/signage';
import { colors, space, type } from '../../ui/theme';

/**
 * Entry point from Grown-up Settings' "Connect family devices" panel
 * (docs/CONNECTED_FAMILIES_PLAN.md, "Existing-install upgrade"). Phase 1 only: no import of
 * existing local data into a child profile yet.
 */
export default function ConnectIndex() {
  const mode = useConnectedFamilyStore((s) => s.mode);
  const initCaregiver = useConnectedFamilyStore((s) => s.initCaregiver);
  const [starting, setStarting] = useState(false);

  const onSetUp = async () => {
    setStarting(true);
    if (isSupabaseConfigured) {
      const session = await getCurrentSession();
      if (!session) {
        setStarting(false);
        router.push('/connect/sign-in');
        return;
      }
    }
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
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>Connect family devices</Text>
      </View>
      <RoadDivider />
      <Body>
        Connected Families lets one grown-up approve lessons for a child on their own device. This is
        completely optional — your local family keeps working exactly as it does today either way.
      </Body>
      <SignPanel title={isSupabaseConfigured ? 'Backed by your Supabase project' : 'Local preview (no backend)'}>
        <Body>
          {isSupabaseConfigured
            ? 'Family, approved lessons, progress, reflections, and crate entries sync through your configured Supabase project.'
            : 'No Supabase project is configured, so this demonstrates the caregiver and listener experience with local, in-memory data only.'}
        </Body>
      </SignPanel>

      <View style={{ gap: space.sm }}>
        <Button label="Keep this family on this device" variant="secondary" onPress={() => router.back()} />
        <Button label="Set up Connected Families" onPress={() => void onSetUp()} disabled={starting} />
        <Button
          label="Connect to my grown-up"
          variant="ghost"
          onPress={() => router.push(isSupabaseConfigured ? '/connect/join' : '/connect/pair')}
        />
      </View>
    </Screen>
  );
}
