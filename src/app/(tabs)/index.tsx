import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { units } from '../../content';
import { isContentExplored } from '../../domain/content-ref';
import { activatedPackRoutes, coreRoutes } from '../../domain/routes';
import { useRuntimeMusicCatalog } from '../../music/catalog';
import { useFamilyStore } from '../../stores/family-store';
import { usePlaybackStore } from '../../stores/playback-store';
import { MusicArtwork } from '../../ui/music';
import {
  ArrowBadge,
  BrandMark,
  MusicScreen,
  RoundIconButton,
  SectionHeading,
} from '../../ui/music/ShowcaseUI';
import { colors, semanticColors, space } from '../../ui/theme';

export default function Home() {
  const settings = useFamilyStore((state) => state.settings)!;
  const explored = useFamilyStore((state) => state.explored);
  const installedPacks = useFamilyStore((state) => state.installedPacks);
  const lessonPlan = useFamilyStore((state) => state.lessonPlan);
  const catalog = useRuntimeMusicCatalog();
  const playbackItem = usePlaybackStore((state) => state.activeItem);
  const playbackStatus = usePlaybackStore((state) => state.status);

  const routes = useMemo(
    () => [...coreRoutes(units, settings.lane), ...activatedPackRoutes(installedPacks, lessonPlan, settings.lane)],
    [installedPacks, lessonPlan, settings.lane],
  );
  const currentRoute = routes.find((route) =>
    route.lessonIds.some((lessonId) => !isContentExplored(explored, route.contentRef(lessonId))),
  ) ?? routes[0];
  const nextLesson = currentRoute?.lessonIds.find((lessonId) =>
    !isContentExplored(explored, currentRoute.contentRef(lessonId)),
  );
  const artistsById = useMemo(
    () => new Map(catalog.artists.map((artist) => [artist.id, artist])),
    [catalog.artists],
  );
  const fallbackTrack = catalog.tracks[0];
  const fallbackArtist = fallbackTrack ? artistsById.get(fallbackTrack.artistId) : undefined;
  const listeningTitle = playbackItem?.display.title ?? fallbackTrack?.title ?? 'Your next listening pick';
  const listeningArtist = playbackItem?.display.artist ?? fallbackArtist?.name ?? currentRoute?.displayName ?? 'Listening Required';
  const listeningMonogram = playbackItem?.display.monogram ?? fallbackArtist?.monogram ?? currentRoute?.monogram ?? 'LR';
  const isPlaying = playbackStatus === 'playing';

  const openCurrentRoute = () => {
    if (!currentRoute) {
      router.push('/units');
      return;
    }
    if (nextLesson) router.push(currentRoute.lessonHref(nextLesson));
    else router.push(currentRoute.unitHref);
  };

  return (
    <MusicScreen>
      <View style={styles.topbar}>
        <BrandMark compact />
        <View style={styles.headerActions}>
          <RoundIconButton label="Notifications" glyph="♧" onPress={() => router.push('/plan')} />
          <RoundIconButton label="Settings" glyph="⚙" onPress={() => router.push('/settings')} />
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Pass down the bangers. Open the artist route directory."
        onPress={() => router.push('/units')}
        style={({ pressed }) => [styles.missionCard, pressed && styles.pressed]}
      >
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.passIllustration}>
          <View style={[styles.person, styles.personTall]}>
            <View style={styles.personHead} />
            <View style={styles.personBody} />
            <View style={[styles.personLeg, styles.leftLeg]} />
            <View style={[styles.personLeg, styles.rightLeg]} />
          </View>
          <View style={[styles.person, styles.personSmall]}>
            <View style={styles.personHead} />
            <View style={styles.personBody} />
            <View style={[styles.personLeg, styles.leftLeg]} />
            <View style={[styles.personLeg, styles.rightLeg]} />
          </View>
          <View style={styles.passLine} />
          <View style={styles.passDisc} />
        </View>
        <View style={styles.missionCopy}>
          <Text style={styles.missionTitle}>PASS DOWN{`\n`}THE BANGERS. →</Text>
          <Text style={styles.missionSubtitle}>Hip-hop &amp; R&amp;B for every generation.</Text>
        </View>
      </Pressable>

      <View style={styles.section}>
        <SectionHeading title="Continue Listening" actionLabel="See All" onAction={() => router.push('/explore')} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${listeningTitle} by ${listeningArtist}`}
          onPress={() => playbackItem ? router.push('/player') : openCurrentRoute()}
          style={({ pressed }) => [styles.listeningCard, pressed && styles.pressed]}
        >
          <MusicArtwork monogram={listeningMonogram} size={68} />
          <View style={styles.trackCopy}>
            <Text numberOfLines={1} style={styles.trackTitle}>{listeningTitle}</Text>
            <Text numberOfLines={1} style={styles.trackArtist}>{listeningArtist}</Text>
            <View style={styles.progressTrack}><View style={styles.progressValue} /></View>
          </View>
          <View style={styles.playButton}>
            <Text style={styles.playGlyph}>{isPlaying ? 'Ⅱ' : '▶'}</Text>
          </View>
        </Pressable>
      </View>

      <View style={styles.section}>
        <SectionHeading title="Editorial Collections" />
        <EditorialBanner
          tone="yellow"
          eyebrow="FOUNDATIONS FOR A NEW GENERATION"
          title="ROOTS &\nBRANCHES"
          symbol="▥"
          onPress={() => router.push('/units')}
        />
        <EditorialBanner
          tone="green"
          eyebrow="BANGERS TO SHARE TOGETHER"
          title="PARENT + KID\nPICKS"
          symbol="◉"
          onPress={() => router.push('/packs')}
        />
      </View>
    </MusicScreen>
  );
}

function EditorialBanner({
  title,
  eyebrow,
  symbol,
  tone,
  onPress,
}: {
  title: string;
  eyebrow: string;
  symbol: string;
  tone: 'yellow' | 'green';
  onPress: () => void;
}) {
  const inverse = tone === 'green';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title.replace('\n', ' ')}. ${eyebrow}`}
      onPress={onPress}
      style={({ pressed }) => [styles.editorial, inverse && styles.editorialGreen, pressed && styles.pressed]}
    >
      <Text accessibilityElementsHidden style={[styles.editorialSymbol, inverse && styles.inverse]}>{symbol}</Text>
      <View style={styles.editorialCopy}>
        <Text style={[styles.editorialTitle, inverse && styles.inverse]}>{title}</Text>
        <Text style={[styles.editorialEyebrow, inverse && styles.inverse]}>{eyebrow}</Text>
      </View>
      <ArrowBadge inverse={inverse} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  pressed: { opacity: 0.78 },
  missionCard: {
    minHeight: 162,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    paddingHorizontal: 14,
    paddingVertical: space.md,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.yellow,
  },
  passIllustration: { width: '31%', minWidth: 102, height: 128, position: 'relative' },
  person: { position: 'absolute', bottom: 10, alignItems: 'center' },
  personTall: { left: 4, transform: [{ scale: 1.05 }] },
  personSmall: { right: 4, transform: [{ scale: 0.72 }] },
  personHead: { width: 25, height: 25, borderRadius: 13, backgroundColor: colors.ink },
  personBody: { width: 27, height: 52, marginTop: 3, borderRadius: 7, backgroundColor: colors.ink },
  personLeg: { position: 'absolute', top: 74, width: 9, height: 40, borderRadius: 5, backgroundColor: colors.ink },
  leftLeg: { left: 5, transform: [{ rotate: '5deg' }] },
  rightLeg: { right: 5, transform: [{ rotate: '-5deg' }] },
  passLine: { position: 'absolute', left: 44, top: 50, width: 47, height: 5, backgroundColor: colors.ink, transform: [{ rotate: '12deg' }] },
  passDisc: { position: 'absolute', right: 30, top: 48, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.ink, borderWidth: 4, borderColor: colors.paper },
  missionCopy: { flex: 1, gap: 9, paddingLeft: 4 },
  missionTitle: { color: colors.ink, fontSize: 27, lineHeight: 27, fontWeight: '900', letterSpacing: -0.8 },
  missionSubtitle: { color: colors.ink, fontSize: 15, lineHeight: 19, fontWeight: '700' },
  section: { gap: 10 },
  listeningCard: {
    minHeight: 88,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderWidth: 1.5,
    borderColor: semanticColors.border.subtle,
    borderRadius: 12,
    backgroundColor: '#F3F0E8',
  },
  trackCopy: { flex: 1, minWidth: 0, gap: 3 },
  trackTitle: { color: colors.ink, fontSize: 17, fontWeight: '900' },
  trackArtist: { color: colors.ink, fontSize: 13 },
  progressTrack: { height: 3, marginTop: 7, backgroundColor: '#D1CEC5' },
  progressValue: { width: '38%', height: 3, backgroundColor: colors.yellow, borderRightWidth: 2, borderRightColor: colors.ink },
  playButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
  playGlyph: { color: colors.paper, fontSize: 15, fontWeight: '900', marginLeft: 2 },
  editorial: {
    minHeight: 102,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    overflow: 'hidden',
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.yellow,
  },
  editorialGreen: { backgroundColor: semanticColors.status.success },
  editorialSymbol: { width: 72, color: colors.ink, fontSize: 50, lineHeight: 60, fontWeight: '900', textAlign: 'center' },
  editorialCopy: { flex: 1, minWidth: 0, gap: 4 },
  editorialTitle: { color: colors.ink, fontSize: 23, lineHeight: 22, fontWeight: '900' },
  editorialEyebrow: { color: colors.ink, fontSize: 10, lineHeight: 13, fontWeight: '800' },
  inverse: { color: colors.paper },
});
