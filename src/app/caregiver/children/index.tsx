import { useState } from 'react';
import { Share, Text, TextInput, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import type { Lane } from '../../../content/schemas';
import { AVATARS } from '../../../domain/crate';
import { PROVIDERS, PROVIDER_LABELS, type Provider } from '../../../lib/links';
import { useConnectedFamilyStore } from '../../../stores/connected-family-store';
import { isSupabaseConfigured } from '../../../services/supabase-client';
import { useFamilyStore } from '../../../stores/family-store';
import { Body, Button, Card, Chip, Kicker, Screen } from '../../../ui/primitives';
import { LANE_INFO } from '../../../ui/lanes';
import { RoadDivider } from '../../../ui/signage';
import { colors, space, TOUCH, type } from '../../../ui/theme';

export default function ChildrenScreen() {
  const mode = useConnectedFamilyStore((s) => s.mode);
  const myRole = useConnectedFamilyStore((s) => s.myRole);
  const children = useConnectedFamilyStore((s) => s.children);
  const createChild = useConnectedFamilyStore((s) => s.createChild);
  const exportConnectedFamily = useConnectedFamilyStore((s) => s.exportConnectedFamily);
  const deleteConnectedFamily = useConnectedFamilyStore((s) => s.deleteConnectedFamily);
  const importLocalFamily = useConnectedFamilyStore((s) => s.importLocalFamily);
  const leaveFamily = useConnectedFamilyStore((s) => s.leaveFamily);
  const localSettings = useFamilyStore((s) => s.settings);
  const localCrate = useFamilyStore((s) => s.crate);
  const localReflections = useFamilyStore((s) => s.reflections);
  const localExplored = useFamilyStore((s) => s.explored);
  const [adding, setAdding] = useState(children.length === 0);
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<string>(AVATARS[0]);
  const [lane, setLane] = useState<Lane>('guided');
  const [providers, setProviders] = useState<Provider[]>(['spotify']);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [importChildId, setImportChildId] = useState<string | null>(children[0]?.id ?? null);
  const [importMessage, setImportMessage] = useState<string | null>(null);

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
    setImportChildId((current) => current ?? child.id);
    setNickname('');
    setAdding(false);
    setError(null);
    router.push(`/caregiver/children/${child.id}`);
  };

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Grown-up mode</Kicker>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>Children</Text>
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
            {localSettings ? (
              <Button
                label="Use this device’s nickname, avatar, lane, and services"
                variant="ghost"
                onPress={() => {
                  setNickname(localSettings.nickname);
                  setAvatar(localSettings.avatar);
                  setLane(localSettings.lane);
                  setProviders(localSettings.providers);
                }}
              />
            ) : null}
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

      {isSupabaseConfigured ? (
        <Button label="Manage caregivers" variant="secondary" onPress={() => router.push('/caregiver/team')} />
      ) : null}

      {isSupabaseConfigured ? (
        <Card>
          <View style={{ gap: space.sm }}>
            <Kicker>Connected family data</Kicker>
            <Body>
              Import preview: {localExplored.length} explored lesson{localExplored.length === 1 ? '' : 's'}, {localCrate.length} crate entr{localCrate.length === 1 ? 'y' : 'ies'}, and {localReflections.length} reflection{localReflections.length === 1 ? '' : 's'} from this device.
              This local history represents one family, not a proven individual child. Choose which profile should receive it. Imported reflections become family-visible to the Listener and grown-up; they are no longer only on this device.
            </Body>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {children.map((child) => (
                <Chip key={child.id} label={`${child.avatar} ${child.nickname}`} selected={importChildId === child.id} onPress={() => setImportChildId(child.id)} />
              ))}
            </View>
            <Button
              label="Import this device’s family history"
              variant="secondary"
              disabled={!importChildId || (!localSettings && localCrate.length === 0 && localReflections.length === 0 && localExplored.length === 0)}
              onPress={() => void (async () => {
                if (!importChildId) return;
                try {
                  const result = await importLocalFamily(importChildId, { crate: localCrate, reflections: localReflections, explored: localExplored });
                  setImportMessage(result.replayed
                    ? 'This same import was already applied; nothing was duplicated.'
                    : `Imported ${result.completedLessons} completed lessons, ${result.crateEntries} crate entries, and ${result.reflections} reflections.`);
                } catch (cause) {
                  setError(cause instanceof Error ? cause.message : String(cause));
                }
              })()}
            />
            {importMessage ? <Body>{importMessage}</Body> : null}
            <Button
              label="Export connected family data"
              variant="secondary"
              onPress={() => void (async () => {
                try {
                  const data = await exportConnectedFamily();
                  await Share.share({ title: 'Listening Required connected family export', message: JSON.stringify(data, null, 2) });
                } catch (cause) {
                  setError(cause instanceof Error ? cause.message : String(cause));
                }
              })()}
            />
            {myRole === 'owner' ? (
              !confirmDelete ? (
                <Button label="Delete connected family" variant="danger" onPress={() => setConfirmDelete(true)} />
              ) : (
                <View style={{ gap: space.sm }}>
                  <Body>This permanently deletes the connected family, child profiles, assignments, crate entries, reflections, and device access from the server.</Body>
                  <Button label="Permanently delete connected family" variant="danger" onPress={() => void (async () => { await deleteConnectedFamily(); router.replace('/connect'); })()} />
                  <Button label="Cancel" variant="ghost" onPress={() => setConfirmDelete(false)} />
                </View>
              )
            ) : (
              <Button label="Leave this family" variant="danger" onPress={() => void (async () => { await leaveFamily(); router.replace('/connect'); })()} />
            )}
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}
