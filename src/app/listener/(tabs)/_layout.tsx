import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { StyleSheet, Text, View, type ColorValue } from 'react-native';
import { useConnectedFamilyStore } from '../../../stores/connected-family-store';
import { colors } from '../../../ui/theme';

const icon = (glyph: string) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <View style={[styles.icon, { borderColor: color }]}><Text style={[styles.iconText, { color }]}>{glyph}</Text></View>;
  };

/**
 * Listener mode's deliberately small shell: Now, Completed, My Crate. No Artist Directory, Lesson
 * Packs, Lesson Plan, Grown-up Settings, or provider controls (docs/CONNECTED_FAMILIES_PLAN.md,
 * "Listener surface").
 */
export default function ListenerTabsLayout() {
  const mode = useConnectedFamilyStore((s) => s.mode);
  const listenerChildId = useConnectedFamilyStore((s) => s.listenerChildId);
  if (mode !== 'listener' || !listenerChildId) return <Redirect href="/connect" />;

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.yellow },
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: '900', letterSpacing: 1 },
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.paper, borderTopColor: colors.ink, borderTopWidth: 2 },
        tabBarLabelStyle: { fontWeight: '800', fontSize: 11 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Now', headerTitle: 'NOW', tabBarIcon: icon('N') }} />
      <Tabs.Screen name="completed" options={{ title: 'Completed', headerTitle: 'COMPLETED', tabBarIcon: icon('C') }} />
      <Tabs.Screen name="crate" options={{ title: 'My Crate', headerTitle: 'MY CRATE', tabBarIcon: icon('♫') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  icon: { width: 25, height: 25, borderRadius: 4, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 12, lineHeight: 14, fontWeight: '900' },
});
