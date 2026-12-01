import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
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
import { useFamilyStore } from '../../stores/family-store';
import { createSavedArtist, savedMusicItemId } from '../../music/collections';
import { useMusicLibraryStore } from '../../stores/music-library-store';
import { MusicArtwork, MusicStatePanel, TrackRow } from '../../ui/music';
import { Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignButton, SignPanel } from '../../ui/signage';
import { colors, space, type } from '../../ui/theme';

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
  const versionIds = new Set(
    catalog.trackVersions.filter((version) => trackIds.has(version.trackId)).map((version) => version.id),
  );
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
      <Screen>
        <MusicStatePanel
          state="restricted"
          title="Artist unavailable"
          message="This artist is not in the approved catalog for the current family, lane, and installed curriculum."
          action={{ label: 'Back to Explore', onPress: () => router.replace('/explore') }}
        />
      </Screen>
    );
  }

  const context = artistLearningContext(artist, installedPacks);
  const coreSource = artist.sources.find((source) => source.collectionId === CORE_COLLECTION_ID && source.unitId);
  const coreUnit = coreSource?.unitId ? units.find((unit) => unit.id === coreSource.unitId) : undefined;
  const contextSummary = context?.summary || coreUnit?.whyItMatters || null;

  return (
    <Screen>
      <View style={styles.hero}>
        <MusicArtwork monogram={artist.monogram ?? artist.name.slice(0, 2).toUpperCase()} shape="disc" size={128} />
        <View style={styles.heroCopy}>
          <Kicker color={colors.ink}>Verified curriculum identity</Kicker>
          <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>{artist.name}</Text>
          <Text style={[type.small, { color: colors.muted }]}>Monogram art · no unlicensed portrait</Text>
        </View>
      </View>
      <SignButton
        label={isSaved ? 'Remove saved artist' : '+ Save artist'}
        variant={isSaved ? 'outline' : 'ink'}
        onPress={() => {
          if (!artist || !savedId) return;
          void (isSaved ? removeItem(savedId) : saveItem(createSavedArtist(artist)));
        }}
      />
      <RoadDivider />

      <View style={styles.section}>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.ink }]}>Cultural Context</Text>
        {context && contextSummary ? (
          <SignPanel>
            <Text style={[type.body, { color: colors.ink }]}>{contextSummary}</Text>
            <SignButton label={`${context.routeLabel} →`} variant="ink" onPress={() => router.push(context.routeHref)} />
          </SignPanel>
        ) : (
          <MusicStatePanel
            state="empty"
            title="No reviewed artist context"
            message="This verified credit appears in approved listening selections, but the catalog has no reviewed biography or artist briefing. We will not invent one."
          />
        )}
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.ink }]}>Required Listening</Text>
        <Text style={[type.small, { color: colors.ink }]}>
          {lessonCount > 0 ? `${exploredLessonCount} of ${lessonCount} linked lessons explored` : 'No linked lesson is available for this lane.'}
        </Text>
        {learningLinks.length === 0 ? (
          <MusicStatePanel
            state="empty"
            title="No linked learning route"
            message="The local artist credit is verified, but it has no eligible lesson reference in the current catalog."
          />
        ) : (
          learningLinks.map((link) => (
            <SignPanel key={link.key}>
              <Kicker color={colors.ink}>{link.title}</Kicker>
              <Text style={[type.small, { color: colors.muted }]}>{link.detail}</Text>
              <SignButton label="Open learning →" variant="outline" onPress={() => router.push(link.href)} />
            </SignPanel>
          ))
        )}
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.ink }]}>Approved tracks</Text>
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
                metadata={`${track.selectionType} · ${version?.descriptor.vocalStatus ?? 'version unknown'}`}
                monogram={artist.monogram ?? undefined}
                availability={versionAvailability(version)}
                onPress={() => router.push({ pathname: '/track/[trackId]', params: { trackId: track.id } })}
              />
            );
          })
        )}
      </View>

      <MusicStatePanel
        state="empty"
        title="No verified release list"
        message="Albums, dates, genres, related artists, and cover art stay hidden until the normalized catalog has reviewed metadata and rights."
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.lg },
  heroCopy: { flex: 1, minWidth: 180, gap: space.xs },
  section: { gap: space.sm },
});
