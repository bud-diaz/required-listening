import { Text, View } from 'react-native';
import { CollectionPicker } from '../../components/CollectionPicker';
import { SavedMusicItemRow } from '../../components/SavedMusicItemRow';
import { useRuntimeMusicCatalog } from '../../music/catalog';
import { useMusicLibraryStore } from '../../stores/music-library-store';
import { MusicStatePanel } from '../../ui/music';
import { Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignButton, SignPanel } from '../../ui/signage';
import { colors, space, type } from '../../ui/theme';

export default function LikedSongs() {
  const catalog = useRuntimeMusicCatalog();
  const savedItems = useMusicLibraryStore((state) => state.savedItems);
  const removeItem = useMusicLibraryStore((state) => state.removeItem);
  const liked = savedItems.filter((item) => item.entityType === 'track');

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Your music</Kicker>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>Liked songs</Text>
        <Text style={[type.body, { color: colors.ink }]}>
          Exact recordings you’ve liked from artist and track pages.
        </Text>
      </View>
      <RoadDivider />

      {liked.length === 0 ? (
        <MusicStatePanel
          state="empty"
          title="No liked songs yet"
          message="Like an exact track from its track page to save it here."
        />
      ) : (
        <View style={{ gap: space.md }}>
          {liked.map((item) => (
            <SignPanel key={item.id}>
              <SavedMusicItemRow item={item} catalog={catalog} />
              <SignButton label="Remove" variant="outline" onPress={() => void removeItem(item.id)} />
              <CollectionPicker itemId={item.id} />
            </SignPanel>
          ))}
        </View>
      )}
    </Screen>
  );
}
