import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import {
  searchLocalCatalog,
  useRuntimeMusicCatalog,
  versionAvailability,
  versionsForTrack,
} from '../music/catalog';
import { ProviderSearchSheet, type ProviderSearchRequest } from '../components/ProviderSearchSheet';
import { useFamilyStore } from '../stores/family-store';
import { ArtistCard, MusicStatePanel, TrackRow } from '../ui/music';
import { Kicker, Screen } from '../ui/primitives';
import { RoadDivider, SignButton, SignPanel } from '../ui/signage';
import { colors, space, type } from '../ui/theme';

export default function CatalogSearch() {
  const catalog = useRuntimeMusicCatalog();
  const providers = useFamilyStore((state) => state.settings!.providers);
  const observedOffline = useObservedWebOffline();
  const [query, setQuery] = useState('');
  const [providerRequest, setProviderRequest] = useState<ProviderSearchRequest | null>(null);
  const trimmedQuery = query.trim();
  const results = useMemo(
    () => searchLocalCatalog(catalog, trimmedQuery),
    [catalog, trimmedQuery],
  );
  const artistsById = useMemo(
    () => new Map(catalog.artists.map((artist) => [artist.id, artist])),
    [catalog.artists],
  );
  const resultCount = results.artists.length + results.tracks.length + results.releases.length;

  return (
    <Screen>
      <View style={styles.heading}>
        <Kicker color={colors.ink}>Eligible local catalog first</Kicker>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>Search</Text>
        <Text style={[type.body, { color: colors.ink }]}>
          Search only the approved music available for this family’s current lane.
        </Text>
      </View>

      <View style={styles.searchBox}>
        <TextInput
          accessibilityLabel="Search approved artists and tracks"
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          onChangeText={setQuery}
          placeholder="Artist or track"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          style={styles.input}
          underlineColorAndroid="transparent"
          value={query}
        />
        {trimmedQuery ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => setQuery('')}
            style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
          >
            <Text style={styles.clearText}>CLEAR</Text>
          </Pressable>
        ) : null}
      </View>

      {!trimmedQuery ? (
        <SignPanel title="Search the guide">
          <Text style={[type.body, { color: colors.ink }]}>
            Try an artist or song from the approved curriculum. Nothing you type here is saved.
          </Text>
        </SignPanel>
      ) : resultCount === 0 ? (
        <MusicStatePanel
          state="empty"
          title="No eligible local match"
          message={`“${trimmedQuery}” is not in the approved catalog available for this lane. Try another artist or track.`}
          action={{ label: 'Clear search', onPress: () => setQuery('') }}
        />
      ) : (
        <View style={styles.results} accessibilityLiveRegion="polite">
          <Text style={styles.resultCount}>{resultCount} LOCAL {resultCount === 1 ? 'RESULT' : 'RESULTS'}</Text>

          {results.artists.length ? (
            <View style={styles.section}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Artists</Text>
              <View style={styles.artistGrid}>
                {results.artists.map((artist) => (
                  <ArtistCard
                    key={artist.id}
                    name={artist.name}
                    context="Approved curriculum catalog"
                    monogram={artist.monogram ?? undefined}
                    onPress={() => router.push({ pathname: '/artist/[artistId]', params: { artistId: artist.id } })}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {results.tracks.length ? (
            <View style={styles.section}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Tracks</Text>
              {results.tracks.map((track) => {
                const artist = artistsById.get(track.artistId);
                const version = versionsForTrack(catalog, track.id)[0];
                return (
                  <TrackRow
                    key={track.id}
                    title={track.title}
                    artist={artist?.name ?? 'Unknown artist'}
                    metadata={`${track.selectionType} · Local curriculum record`}
                    monogram={artist?.monogram ?? undefined}
                    availability={versionAvailability(version)}
                    onPress={() => router.push({ pathname: '/track/[trackId]', params: { trackId: track.id } })}
                  />
                );
              })}
            </View>
          ) : null}

          {results.releases.length ? (
            <View style={styles.section}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Verified releases</Text>
              {results.releases.map((release) => (
                <TrackRow
                  key={release.id}
                  title={release.title}
                  artist={release.artistIds.map((id) => artistsById.get(id)?.name).filter(Boolean).join(', ')}
                  metadata={[release.releaseType, release.releaseYear].filter(Boolean).join(' · ')}
                  availability="available"
                  onPress={() => router.push({ pathname: '/album/[albumId]', params: { albumId: release.id } })}
                />
              ))}
            </View>
          ) : null}
        </View>
      )}

      <RoadDivider />
      <View style={styles.section}>
        <View style={styles.heading}>
          <Kicker color={colors.ink}>Separate external action</Kicker>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Search a music service</Text>
          <Text style={[type.small, { color: colors.ink }]}>
            External results can change and are not verified catalog matches. Local lessons and search remain available offline.
          </Text>
        </View>
        {!trimmedQuery ? (
          <MusicStatePanel
            state="empty"
            title="Enter a search first"
            message="Type an artist or track above before leaving the app to search a music service."
          />
        ) : observedOffline ? (
          <MusicStatePanel
            state="offline"
            title="External search needs a connection"
            message="This browser reports that it is offline. Local catalog results and downloaded learning remain available."
            action={{ label: 'Browse local curriculum', onPress: () => router.push('/explore') }}
          />
        ) : providers.length === 0 ? (
          <MusicStatePanel
            state="restricted"
            title="No external service selected"
            message="A grown-up can choose an allowed music service in Settings. Local catalog results still work."
            action={{ label: 'Open settings', onPress: () => router.push('/settings') }}
          />
        ) : (
          <SignButton
            label={`Search providers for “${trimmedQuery}” ↗`}
            variant="ink"
            onPress={() => setProviderRequest({
              query: trimmedQuery,
              heading: `Search externally for “${trimmedQuery}”`,
              guidance: 'This opens changing search results outside Listening Required. It does not identify, approve, or play a specific recording.',
            })}
          />
        )}
      </View>

      <ProviderSearchSheet request={providerRequest} onClose={() => setProviderRequest(null)} />
    </Screen>
  );
}

/** Native has no connectivity dependency in this phase; only report the browser signal when observed. */
function useObservedWebOffline() {
  const [offline, setOffline] = useState<boolean | null>(() =>
    Platform.OS === 'web' && typeof navigator !== 'undefined' ? !navigator.onLine : null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  return offline;
}

const styles = StyleSheet.create({
  heading: { gap: space.xs },
  searchBox: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: colors.ink,
    borderRadius: 9,
    backgroundColor: colors.paper,
    overflow: 'hidden',
  },
  input: { flex: 1, minWidth: 0, minHeight: 52, paddingHorizontal: space.md, color: colors.ink, fontSize: 17, fontWeight: '700' },
  clear: { minWidth: 68, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.sm, backgroundColor: colors.ink },
  clearText: { color: colors.paper, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  pressed: { opacity: 0.82 },
  results: { gap: space.lg },
  resultCount: { ...type.kicker, color: colors.muted },
  section: { gap: space.sm },
  sectionTitle: { ...type.h2, color: colors.ink },
  artistGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
