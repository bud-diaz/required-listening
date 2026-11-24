import { Text, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useConnectedFamilyStore } from '../../../../stores/connected-family-store';
import { Body, Button, Card, Kicker, Screen } from '../../../../ui/primitives';
import { RoadDivider } from '../../../../ui/signage';
import { colors, space, type } from '../../../../ui/theme';

export default function DevicesScreen() {
  const { childId } = useLocalSearchParams<{ childId: string }>();
  const mode = useConnectedFamilyStore((s) => s.mode);
  const children = useConnectedFamilyStore((s) => s.children);
  const deviceMemberships = useConnectedFamilyStore((s) => s.deviceMemberships);
  const revokeDevice = useConnectedFamilyStore((s) => s.revokeDevice);

  if (mode !== 'caregiver') return <Redirect href="/connect" />;
  const child = children.find((c) => c.id === childId);
  if (!child) return <Redirect href="/caregiver/children" />;

  const childDevices = deviceMemberships.filter((m) => m.childId === childId);

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>{child.avatar} {child.nickname}</Kicker>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>Devices</Text>
      </View>
      <RoadDivider />

      {childDevices.length === 0 ? <Body>No listener devices connected yet.</Body> : null}
      {childDevices.map((device) => (
        <Card key={device.id}>
          <View style={{ gap: space.xs }}>
            <Text style={[type.body, { color: colors.ink, fontWeight: '700' }]}>{device.deviceLabel}</Text>
            <Text style={[type.small, { color: colors.muted }]}>
              Status: {device.status}
              {device.lastSeenAt ? ` · Last seen ${new Date(device.lastSeenAt).toLocaleString()}` : ''}
            </Text>
            {device.status === 'active' ? (
              <Button label="Revoke this device" variant="danger" onPress={() => void revokeDevice(device.id)} />
            ) : null}
          </View>
        </Card>
      ))}

      <Button label="Connect a listener device" onPress={() => router.push({ pathname: '/connect/pair', params: { childId } })} />
    </Screen>
  );
}
