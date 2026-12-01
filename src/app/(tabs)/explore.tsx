import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useRuntimeMusicCatalog } from '../../music/catalog';
import { useFamilyStore } from '../../stores/family-store';
import { ArtistCard, MusicStatePanel } from '../../ui/music';
import { ArrowBadge, MusicScreen, ScreenHeader, SectionHeading } from '../../ui/music/ShowcaseUI';
import { colors, semanticColors, space } from '../../ui/theme';

const TILE_SYMBOLS = ['▤', '▦', '●', '♩', '▰', '◉'];

export default function Explore() {
  const installedPacks = useFamilyStore((state) => state.installedPacks);
  const catalog = useRuntimeMusicCatalog();
  const includedPackIds = useMemo(
    () => new Set(catalog.generatedFrom.installedPacks.map((pack) => pack.packId)),
    [catalog.generatedFrom.installedPacks],
  );
  const approvedPacks = installedPacks.filter((pack) => includedPackIds.has(pack.packId));
  const curriculumArtists = catalog.artists.filter((artist) => artist.identityBasis !== 'track-credit');
  const featuredArtists = curriculumArtists.slice(0, 6);

  return (
    <MusicScreen>
      <ScreenHeader title="Explore" />

      <Pressable
        accessibilityRole="search"
        accessibilityLabel="Search artists, songs, and topics"
        onPress={() => router.push('/search')}
        style={({ pressed }) => [styles.search, pressed && styles.pressed]}
      >
        <Text style={styles.searchGlyph}>⌕</Text>
        <Text style={styles.searchText}>Search artists, songs, topics…</Text>
      </Pressable>

      <View style={styles.panel}>
        <SectionHeading title="Browse the Curriculum" />
        <View style={styles.tileGrid}>
          {featuredArtists.map((artist, index) => (
            <ExploreTile
              key={artist.id}
              title={artist.name}
              symbol={TILE_SYMBOLS[index % TILE_SYMBOLS.length]}
              onPress={() => router.push({ pathname: '/artist/[artistId]', params: { artistId: artist.id } })}
            />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <SectionHeading title="Guided Discovery" />
        <View style={styles.discoveryRow}>
          <DiscoveryButton label="Hip-Hop →" symbol="♩" onPress={() => router.push('/units')} />
          <DiscoveryButton label="R&B →" symbol="◉" onPress={() => router.push('/packs')} />
        </View>
        <Text style={styles.helper}>Browse approved artist routes and installed lesson packs. Era and genre metadata stays hidden until verified.</Text>
      </View>

      <View style={styles.section}>
        <SectionHeading title="More to Explore" />
        <ExploreBanner
          color={semanticColors.status.info}
          symbol="▢"
          title="Curriculum"
          subtitle="Guided listening by theme"
          onPress={() => router.push('/units')}
        />
        <ExploreBanner
          color={colors.yellow}
          symbol="▦"
          title="Lesson Packs"
          subtitle={`${approvedPacks.length} eligible on this device`}
          onPress={() => router.push('/packs')}
          darkText
        />
      </View>

      <View style={styles.section}>
        <SectionHeading title="All Artists" />
        {curriculumArtists.length === 0 ? (
          <MusicStatePanel
            state="empty"
            title="No eligible artists"
            message="Approved artists will appear when curriculum is available for this family’s lane."
          />
        ) : (
          <View style={styles.artistGrid}>
            {curriculumArtists.map((artist) => (
              <ArtistCard
                key={artist.id}
                name={artist.name}
                context={artist.identityBasis === 'core-unit' ? 'Core artist route' : 'Installed lesson pack'}
                monogram={artist.monogram ?? undefined}
                onPress={() => router.push({ pathname: '/artist/[artistId]', params: { artistId: artist.id } })}
              />
            ))}
          </View>
        )}
      </View>
    </MusicScreen>
  );
}

function ExploreTile({ title, symbol, onPress }: { title: string; symbol: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <View style={styles.diamond}><Text style={styles.diamondSymbol}>{symbol}</Text></View>
      <Text numberOfLines={1} style={styles.tileTitle}>{title}</Text>
      <Text style={styles.tileSubtitle}>Artist route</Text>
    </Pressable>
  );
}

function DiscoveryButton({ label, symbol, onPress }: { label: string; symbol: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.discoveryButton, pressed && styles.pressed]}
    >
      <Text style={styles.discoverySymbol}>{symbol}</Text>
      <Text style={styles.discoveryLabel}>{label}</Text>
    </Pressable>
  );
}

function ExploreBanner({
  color,
  symbol,
  title,
  subtitle,
  onPress,
  darkText = false,
}: {
  color: string;
  symbol: string;
  title: string;
  subtitle: string;
  onPress: () => void;
  darkText?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => [styles.banner, { backgroundColor: color }, pressed && styles.pressed]}
    >
      <Text style={[styles.bannerSymbol, darkText && styles.darkText]}>{symbol}</Text>
      <View style={styles.bannerCopy}>
        <Text style={[styles.bannerTitle, darkText && styles.darkText]}>{title}</Text>
        <Text style={[styles.bannerSubtitle, darkText && styles.darkText]}>{subtitle}</Text>
      </View>
      <ArrowBadge inverse={!darkText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.76 },
  search: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#F2EFE8',
  },
  searchGlyph: { color: colors.ink, fontSize: 26, fontWeight: '900' },
  searchText: { color: colors.muted, fontSize: 15 },
  panel: { gap: space.md, padding: 12, borderRadius: 12, backgroundColor: '#F3F0E8' },
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 18 },
  tile: { width: '31%', alignItems: 'center', gap: 2 },
  diamond: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 7,
    borderWidth: 2,
    borderColor: colors.ink,
    borderRadius: 9,
    backgroundColor: colors.yellow,
    transform: [{ rotate: '45deg' }],
  },
  diamondSymbol: { color: colors.ink, fontSize: 27, fontWeight: '900', transform: [{ rotate: '-45deg' }] },
  tileTitle: { maxWidth: '100%', color: colors.ink, fontSize: 13, fontWeight: '900', textAlign: 'center' },
  tileSubtitle: { color: colors.muted, fontSize: 10, textAlign: 'center' },
  section: { gap: 10 },
  discoveryRow: { flexDirection: 'row', gap: 10 },
  discoveryButton: {
    flex: 1,
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: semanticColors.status.success,
  },
  discoverySymbol: { color: colors.paper, fontSize: 26, fontWeight: '900' },
  discoveryLabel: { color: colors.paper, fontSize: 17, fontWeight: '900' },
  helper: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  banner: { minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 11 },
  bannerSymbol: { width: 52, color: colors.paper, fontSize: 42, lineHeight: 48, fontWeight: '900', textAlign: 'center' },
  bannerCopy: { flex: 1, gap: 2 },
  bannerTitle: { color: colors.paper, fontSize: 20, fontWeight: '900' },
  bannerSubtitle: { color: colors.paper, fontSize: 12 },
  darkText: { color: colors.ink },
  artistGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
