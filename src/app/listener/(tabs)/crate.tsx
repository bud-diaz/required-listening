import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { crateActivity } from '../../../content';
import { EMPTY_CRATE, EMPTY_SHARED_COLLECTIONS, useConnectedFamilyStore } from '../../../stores/connected-family-store';
import { isSupabaseConfigured } from '../../../services/supabase-client';
import { router } from 'expo-router';
import { Body, Button, Card, Chip, Screen } from '../../../ui/primitives';
import { RoadDivider } from '../../../ui/signage';
import { colors, space, TOUCH, type } from '../../../ui/theme';

export default function ListenerCrateScreen() {
  const listenerChildId = useConnectedFamilyStore((s) => s.listenerChildId)!;
  const crate = useConnectedFamilyStore((s) => s.crateByChild[listenerChildId] ?? EMPTY_CRATE);
  const sharedCollections = useConnectedFamilyStore((s) => s.sharedCollectionsByChild[listenerChildId] ?? EMPTY_SHARED_COLLECTIONS);
  const addChildCrateEntry = useConnectedFamilyStore((s) => s.addChildCrateEntry);
  const unlinkListenerDevice = useConnectedFamilyStore((s) => s.unlinkListenerDevice);

  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [why, setWhy] = useState<string[]>([]);
  const [moment, setMoment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmUnlink, setConfirmUnlink] = useState(false);

  const toggleWhy = (id: string) => setWhy((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const onAdd = async () => {
    if (!title.trim() || !artist.trim() || why.length === 0 || !moment) {
      setError('Add a title, artist, at least one reason, and when you’d play it.');
      return;
    }
    const result = await addChildCrateEntry(listenerChildId, { title, artist, why, moment });
    if (!result.ok) {
      setError('That song is already in your crate.');
      return;
    }
    setTitle('');
    setArtist('');
    setWhy([]);
    setMoment('');
    setError(null);
  };

  return (
    <Screen>
      <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>My Crate</Text>
      <RoadDivider />

      {sharedCollections.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <Text accessibilityRole="header" style={[type.h2, { color: colors.ink }]}>Shared with you</Text>
          {sharedCollections.map((collection) => (
            <Card key={collection.id}>
              <View style={{ gap: space.xs }}>
                <Text style={[type.body, { color: colors.ink, fontWeight: '700' }]}>{collection.name}</Text>
                {collection.items.map((item, index) => (
                  <Text key={`${collection.id}:${index}`} style={[type.small, { color: colors.muted }]}>
                    {item.title}{item.artist ? ` — ${item.artist}` : ''}
                  </Text>
                ))}
                {collection.items.length === 0 ? (
                  <Text style={[type.small, { color: colors.muted }]}>Nothing in this collection yet.</Text>
                ) : null}
              </View>
            </Card>
          ))}
          <RoadDivider />
        </View>
      ) : null}

      {crate.map((entry) => (
        <Card key={entry.id}>
          <Text style={[type.body, { color: colors.ink, fontWeight: '700' }]}>{entry.title}</Text>
          <Text style={[type.small, { color: colors.muted }]}>{entry.artist}</Text>
        </Card>
      ))}
      {crate.length === 0 ? <Body>Nothing in the crate yet.</Body> : null}

      <Card>
        <View style={{ gap: space.sm }}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Song title"
            accessibilityLabel="Song title"
            placeholderTextColor={colors.muted}
            style={{ minHeight: TOUCH, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: space.md, fontSize: 16, color: colors.ink, backgroundColor: colors.paper }}
          />
          <TextInput
            value={artist}
            onChangeText={setArtist}
            placeholder="Who made it"
            accessibilityLabel="Artist"
            placeholderTextColor={colors.muted}
            style={{ minHeight: TOUCH, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: space.md, fontSize: 16, color: colors.ink, backgroundColor: colors.paper }}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {crateActivity.whyOptions.map((o) => (
              <Chip key={o.id} label={o.label} selected={why.includes(o.id)} onPress={() => toggleWhy(o.id)} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {crateActivity.momentOptions.map((o) => (
              <Chip key={o.id} label={o.label} selected={moment === o.id} onPress={() => setMoment(o.id)} />
            ))}
          </View>
          {error ? (
            <Text accessibilityRole="alert" style={[type.small, { color: colors.danger, fontWeight: '700' }]}>{error}</Text>
          ) : null}
          <Button label="Add to my crate" onPress={() => void onAdd()} />
        </View>
      </Card>

      {isSupabaseConfigured ? (
        <Card>
          {!confirmUnlink ? (
            <Button label="Unlink this listener device" variant="danger" onPress={() => setConfirmUnlink(true)} />
          ) : (
            <View style={{ gap: space.sm }}>
              <Body>This removes this phone’s access. Your grown-up can pair it again later.</Body>
              <Button label="Unlink this device" variant="danger" onPress={() => void (async () => { await unlinkListenerDevice(); router.replace('/connect'); })()} />
              <Button label="Cancel" variant="ghost" onPress={() => setConfirmUnlink(false)} />
            </View>
          )}
        </Card>
      ) : null}
    </Screen>
  );
}
