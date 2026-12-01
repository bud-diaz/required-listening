import { Share, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { crateActivity } from '../../content';
import { MAX_CRATE_SIZE_HINT, crateShareText } from '../../domain/crate';
import { useFamilyStore } from '../../stores/family-store';
import { useMusicLibraryStore } from '../../stores/music-library-store';
import { MusicArtwork } from '../../ui/music';
import { MusicScreen, PillButton, RoundIconButton, ScreenHeader, SectionHeading } from '../../ui/music/ShowcaseUI';
import { colors, semanticColors } from '../../ui/theme';

const whyLabels = Object.fromEntries(crateActivity.whyOptions.map((option) => [option.id, option.label]));
const momentLabels = Object.fromEntries(crateActivity.momentOptions.map((option) => [option.id, option.label]));

export default function Crate() {
  const crate = useFamilyStore((state) => state.crate);
  const nickname = useFamilyStore((state) => state.settings!.nickname);
  const remove = useFamilyStore((state) => state.removeFromCrate);
  const savedItems = useMusicLibraryStore((state) => state.savedItems);
  const collections = useMusicLibraryStore((state) => state.collections);
  const collectionItems = useMusicLibraryStore((state) => state.collectionItems);
  const likedCount = savedItems.filter((item) => item.entityType === 'track').length;
  const savedCount = savedItems.filter((item) => item.entityType !== 'track').length;

  const onShare = () =>
    Share.share({ message: crateShareText(nickname, crate, { why: whyLabels, moment: momentLabels }) });

  return (
    <MusicScreen dark>
      <StatusBar style="light" />
      <ScreenHeader
        title="The Crate"
        dark
        action={<RoundIconButton label="Create a collection" glyph="＋" inverse onPress={() => router.push('/crate/collection/new')} />}
      />

      <View style={styles.toggleRow}>
        <PillButton label="My Crate" selected onPress={() => {}} />
        <PillButton label="Shared" inverse onPress={() => router.push('/caregiver/children')} />
      </View>
      <Text style={styles.intro}>Your saved tracks, artists, learning picks, and collections.</Text>

      <View style={styles.libraryPanel}>
        <LibraryRow glyph="♡" title="Liked Songs" detail={`${likedCount} ${likedCount === 1 ? 'track' : 'tracks'}`} onPress={() => router.push('/crate/liked')} />
        <LibraryRow glyph="☆" title="Saved Music" detail={`${savedCount} artists and releases`} onPress={() => router.push('/crate/saved')} />
        <LibraryRow glyph="▦" title="Learning Crate" detail={`${crate.length} family picks`} onPress={() => router.push('/crate/add')} last />
      </View>

      <View style={styles.section}>
        <SectionHeading title="My Collections" actionLabel="＋ New" onAction={() => router.push('/crate/collection/new')} dark />
        {collections.length === 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create your first collection"
            onPress={() => router.push('/crate/collection/new')}
            style={({ pressed }) => [styles.emptyCollection, pressed && styles.pressed]}
          >
            <Text style={styles.emptyTitle}>Build a collection</Text>
            <Text style={styles.emptyBody}>Group favorites for car rides, family time, or anything you want to revisit.</Text>
            <Text style={styles.emptyAction}>CREATE ONE →</Text>
          </Pressable>
        ) : (
          collections.map((collection, index) => {
            const count = collectionItems.filter((entry) => entry.collectionId === collection.id).length;
            return (
              <CollectionRow
                key={collection.id}
                title={collection.name}
                count={count}
                monogram={String(index + 1).padStart(2, '0')}
                onPress={() => router.push({ pathname: '/crate/collection/[collectionId]', params: { collectionId: collection.id } })}
              />
            );
          })
        )}
      </View>

      <View style={styles.section}>
        <SectionHeading title="Learning Crate" actionLabel="＋ Add" onAction={() => router.push('/crate/add')} dark />
        {crate.length === 0 ? (
          <View style={styles.learningEmpty}>
            <Text style={styles.learningEmptyTitle}>Your learning crate is ready.</Text>
            <Text style={styles.learningEmptyText}>Add {crateActivity.minSongs}–{crateActivity.maxSongs} songs and the stories that make them matter.</Text>
          </View>
        ) : (
          crate.map((entry, index) => (
            <View key={entry.id} style={styles.learningRow}>
              <MusicArtwork monogram={String(index + 1).padStart(2, '0')} size={58} />
              <View style={styles.learningCopy}>
                <Text numberOfLines={1} style={styles.learningTitle}>{entry.title}</Text>
                <Text numberOfLines={1} style={styles.learningArtist}>{entry.artist}</Text>
                <Text numberOfLines={1} style={styles.learningMeta}>{momentLabels[entry.moment] ?? entry.moment}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${entry.title}`} onPress={() => remove(entry.id)} hitSlop={8}>
                <Text style={styles.remove}>×</Text>
              </Pressable>
            </View>
          ))
        )}
        {crate.length >= MAX_CRATE_SIZE_HINT ? <Text style={styles.note}>That’s a full crate. You can always swap songs.</Text> : null}
        {crate.length > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Share learning crate privately" onPress={onShare} style={styles.shareButton}>
            <Text style={styles.shareText}>SHARE PRIVATELY →</Text>
          </Pressable>
        ) : null}
      </View>
    </MusicScreen>
  );
}

function LibraryRow({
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
      style={({ pressed }) => [styles.libraryRow, !last && styles.libraryDivider, pressed && styles.pressed]}
    >
      <Text style={styles.libraryGlyph}>{glyph}</Text>
      <View style={styles.libraryCopy}>
        <Text style={styles.libraryTitle}>{title}</Text>
        <Text style={styles.libraryDetail}>{detail}</Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

function CollectionRow({ title, count, monogram, onPress }: { title: string; count: number; monogram: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${count} items`}
      onPress={onPress}
      style={({ pressed }) => [styles.collectionRow, pressed && styles.pressed]}
    >
      <MusicArtwork monogram={monogram} size={66} />
      <View style={styles.libraryCopy}>
        <Text style={styles.collectionTitle}>{title}</Text>
        <Text style={styles.collectionDetail}>{count} {count === 1 ? 'item' : 'items'}</Text>
      </View>
      <Text style={styles.more}>•••</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.72 },
  toggleRow: { flexDirection: 'row', gap: 8 },
  intro: { color: '#9FCDE1', fontSize: 13, lineHeight: 18 },
  libraryPanel: { overflow: 'hidden', borderRadius: 12, backgroundColor: '#F1EEE6' },
  libraryRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 },
  libraryDivider: { borderBottomWidth: 1, borderBottomColor: '#D4D0C6' },
  libraryGlyph: { width: 36, color: colors.ink, fontSize: 29, lineHeight: 34, textAlign: 'center' },
  libraryCopy: { flex: 1, minWidth: 0, gap: 2 },
  libraryTitle: { color: colors.ink, fontSize: 16, fontWeight: '900' },
  libraryDetail: { color: colors.muted, fontSize: 12 },
  chevron: { color: colors.ink, fontSize: 31, fontWeight: '400' },
  section: { gap: 10 },
  emptyCollection: { gap: 6, padding: 18, borderRadius: 12, borderWidth: 1.5, borderColor: '#53534F', backgroundColor: semanticColors.surface.playerRaised },
  emptyTitle: { color: colors.paper, fontSize: 17, fontWeight: '900' },
  emptyBody: { color: semanticColors.text.playerMuted, fontSize: 13, lineHeight: 18 },
  emptyAction: { color: colors.yellow, fontSize: 12, fontWeight: '900', marginTop: 4 },
  collectionRow: { minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 12 },
  collectionTitle: { color: colors.paper, fontSize: 16, fontWeight: '900' },
  collectionDetail: { color: semanticColors.text.playerMuted, fontSize: 12 },
  more: { color: colors.paper, fontSize: 17, letterSpacing: 1 },
  learningEmpty: { gap: 5, padding: 16, borderRadius: 12, backgroundColor: semanticColors.surface.playerRaised },
  learningEmptyTitle: { color: colors.paper, fontSize: 16, fontWeight: '900' },
  learningEmptyText: { color: semanticColors.text.playerMuted, fontSize: 13, lineHeight: 18 },
  learningRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: '#3B3B39' },
  learningCopy: { flex: 1, minWidth: 0, gap: 2 },
  learningTitle: { color: colors.paper, fontSize: 15, fontWeight: '900' },
  learningArtist: { color: colors.paper, fontSize: 12 },
  learningMeta: { color: semanticColors.text.playerMuted, fontSize: 11 },
  remove: { color: colors.paper, fontSize: 25, padding: 8 },
  note: { color: semanticColors.text.playerMuted, fontSize: 12 },
  shareButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 25, backgroundColor: colors.yellow },
  shareText: { color: colors.ink, fontSize: 13, fontWeight: '900', letterSpacing: 0.5 },
});
