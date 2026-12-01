import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ProviderSearchSheet, type ProviderSearchRequest } from '../../components/ProviderSearchSheet';
import {
  learningLinksForReferences,
  referencesForTrack,
  useRuntimeMusicCatalog,
  verifiedRelease,
  versionAvailability,
  versionsForTrack,
} from '../../music/catalog';
import { useFamilyStore } from '../../stores/family-store';
import { createLikedTrack, savedMusicItemId } from '../../music/collections';
import { useMusicLibraryStore } from '../../stores/music-library-store';
import { MusicArtwork, MusicStatePanel } from '../../ui/music';
import { Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignButton, SignPanel } from '../../ui/signage';
import { colors, space, type } from '../../ui/theme';

export default function TrackProfile() {
  const params = useLocalSearchParams<{ trackId?: string | string[] }>();
  const trackId = Array.isArray(params.trackId) ? params.trackId[0] : params.trackId;
  const catalog = useRuntimeMusicCatalog();
  const providers = useFamilyStore((state) => state.settings!.providers);
  const [providerRequest, setProviderRequest] = useState<ProviderSearchRequest | null>(null);
  const savedItems = useMusicLibraryStore((state) => state.savedItems);
  const saveItem = useMusicLibraryStore((state) => state.saveItem);
  const removeItem = useMusicLibraryStore((state) => state.removeItem);
  const track = catalog.tracks.find((candidate) => candidate.id === trackId);
  const artist = track ? catalog.artists.find((candidate) => candidate.id === track.artistId) : undefined;
  const versions = track ? versionsForTrack(catalog, track.id) : [];
  const version = versions[0];
  const references = track ? referencesForTrack(catalog, track.id) : [];
  const learningLinks = learningLinksForReferences(references);
  const release = track?.releaseId ? verifiedRelease(catalog, track.releaseId) : null;
  const savedId = track && version ? savedMusicItemId('track', track.id, version.id) : null;
  const isLiked = !!savedId && savedItems.some((item) => item.id === savedId);

  if (!track || !artist || !version) {
    return (
      <Screen>
        <MusicStatePanel
          state="restricted"
          title="Track unavailable"
          message="This track version is not in the approved catalog for the current family, lane, and installed curriculum."
          action={{ label: 'Back to search', onPress: () => router.replace('/search') }}
        />
      </Screen>
    );
  }

  const availability = versionAvailability(version);
  const versionLabel = [
    version.descriptor.vocalStatus,
    version.descriptor.performance,
    version.descriptor.mastering,
    version.descriptor.media,
  ].filter((value) => value !== 'unknown').join(' · ') || 'Recording details not verified';
  const providerGuidance = version.requiresCaregiverPreview
    ? 'Parent preview required every time. This opens changing search results, not a verified version. Preview the exact result before playing.'
    : version.descriptor.vocalStatus === 'explicit'
      ? 'This catalog version is marked explicit. External search results can change, so preview the exact result before playing.'
      : 'This opens changing search results, not a guaranteed recording. Confirm the exact result before playing.';

  return (
    <Screen>
      <View style={styles.hero}>
        <MusicArtwork monogram={artist.monogram ?? artist.name.slice(0, 2).toUpperCase()} size={128} />
        <View style={styles.heroCopy}>
          <Kicker color={colors.ink}>Verified local track identity</Kicker>
          <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>{track.title}</Text>
          <Text style={[type.h2, { color: colors.ink }]}>{artist.name}</Text>
          <Text style={[type.small, { color: colors.muted }]}>{track.selectionType} · {versionLabel}</Text>
        </View>
      </View>

      <SignButton
        label={`Open ${artist.name} profile →`}
        variant="outline"
        onPress={() => router.push({ pathname: '/artist/[artistId]', params: { artistId: artist.id } })}
      />
      <SignButton
        label={isLiked ? 'Remove from liked tracks' : '♡ Like this exact track'}
        variant={isLiked ? 'outline' : 'ink'}
        onPress={() => {
          if (!savedId) return;
          void (isLiked ? removeItem(savedId) : saveItem(createLikedTrack(catalog, track, version)));
        }}
      />
      <RoadDivider />

      <View style={styles.section}>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.ink }]}>Listen safely</Text>
        <SignPanel tone={availability === 'available' ? 'paper' : 'warning'}>
          <Kicker color={colors.ink}>{availability === 'preview-required' ? 'Parent preview required' : availability === 'explicit' ? 'Explicit version' : 'Provider search only'}</Kicker>
          <Text style={[type.body, { color: colors.ink }]}>{providerGuidance}</Text>
          {version.caregiverNote ? <Text style={[type.small, { color: colors.ink }]}>Note: {version.caregiverNote}</Text> : null}
          {providers.length === 0 ? (
            <SignButton label="Choose a music service in Settings" variant="outline" onPress={() => router.push('/settings')} />
          ) : (
            <SignButton
              label="Search music services ↗"
              variant="ink"
              onPress={() => setProviderRequest({
                query: `${track.title} ${artist.name}`,
                heading: `Search for “${track.title}” — ${artist.name}`,
                guidance: providerGuidance,
                caregiverNote: version.caregiverNote,
              })}
            />
          )}
        </SignPanel>
        <Text style={[type.small, { color: colors.muted }]}>
          Opening a provider search does not mark this played, completed, verified, or added to history.
        </Text>
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.ink }]}>Listen & Learn</Text>
        {learningLinks.length === 0 ? (
          <MusicStatePanel
            state="empty"
            title="No eligible learning link"
            message="This local track identity has no lesson available for the current lane."
          />
        ) : (
          learningLinks.map((link) => (
            <SignPanel key={link.key}>
              <Kicker color={colors.ink}>{link.title}</Kicker>
              <Text style={[type.small, { color: colors.muted }]}>{link.detail}</Text>
              <SignButton label="Open existing learning route →" variant="outline" onPress={() => router.push(link.href)} />
            </SignPanel>
          ))
        )}
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.ink }]}>Release</Text>
        {release ? (
          <SignPanel>
            <Text style={[type.h2, { color: colors.ink }]}>{release.title}</Text>
            <Text style={[type.small, { color: colors.muted }]}>
              {[release.releaseType, release.releaseYear].filter(Boolean).join(' · ')}
            </Text>
            <SignButton
              label="Open verified release →"
              variant="outline"
              onPress={() => router.push({ pathname: '/album/[albumId]', params: { albumId: release.id } })}
            />
          </SignPanel>
        ) : (
          <MusicStatePanel
            state="empty"
            title="Release not verified"
            message="The approved curriculum does not provide a verified album, single, date, or cover-art association for this track."
          />
        )}
      </View>

      <ProviderSearchSheet request={providerRequest} onClose={() => setProviderRequest(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.lg },
  heroCopy: { flex: 1, minWidth: 180, gap: space.xs },
  section: { gap: space.sm },
});
