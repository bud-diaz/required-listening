import { Text, View } from 'react-native';
import { CollectionPicker } from '../../components/CollectionPicker';
import { SavedMusicItemRow } from '../../components/SavedMusicItemRow';
import { useRuntimeMusicCatalog } from '../../music/catalog';
import { useMusicLibraryStore } from '../../stores/music-library-store';
import { MusicStatePanel } from '../../ui/music';
import { Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignButton, SignPanel } from '../../ui/signage';
import { colors, space, type } from '../../ui/theme';

export default function SavedArtistsAndReleases() {
  const catalog = useRuntimeMusicCatalog();
  const savedItems = useMusicLibraryStore((state) => state.savedItems);
  const removeItem = useMusicLibraryStore((state) => state.removeItem);
  const artists = savedItems.filter((item) => item.entityType === 'artist');
  const releases = savedItems.filter((item) => item.entityType === 'release');

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Your music</Kicker>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>Saved artists & releases</Text>
        <Text style={[type.body, { color: colors.ink }]}>
          Artists and verified releases you’ve saved from their profile pages.
        </Text>
      </View>
      <RoadDivider />

      <View style={{ gap: space.sm }}>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.ink }]}>Artists</Text>
        {artists.length === 0 ? (
          <MusicStatePanel
            state="empty"
            title="No saved artists yet"
            message="Save an artist from their profile page to keep them here."
          />
        ) : (
          <View style={{ gap: space.md }}>
            {artists.map((item) => (
              <SignPanel key={item.id}>
                <SavedMusicItemRow item={item} catalog={catalog} />
                <SignButton label="Remove" variant="outline" onPress={() => void removeItem(item.id)} />
                <CollectionPicker itemId={item.id} />
              </SignPanel>
            ))}
          </View>
        )}
      </View>

      <View style={{ gap: space.sm }}>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.ink }]}>Releases</Text>
        {releases.length === 0 ? (
          <MusicStatePanel
            state="empty"
            title="No saved releases yet"
            message="Save a verified release from its release page to keep it here."
          />
        ) : (
          <View style={{ gap: space.md }}>
            {releases.map((item) => (
              <SignPanel key={item.id}>
                <SavedMusicItemRow item={item} catalog={catalog} />
                <SignButton label="Remove" variant="outline" onPress={() => void removeItem(item.id)} />
                <CollectionPicker itemId={item.id} />
              </SignPanel>
            ))}
          </View>
        )}
      </View>
    </Screen>
  );
}
