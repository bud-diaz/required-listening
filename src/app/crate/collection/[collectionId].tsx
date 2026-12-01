import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CollectionArtworkPicker } from '../../../components/CollectionArtworkPicker';
import { SavedMusicItemRow } from '../../../components/SavedMusicItemRow';
import { useRuntimeMusicCatalog } from '../../../music/catalog';
import { sharedMusicCollectionItems } from '../../../music/collections';
import { useConnectedFamilyStore } from '../../../stores/connected-family-store';
import { useMusicLibraryStore } from '../../../stores/music-library-store';
import { MusicStatePanel } from '../../../ui/music';
import { Kicker, Screen } from '../../../ui/primitives';
import { RoadDivider, SignButton, SignPanel } from '../../../ui/signage';
import { colors, space, TOUCH, type } from '../../../ui/theme';

export default function CollectionDetail() {
  const params = useLocalSearchParams<{ collectionId?: string | string[] }>();
  const collectionId = Array.isArray(params.collectionId) ? params.collectionId[0] : params.collectionId;
  const catalog = useRuntimeMusicCatalog();
  const collections = useMusicLibraryStore((state) => state.collections);
  const collectionItems = useMusicLibraryStore((state) => state.collectionItems);
  const savedItems = useMusicLibraryStore((state) => state.savedItems);
  const renameCollection = useMusicLibraryStore((state) => state.renameCollection);
  const setCollectionArtwork = useMusicLibraryStore((state) => state.setCollectionArtwork);
  const removeCollection = useMusicLibraryStore((state) => state.removeCollection);
  const removeItemFromCollection = useMusicLibraryStore((state) => state.removeItemFromCollection);
  const moveCollectionItem = useMusicLibraryStore((state) => state.moveCollectionItem);
  const connectedMode = useConnectedFamilyStore((state) => state.mode);
  const connectedChildren = useConnectedFamilyStore((state) => state.children);
  const sharedCollectionsByChild = useConnectedFamilyStore((state) => state.sharedCollectionsByChild);
  const shareMusicCollection = useConnectedFamilyStore((state) => state.shareMusicCollection);
  const unshareMusicCollection = useConnectedFamilyStore((state) => state.unshareMusicCollection);

  const collection = collections.find((candidate) => candidate.id === collectionId);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');

  if (!collection) {
    return (
      <Screen>
        <MusicStatePanel
          state="empty"
          title="Collection not found"
          message="This collection may have been deleted on this device."
          action={{ label: 'Back to Crate', onPress: () => router.replace('/crate') }}
        />
      </Screen>
    );
  }

  const items = collectionItems
    .filter((entry) => entry.collectionId === collection.id)
    .sort((a, b) => a.position - b.position)
    .flatMap((entry) => {
      const item = savedItems.find((candidate) => candidate.id === entry.itemId);
      return item ? [{ entry, item }] : [];
    });

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>My collections</Kicker>
        {editingName ? (
          <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
            <TextInput
              value={draftName}
              onChangeText={setDraftName}
              accessibilityLabel="Collection name"
              autoFocus
              style={{
                flex: 1,
                minHeight: TOUCH,
                borderWidth: 1.5,
                borderColor: colors.ink,
                borderRadius: 6,
                paddingHorizontal: space.md,
                fontSize: 20,
                fontWeight: '800',
                color: colors.ink,
                backgroundColor: colors.paper,
              }}
            />
            <SignButton
              label="Save"
              onPress={() => {
                const trimmed = draftName.trim();
                if (trimmed) void renameCollection(collection.id, trimmed);
                setEditingName(false);
              }}
            />
          </View>
        ) : (
          <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>{collection.name}</Text>
        )}
        <Text style={[type.small, { color: colors.muted }]}>
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
        {!editingName ? (
          <SignButton
            label="Rename"
            variant="outline"
            onPress={() => {
              setDraftName(collection.name);
              setEditingName(true);
            }}
          />
        ) : null}
        <SignButton
          label="Delete collection"
          variant="danger"
          onPress={() => {
            void removeCollection(collection.id);
            router.replace('/crate');
          }}
        />
      </View>

      <View style={{ gap: space.sm }}>
        <Text style={[type.small, { color: colors.muted, fontWeight: '700' }]}>Artwork</Text>
        <CollectionArtworkPicker
          value={collection.artworkKey}
          onChange={(key) => void setCollectionArtwork(collection.id, key)}
        />
      </View>

      {connectedMode === 'caregiver' ? (
        <View style={{ gap: space.sm }}>
          <Text style={[type.small, { color: colors.muted, fontWeight: '700' }]}>Share with a connected listener</Text>
          {connectedChildren.length === 0 ? (
            <Text style={[type.small, { color: colors.muted }]}>No connected listeners yet.</Text>
          ) : (
            connectedChildren.map((child) => {
              const shared = (sharedCollectionsByChild[child.id] ?? []).find((item) => item.id === collection.id);
              return (
                <View key={child.id} style={{ gap: space.xs }}>
                  <SignButton
                    label={shared ? `Update shared copy for ${child.nickname}` : `Share with ${child.nickname}`}
                    variant="ink"
                    onPress={() => void shareMusicCollection({
                      childId: child.id,
                      collectionId: collection.id,
                      name: collection.name,
                      artworkKey: collection.artworkKey,
                      items: sharedMusicCollectionItems(collection.id, collectionItems, savedItems),
                      expectedRevision: shared?.revision ?? null,
                    })}
                  />
                  {shared ? (
                    <SignButton
                      label={`Stop sharing with ${child.nickname}`}
                      variant="outline"
                      onPress={() => void unshareMusicCollection(child.id, collection.id)}
                    />
                  ) : null}
                </View>
              );
            })
          )}
        </View>
      ) : null}

      <RoadDivider />

      {items.length === 0 ? (
        <MusicStatePanel
          state="empty"
          title="No items yet"
          message="Add liked songs, saved artists, or saved releases to this collection from their pages."
        />
      ) : (
        <View style={{ gap: space.md }}>
          {items.map(({ entry, item }, index) => (
            <SignPanel key={entry.itemId}>
              <SavedMusicItemRow item={item} catalog={catalog} />
              <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
                <SignButton
                  label="Move up"
                  variant="outline"
                  disabled={index === 0}
                  onPress={() => void moveCollectionItem(collection.id, entry.itemId, -1)}
                />
                <SignButton
                  label="Move down"
                  variant="outline"
                  disabled={index === items.length - 1}
                  onPress={() => void moveCollectionItem(collection.id, entry.itemId, 1)}
                />
                <SignButton
                  label="Remove"
                  variant="outline"
                  onPress={() => void removeItemFromCollection(collection.id, entry.itemId)}
                />
              </View>
            </SignPanel>
          ))}
        </View>
      )}
    </Screen>
  );
}
