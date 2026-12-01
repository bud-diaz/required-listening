import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useRuntimeMusicCatalog, verifiedRelease, versionAvailability, versionsForTrack } from '../../music/catalog';
import { MusicArtwork, MusicStatePanel, TrackRow } from '../../ui/music';
import { Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignButton } from '../../ui/signage';
import { colors, space, type } from '../../ui/theme';
import { createSavedRelease, savedMusicItemId } from '../../music/collections';
import { useMusicLibraryStore } from '../../stores/music-library-store';

export default function ReleaseProfile() {
  const params = useLocalSearchParams<{ albumId?: string | string[] }>();
  const albumId = Array.isArray(params.albumId) ? params.albumId[0] : params.albumId;
  const catalog = useRuntimeMusicCatalog();
  const release = albumId ? verifiedRelease(catalog, albumId) : null;
  const savedItems = useMusicLibraryStore((state) => state.savedItems);
  const saveItem = useMusicLibraryStore((state) => state.saveItem);
  const removeItem = useMusicLibraryStore((state) => state.removeItem);

  if (!release) {
    return (
      <Screen>
        <MusicStatePanel
          state="empty"
          title="Verified release unavailable"
          message="This release is missing, partial, or outside the approved catalog for the current family. Partial metadata never becomes a public release profile."
          action={{ label: 'Back to Explore', onPress: () => router.replace('/explore') }}
        />
      </Screen>
    );
  }

  const artists = release.artistIds
    .map((artistId) => catalog.artists.find((artist) => artist.id === artistId))
    .filter((artist): artist is NonNullable<typeof artist> => !!artist);
  const tracks = catalog.tracks.filter((track) => track.releaseId === release.id);
  const savedId = savedMusicItemId('release', release.id);
  const isSaved = savedItems.some((item) => item.id === savedId);

  return (
    <Screen>
      <View style={styles.hero}>
        <MusicArtwork monogram={release.title.slice(0, 2).toUpperCase()} size={128} />
        <View style={styles.heroCopy}>
          <Kicker color={colors.ink}>Verified release metadata</Kicker>
          <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>{release.title}</Text>
          <Text style={[type.h2, { color: colors.ink }]}>{artists.map((artist) => artist.name).join(', ')}</Text>
          <Text style={[type.small, { color: colors.muted }]}>
            {[release.releaseType, release.releaseYear].filter(Boolean).join(' · ')} · Abstract placeholder art
          </Text>
        </View>
      </View>
      {artists.map((artist) => (
        <SignButton
          key={artist.id}
          label={`Open ${artist.name} profile →`}
          variant="outline"
          onPress={() => router.push({ pathname: '/artist/[artistId]', params: { artistId: artist.id } })}
        />
      ))}
      <SignButton
        label={isSaved ? 'Remove saved release' : '+ Save release'}
        variant={isSaved ? 'outline' : 'ink'}
        onPress={() => void (isSaved
          ? removeItem(savedId)
          : saveItem(createSavedRelease(catalog, release)))}
      />
      <RoadDivider />

      <View style={styles.section}>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.ink }]}>Verified track list</Text>
        {tracks.length === 0 ? (
          <MusicStatePanel
            state="empty"
            title="No verified track associations"
            message="The release metadata is verified, but no eligible track association is available for this lane."
          />
        ) : tracks.map((track) => {
          const artist = catalog.artists.find((candidate) => candidate.id === track.artistId);
          const version = versionsForTrack(catalog, track.id)[0];
          return (
            <TrackRow
              key={track.id}
              title={track.title}
              artist={artist?.name ?? 'Unknown artist'}
              metadata={track.selectionType}
              monogram={artist?.monogram ?? undefined}
              availability={versionAvailability(version)}
              onPress={() => router.push({ pathname: '/track/[trackId]', params: { trackId: track.id } })}
            />
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.lg },
  heroCopy: { flex: 1, minWidth: 180, gap: space.xs },
  section: { gap: space.sm },
});
