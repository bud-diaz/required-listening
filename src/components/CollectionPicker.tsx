import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useMusicLibraryStore } from '../stores/music-library-store';
import { Chip } from '../ui/primitives';
import { SignButton } from '../ui/signage';
import { colors, space, TOUCH, type } from '../ui/theme';

/** Lets a saved/liked item join or leave the family's local collections. */
export function CollectionPicker({ itemId }: { itemId: string }) {
  const collections = useMusicLibraryStore((state) => state.collections);
  const collectionItems = useMusicLibraryStore((state) => state.collectionItems);
  const addItemToCollection = useMusicLibraryStore((state) => state.addItemToCollection);
  const removeItemFromCollection = useMusicLibraryStore((state) => state.removeItemFromCollection);
  const createCollection = useMusicLibraryStore((state) => state.createCollection);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  const memberCollectionIds = new Set(
    collectionItems.filter((entry) => entry.itemId === itemId).map((entry) => entry.collectionId)
  );

  return (
    <View style={{ gap: space.xs }}>
      <Text style={[type.small, { color: colors.muted, fontWeight: '700' }]}>Add to a collection</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {collections.map((collection) => {
          const isMember = memberCollectionIds.has(collection.id);
          return (
            <Chip
              key={collection.id}
              label={collection.name}
              selected={isMember}
              onPress={() => void (isMember
                ? removeItemFromCollection(collection.id, itemId)
                : addItemToCollection(collection.id, itemId))}
            />
          );
        })}
      </View>
      <SignButton
        label={creating ? 'Cancel new collection' : '+ New collection'}
        variant="outline"
        onPress={() => setCreating((value) => !value)}
      />
      {creating ? (
        <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Collection name"
            accessibilityLabel="New collection name"
            placeholderTextColor={colors.muted}
            style={{
              flex: 1,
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
          <SignButton
            label="Create"
            onPress={async () => {
              const trimmed = name.trim();
              if (!trimmed) return;
              const collection = await createCollection(trimmed);
              await addItemToCollection(collection.id, itemId);
              setName('');
              setCreating(false);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
