import { Redirect, router } from 'expo-router';
import { BottomTabBar, Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { StyleSheet, Text, View, type ColorValue } from 'react-native';
import { useFamilyStore } from '../../stores/family-store';
import { usePlaybackStore } from '../../stores/playback-store';
import { MiniPlayer, type PlaybackPresentationState } from '../../ui/music';
import { colors, semanticColors, space } from '../../ui/theme';

const icon = (glyph: string) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <View style={[styles.icon, { borderColor: color }]}><Text style={[styles.iconText, { color }]}>{glyph}</Text></View>;
  };

export default function TabsLayout() {
  const settings = useFamilyStore((s) => s.settings);
  if (!settings) return <Redirect href="/welcome" />;
  if (!settings.fieldManualCompletedAt) return <Redirect href="/field-manual" />;

  return (
    <Tabs
      tabBar={(props) => <PlaybackTabBar {...props} />}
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
      <Tabs.Screen name="index" options={{ title: 'Listen', headerShown: false, tabBarIcon: icon('L') }} />
      <Tabs.Screen name="explore" options={{ title: 'Explore', headerTitle: 'EXPLORE', tabBarIcon: icon('E') }} />
      <Tabs.Screen name="crate" options={{ title: 'Crate', headerTitle: 'MY CRATE', tabBarIcon: icon('C') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', headerTitle: 'PROFILE', tabBarIcon: icon('P') }} />
      <Tabs.Screen name="units" options={{ href: null }} />
      <Tabs.Screen name="about" options={{ href: null }} />
    </Tabs>
  );
}

function PlaybackTabBar(props: BottomTabBarProps) {
  const activeItem = usePlaybackStore((state) => state.activeItem);
  const status = usePlaybackStore((state) => state.status);
  const providerId = usePlaybackStore((state) => state.providerId);
  const visible = !!activeItem && ['playing', 'paused', 'external-handoff-launched'].includes(status);
  let presentation: PlaybackPresentationState = 'observed-paused';
  if (providerId === 'mock') presentation = 'mock';
  else if (status === 'playing') presentation = 'observed-playing';
  else if (status === 'external-handoff-launched') presentation = 'external-handoff';

  return (
    <View style={styles.tabBarColumn}>
      {visible && activeItem ? (
        <View style={styles.miniPlayerWrap}>
          <MiniPlayer
            title={activeItem.display.title}
            artist={activeItem.display.artist}
            monogram={activeItem.display.monogram}
            state={presentation}
            onPress={() => router.push('/player')}
          />
        </View>
      ) : null}
      <BottomTabBar {...props} />
    </View>
  );
}

const styles = StyleSheet.create({
  tabBarColumn: { backgroundColor: colors.paper, borderTopWidth: 2, borderTopColor: colors.ink },
  miniPlayerWrap: { paddingHorizontal: space.sm, paddingTop: space.sm, backgroundColor: semanticColors.surface.paper },
  icon: { width: 25, height: 25, borderRadius: 4, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 12, lineHeight: 14, fontWeight: '900' },
});
