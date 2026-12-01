import { Redirect, router } from 'expo-router';
import { BottomTabBar, Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { StyleSheet, Text, View, type ColorValue } from 'react-native';
import { useFamilyStore } from '../../stores/family-store';
import { usePlaybackStore } from '../../stores/playback-store';
import { MiniPlayer, type PlaybackPresentationState } from '../../ui/music';
import { colors, semanticColors, space } from '../../ui/theme';

const icon = (glyph: string) =>
  function TabIcon({ color }: { color: ColorValue }) {
    const active = color === colors.yellow;
    return (
      <View style={[styles.icon, active && styles.iconActive]}>
        <Text style={[styles.iconText, { color: active ? colors.ink : color }]}>{glyph}</Text>
      </View>
    );
  };

export default function TabsLayout() {
  const settings = useFamilyStore((s) => s.settings);
  if (!settings) return <Redirect href="/welcome" />;
  if (!settings.fieldManualCompletedAt) return <Redirect href="/field-manual" />;

  return (
    <Tabs
      tabBar={(props) => <PlaybackTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.yellow,
        tabBarInactiveTintColor: colors.paper,
        tabBarStyle: {
          minHeight: 70,
          paddingTop: 5,
          paddingBottom: 6,
          backgroundColor: semanticColors.surface.player,
          borderTopColor: semanticColors.surface.player,
          borderTopWidth: 0,
        },
        tabBarLabelStyle: { fontWeight: '800', fontSize: 10 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Listen', tabBarIcon: icon('◉') }} />
      <Tabs.Screen name="explore" options={{ title: 'Explore', tabBarIcon: icon('⌕') }} />
      <Tabs.Screen name="crate" options={{ title: 'Crate', tabBarIcon: icon('▱') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('♙') }} />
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
  tabBarColumn: { backgroundColor: semanticColors.surface.player },
  miniPlayerWrap: { paddingHorizontal: space.sm, paddingTop: space.sm, backgroundColor: semanticColors.surface.paper },
  icon: { minWidth: 42, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  iconActive: { backgroundColor: colors.yellow },
  iconText: { fontSize: 20, lineHeight: 22, fontWeight: '900' },
});
