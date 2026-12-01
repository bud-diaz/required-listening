import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { CollectionArtworkPicker } from '../../../components/CollectionArtworkPicker';
import type { MusicCollection } from '../../../music/collections';
import { useMusicLibraryStore } from '../../../stores/music-library-store';
import { Kicker, Screen } from '../../../ui/primitives';
import { SignButton } from '../../../ui/signage';
import { colors, space, TOUCH, type } from '../../../ui/theme';

export default function NewCollection() {
  const createCollection = useMusicLibraryStore((state) => state.createCollection);
  const [name, setName] = useState('');
  const [artworkKey, setArtworkKey] = useState<MusicCollection['artworkKey']>('signal');
  const [error, setError] = useState<string | null>(null);

  const onCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Name this collection.');
      return;
    }
    const collection = await createCollection(trimmed, artworkKey);
    router.replace({ pathname: '/crate/collection/[collectionId]', params: { collectionId: collection.id } });
  };

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>My collections</Kicker>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>New collection</Text>
        <Text style={[type.body, { color: colors.ink }]}>
          Group liked songs and saves for a mood, a car ride, or the whole family.
        </Text>
      </View>

      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="Collection name"
        accessibilityLabel="Collection name"
        placeholderTextColor={colors.muted}
        style={{
          minHeight: TOUCH,
          borderWidth: 1.5,
          borderColor: colors.ink,
          borderRadius: 6,
          paddingHorizontal: space.md,
          fontSize: 16,
          color: colors.ink,
          backgroundColor: colors.paper,
        }}
      />

      <View style={{ gap: space.sm }}>
        <Text style={[type.small, { color: colors.muted, fontWeight: '700' }]}>Pick an artwork</Text>
        <CollectionArtworkPicker value={artworkKey} onChange={setArtworkKey} />
      </View>

      {error ? (
        <Text accessibilityRole="alert" style={[type.small, { color: colors.danger, fontWeight: '700' }]}>
          {error}
        </Text>
      ) : null}

      <SignButton label="Create collection" onPress={() => void onCreate()} />
    </Screen>
  );
}
