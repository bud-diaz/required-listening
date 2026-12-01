import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { units } from '../../content';
import { CORE_COLLECTION_ID, isContentExplored } from '../../domain/content-ref';
import {
  artistLearningContext,
  learningLinksForReferences,
  tracksForArtist,
  useRuntimeMusicCatalog,
  versionAvailability,
  versionsForTrack,
} from '../../music/catalog';
import { createSavedArtist, savedMusicItemId } from '../../music/collections';
import { useFamilyStore } from '../../stores/family-store';
import { useMusicLibraryStore } from '../../stores/music-library-store';
import { MusicArtwork, MusicStatePanel, TrackRow } from '../../ui/music';
import { MusicScreen, RoundIconButton, SectionHeading } from '../../ui/music/ShowcaseUI';
import { colors, semanticColors } from '../../ui/theme';

export default function ArtistProfile() {
  const params = useLocalSearchParams<{ artistId?: string | string[] }>();
  const artistId = Array.isArray(params.artistId) ? params.artistId[0] : params.artistId;
  const catalog = useRuntimeMusicCatalog();
  const installedPacks = useFamilyStore((state) => state.installedPacks);
  const explored = useFamilyStore((state) => state.explored);
  const savedItems = useMusicLibraryStore((state) => state.savedItems);
  const saveItem = useMusicLibraryStore((state) => state.saveItem);
  const removeItem = useMusicLibraryStore((state) => state.removeItem);
  const artist = catalog.artists.find((candidate) => candidate.id === artistId);
  const tracks = artist ? tracksForArtist(catalog, artist.id) : [];
  const trackIds = new Set(tracks.map((track) => track.id));
  const versionIds = new Set(catalog.trackVersions.filter((version) => trackIds.has(version.trackId)).map((version) => version.id));
  const references = catalog.educationalReferences.filter((reference) => versionIds.has(reference.trackVersionId));
  const learningLinks = learningLinksForReferences(references);
  const lessonReferences = references.filter((reference) => reference.lessonId);
  const exploredLessonCount = new Set(lessonReferences.filter((reference) => isContentExplored(explored, {
    collectionId: reference.collectionId,
    lessonId: reference.lessonId!,
  })).map((reference) => `${reference.collectionId}:${reference.lessonId}`)).size;
  const lessonCount = new Set(lessonReferences.map((reference) => `${reference.collectionId}:${reference.lessonId}`)).size;
  const savedId = artist ? savedMusicItemId('artist', artist.id) : null;
  const isSaved = !!savedId && savedItems.some((item) => item.id === savedId);

  if (!artist) {
    return (
      <MusicScreen>
        <MusicStatePanel
          state="restricted"
          title="Artist unavailable"
          message="This artist is not in the approved catalog for the current family, lane, and installed curriculum."
          action={{ label: 'Back to Explore', onPress: () => router.replace('/explore') }}
        />
      </MusicScreen>
    );
  }

  const context = artistLearningContext(artist, installedPacks);
  const coreSource = artist.sources.find((source) => source.collectionId === CORE_COLLECTION_ID && source.unitId);
  const coreUnit = coreSource?.unitId ? units.find((unit) => unit.id === coreSource.unitId) : undefined;
  const contextSummary = context?.summary || coreUnit?.whyItMatters || null;
  const primaryLearningLink = learningLinks[0];

  return (
    <MusicScreen contentContainerStyle={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.hero}>
        <View style={styles.heroActions}>
          <RoundIconButton label="Go back" glyph="‹" onPress={() => router.back()} />
          <View style={styles.headerSpacer} />
        </View>
        <View style={styles.heroArt}>
          <View style={styles.sun} />
          <View style={[styles.band, styles.bandOne]} />
          <View style={[styles.band, styles.bandTwo]} />
          <View style={[styles.band, styles.bandThree]} />
          <MusicArtwork monogram={artist.monogram ?? artist.name.slice(0, 2).toUpperCase()} shape="disc" size={124} />
        </View>
        <Text accessibilityRole="header" style={styles.artistName}>{artist.name.toUpperCase()}</Text>
      </View>

      <View style={styles.primaryActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open artist learning route"
          disabled={!primaryLearningLink && !context}
          onPress={() => router.push((primaryLearningLink?.href ?? context?.routeHref ?? '/units') as Parameters<typeof router.push>[0])}
          style={({ pressed }) => [styles.playButton, pressed && styles.pressed, !primaryLearningLink && !context && styles.disabled]}
        >
          <Text style={styles.playButtonText}>▶  OPEN ROUTE</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isSaved ? 'Remove saved artist' : 'Add artist to Crate'}
          onPress={() => void (isSaved ? removeItem(savedId!) : saveItem(createSavedArtist(artist)))}
          style={({ pressed }) => [styles.saveButton, pressed && styles.pressed]}
        >
          <Text style={styles.saveButtonText}>{isSaved ? '✓ SAVED' : '＋ ADD TO CRATE'}</Text>
        </Pressable>
      </View>

      <View style={styles.section}>
        <SectionHeading title="Essential Tracks" />
        {tracks.length === 0 ? (
          <MusicStatePanel state="empty" title="No eligible tracks" />
        ) : (
          tracks.map((track) => {
            const version = versionsForTrack(catalog, track.id)[0];
            return (
              <TrackRow
                key={track.id}
                title={track.title}
                artist={artist.name}
                metadata={track.selectionType}
                monogram={artist.monogram ?? undefined}
                availability={versionAvailability(version)}
                onPress={() => router.push({ pathname: '/track/[trackId]', params: { trackId: track.id } })}
              />
            );
          })
        )}
      </View>

      <View style={styles.contextPanel}>
        <Text style={styles.contextHeader}>ⓘ  Cultural Context</Text>
        <Text style={styles.contextBody}>
          {contextSummary ?? 'This verified artist credit appears in approved listening selections. Reviewed context has not been published yet.'}
        </Text>
        <Text style={styles.contextProgress}>
          {lessonCount > 0 ? `${exploredLessonCount} of ${lessonCount} linked lessons explored` : 'No linked lesson is available for this lane.'}
        </Text>
      </View>

      {learningLinks.length > 1 ? (
        <View style={styles.section}>
          <SectionHeading title="Required Listening" />
          {learningLinks.slice(1).map((link) => (
            <Pressable
              key={link.key}
              accessibilityRole="button"
              accessibilityLabel={`${link.title}. ${link.detail}`}
              onPress={() => router.push(link.href as Parameters<typeof router.push>[0])}
              style={({ pressed }) => [styles.learningRow, pressed && styles.pressed]}
            >
              <View style={styles.learningCopy}>
                <Text style={styles.learningTitle}>{link.title}</Text>
                <Text style={styles.learningDetail}>{link.detail}</Text>
              </View>
              <Text style={styles.learningArrow}>›</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </MusicScreen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0, paddingTop: 0 },
  hero: { minHeight: 388, overflow: 'hidden', paddingTop: 8, backgroundColor: '#253B28' },
  heroActions: { zIndex: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  headerSpacer: { width: 48, height: 48 },
  heroArt: { flex: 1, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  sun: { position: 'absolute', top: 18, width: 225, height: 225, borderRadius: 113, backgroundColor: colors.yellow },
  band: { position: 'absolute', height: 32, borderRadius: 18, backgroundColor: '#D5422C', transform: [{ rotate: '-10deg' }] },
  bandOne: { width: '90%', top: 142, left: '-8%' },
  bandTwo: { width: '78%', top: 205, right: '-6%' },
  bandThree: { width: '60%', top: 267, left: '8%' },
  artistName: { zIndex: 4, color: colors.paper, fontSize: 39, lineHeight: 38, fontWeight: '900', letterSpacing: -1.6, paddingHorizontal: 14, paddingBottom: 18 },
  primaryActions: { flexDirection: 'row', gap: 9, paddingHorizontal: 14 },
  playButton: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 26, backgroundColor: colors.yellow },
  playButtonText: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  saveButton: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 26, borderWidth: 2, borderColor: colors.ink },
  saveButtonText: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  section: { gap: 8, paddingHorizontal: 14 },
  contextPanel: { marginHorizontal: 14, overflow: 'hidden', borderWidth: 1.5, borderColor: semanticColors.status.info, borderRadius: 10, backgroundColor: '#F5F1E7' },
  contextHeader: { color: colors.paper, fontSize: 15, fontWeight: '900', paddingHorizontal: 12, paddingVertical: 8, backgroundColor: semanticColors.status.info },
  contextBody: { color: colors.ink, fontSize: 13, lineHeight: 19, paddingHorizontal: 12, paddingTop: 11 },
  contextProgress: { color: colors.muted, fontSize: 11, fontWeight: '800', padding: 12 },
  learningRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: semanticColors.border.subtle },
  learningCopy: { flex: 1, gap: 2 },
  learningTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  learningDetail: { color: colors.muted, fontSize: 12 },
  learningArrow: { color: colors.ink, fontSize: 29 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.4 },
});
