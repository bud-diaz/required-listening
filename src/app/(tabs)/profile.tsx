import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useConnectedFamilyStore } from '../../stores/connected-family-store';
import { useFamilyStore } from '../../stores/family-store';
import { MusicScreen, ScreenHeader } from '../../ui/music/ShowcaseUI';
import { colors, semanticColors, space } from '../../ui/theme';

export default function Profile() {
  const settings = useFamilyStore((state) => state.settings!);
  const connectedMode = useConnectedFamilyStore((state) => state.mode);

  return (
    <MusicScreen>
      <ScreenHeader title="Profile" eyebrow="FAMILY CONTROLS" />
      <View style={styles.identity}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{settings.avatar}</Text></View>
        <View style={styles.identityCopy}>
          <Text style={styles.name}>{settings.nickname}</Text>
          <Text style={styles.detail}>{settings.lane.toUpperCase()} GUIDE LANE</Text>
        </View>
      </View>

      <View style={styles.panel}>
        <ProfileRow glyph="⚙" title="Grown-up Settings" detail="Music services, reminders, and profile controls" onPress={() => router.push('/settings')} />
        <ProfileRow glyph="▣" title="Field Manual" detail="Guide notes, lesson plan, and lesson packs" onPress={() => router.push('/about')} />
        <ProfileRow
          glyph="⌁"
          title="Connected Families"
          detail={`Device mode: ${connectedMode === 'unconfigured' ? 'local family' : connectedMode}`}
          onPress={() => router.push('/connect')}
          last
        />
      </View>

      <View style={styles.mission}>
        <Text style={styles.missionKicker}>LISTEN TOGETHER</Text>
        <Text style={styles.missionTitle}>Music means more when the story travels with it.</Text>
      </View>
    </MusicScreen>
  );
}

function ProfileRow({
  glyph,
  title,
  detail,
  onPress,
  last = false,
}: {
  glyph: string;
  title: string;
  detail: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, !last && styles.divider, pressed && styles.pressed]}
    >
      <View style={styles.rowIcon}><Text style={styles.rowGlyph}>{glyph}</Text></View>
      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowDetail}>{detail}</Text>
      </View>
      <Text style={styles.arrow}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: { width: 88, height: 88, alignItems: 'center', justifyContent: 'center', borderRadius: 44, borderWidth: 3, borderColor: colors.ink, backgroundColor: colors.yellow },
  avatarText: { fontSize: 39 },
  identityCopy: { flex: 1, gap: 4 },
  name: { color: colors.ink, fontSize: 27, lineHeight: 31, fontWeight: '900' },
  detail: { color: colors.muted, fontSize: 11, fontWeight: '900', letterSpacing: 0.8 },
  panel: { overflow: 'hidden', borderRadius: 12, borderWidth: 1.5, borderColor: semanticColors.border.subtle, backgroundColor: '#F3F0E8' },
  row: { minHeight: 86, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 13 },
  divider: { borderBottomWidth: 1, borderBottomColor: semanticColors.border.subtle },
  rowIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.yellow },
  rowGlyph: { color: colors.ink, fontSize: 21, fontWeight: '900' },
  rowCopy: { flex: 1, minWidth: 0, gap: 3 },
  rowTitle: { color: colors.ink, fontSize: 16, fontWeight: '900' },
  rowDetail: { color: colors.muted, fontSize: 12, lineHeight: 16 },
  arrow: { color: colors.ink, fontSize: 29 },
  mission: { gap: 7, padding: 18, borderRadius: 13, backgroundColor: semanticColors.surface.player },
  missionKicker: { color: colors.yellow, fontSize: 11, fontWeight: '900', letterSpacing: 1.1 },
  missionTitle: { color: colors.paper, fontSize: 21, lineHeight: 26, fontWeight: '900' },
  pressed: { opacity: 0.72 },
});
