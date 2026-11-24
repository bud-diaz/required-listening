import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import type { Lane } from '../../../content/schemas';
import { AVATARS } from '../../../domain/crate';
import { PROVIDERS, PROVIDER_LABELS, type Provider } from '../../../lib/links';
import { useConnectedFamilyStore } from '../../../stores/connected-family-store';
import { Body, Button, Card, Chip, Kicker, Screen } from '../../../ui/primitives';
import { LANE_INFO } from '../../../ui/lanes';
import { RoadDivider } from '../../../ui/signage';
import { colors, space, TOUCH, type } from '../../../ui/theme';

export default function ChildrenScreen() {
  const mode = useConnectedFamilyStore((s) => s.mode);
  const children = useConnectedFamilyStore((s) => s.children);
  const createChild = useConnectedFamilyStore((s) => s.createChild);
  const [adding, setAdding] = useState(children.length === 0);
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<string>(AVATARS[0]);
  const [lane, setLane] = useState<Lane>('guided');
  const [providers, setProviders] = useState<Provider[]>(['spotify']);
  const [error, setError] = useState<string | null>(null);

  if (mode !== 'caregiver') return <Redirect href="/connect" />;

  const toggleProvider = (p: Provider) =>
    setProviders((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  const onAdd = async () => {
    if (!nickname.trim()) {
      setError('Add a nickname.');
      return;
    }
    if (providers.length === 0) {
      setError('Turn on at least one music service.');
      return;
    }
    const child = await createChild({ nickname: nickname.trim(), avatar, lane, providers });
    setNickname('');
    setAdding(false);
    setError(null);
    router.push(`/caregiver/children/${child.id}`);
  };

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Grown-up mode</Kicker>
        <Text style={[type.display, { color: colors.ink }]}>Children</Text>
      </View>
      <RoadDivider />

      {children.map((child) => (
        <Card key={child.id}>
          <Button
            label={`${child.avatar}  ${child.nickname} — ${LANE_INFO[child.lane].label}`}
            variant="secondary"
            onPress={() => router.push(`/caregiver/children/${child.id}`)}
          />
        </Card>
      ))}

      {adding ? (
        <Card>
          <View style={{ gap: space.sm }}>
            <Kicker>Add a child</Kicker>
            <TextInput
              value={nickname}
              onChangeText={setNickname}
              placeholder="Nickname"
              accessibilityLabel="Nickname"
              placeholderTextColor={colors.muted}
              style={{ minHeight: TOUCH, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: space.md, fontSize: 16, color: colors.ink, backgroundColor: colors.paper }}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {AVATARS.map((a) => (
                <Chip key={a} label={a} selected={avatar === a} onPress={() => setAvatar(a)} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {(Object.keys(LANE_INFO) as Lane[]).map((l) => (
                <Chip key={l} label={LANE_INFO[l].label} selected={lane === l} onPress={() => setLane(l)} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {PROVIDERS.map((p) => (
                <Chip key={p} label={PROVIDER_LABELS[p]} selected={providers.includes(p)} onPress={() => toggleProvider(p)} />
              ))}
            </View>
            {error ? (
              <Text accessibilityRole="alert" style={[type.small, { color: colors.danger, fontWeight: '700' }]}>{error}</Text>
            ) : null}
            <Button label="Add child" onPress={() => void onAdd()} />
          </View>
        </Card>
      ) : (
        <Button label="Add another child" variant="secondary" onPress={() => setAdding(true)} />
      )}

      {children.length === 0 ? <Body>No child profiles yet. Add one above to get started.</Body> : null}
    </Screen>
  );
}
