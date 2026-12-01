import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { useConnectedFamilyStore } from '../../stores/connected-family-store';
import { useFamilyStore } from '../../stores/family-store';
import { Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignButton, SignPanel } from '../../ui/signage';
import { colors, space, type } from '../../ui/theme';

export default function Profile() {
  const settings = useFamilyStore((state) => state.settings!);
  const connectedMode = useConnectedFamilyStore((state) => state.mode);

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Family controls</Kicker>
        <Text style={[type.display, { color: colors.ink }]}>Profile</Text>
        <Text style={[type.body, { color: colors.ink }]}>{settings.avatar} {settings.nickname}</Text>
      </View>
      <RoadDivider />
      <SignPanel title="Listening profile">
        <Text style={[type.body, { color: colors.ink }]}>Lane: {settings.lane}. Music services and reminders stay under grown-up control.</Text>
        <SignButton label="Grown-up settings" onPress={() => router.push('/settings')} />
      </SignPanel>
      <SignPanel title="Field manual">
        <Text style={[type.body, { color: colors.ink }]}>Guide notes, lesson plan, lesson packs, and the existing About destination remain available.</Text>
        <SignButton label="Open field manual" variant="outline" onPress={() => router.push('/about')} />
      </SignPanel>
      <SignPanel title="Connected Families">
        <Text style={[type.body, { color: colors.ink }]}>Device mode: {connectedMode === 'unconfigured' ? 'local family' : connectedMode}.</Text>
        <SignButton label="Open family connection" variant="outline" onPress={() => router.push('/connect')} />
      </SignPanel>
    </Screen>
  );
}
