import { Text } from 'react-native';
import { router } from 'expo-router';
import type { NormalizedCatalog } from '../music/catalog';
import type { SavedMusicItem } from '../music/collections';
import { ArtistCard, TrackRow } from '../ui/music';
import { SignButton, SignPanel } from '../ui/signage';
import { colors, type } from '../ui/theme';

/** Renders a saved/liked item from current catalog data when possible, honestly falling back to its saved snapshot otherwise. */
export function SavedMusicItemRow({ item, catalog }: { item: SavedMusicItem; catalog: NormalizedCatalog }) {
  if (item.source.entityType === 'track') {
    const snapshot = item.source;
    const unavailable = catalog.unavailableItems.find((entry) => entry.trackVersionId === item.trackVersionId);
    const stillAvailable = !unavailable && catalog.trackVersions.some((version) => version.id === item.trackVersionId);
    return (
      <TrackRow
        title={snapshot.track.title}
        artist={snapshot.artistName}
        monogram={snapshot.artistMonogram ?? undefined}
        metadata={stillAvailable
          ? undefined
          : unavailable?.reason === 'source-removed'
            ? 'No longer in your installed curriculum'
            : 'This exact recording is no longer verified'}
        availability={stillAvailable ? 'available' : 'unavailable'}
        onPress={stillAvailable
          ? () => router.push({ pathname: '/track/[trackId]', params: { trackId: item.catalogId } })
          : undefined}
      />
    );
  }

  if (item.source.entityType === 'artist') {
    const liveArtist = catalog.artists.find((candidate) => candidate.id === item.catalogId);
    const name = liveArtist?.name ?? item.source.artist.name;
    const monogram = liveArtist?.monogram ?? item.source.artist.monogram ?? undefined;
    return (
      <ArtistCard
        name={name}
        context={liveArtist ? 'Saved artist' : 'No longer in your installed curriculum'}
        monogram={monogram}
        onPress={liveArtist
          ? () => router.push({ pathname: '/artist/[artistId]', params: { artistId: item.catalogId } })
          : undefined}
      />
    );
  }

  const liveRelease = catalog.releases.find((candidate) => candidate.id === item.catalogId);
  const title = liveRelease?.title ?? item.source.release.title;
  const artistNames = item.source.artistNames.join(', ');

  return (
    <SignPanel>
      <Text style={[type.h2, { color: colors.ink }]}>{title}</Text>
      <Text style={[type.small, { color: colors.muted }]}>{artistNames}</Text>
      {liveRelease ? (
        <SignButton
          label="Open verified release →"
          variant="outline"
          onPress={() => router.push({ pathname: '/album/[albumId]', params: { albumId: item.catalogId } })}
        />
      ) : (
        <Text style={[type.small, { color: colors.muted }]}>No longer verified in the current catalog.</Text>
      )}
    </SignPanel>
  );
}
