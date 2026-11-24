import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useConnectedFamilyStore } from '../../stores/connected-family-store';
import { Body, Button, Card, Kicker, Screen } from '../../ui/primitives';
import { RoadDivider, SignPanel } from '../../ui/signage';
import { colors, space, TOUCH, type } from '../../ui/theme';

/**
 * Phase 6: multiple caregivers per family. Every caregiver has equal day-to-day power over every
 * child; only the owner can invite/remove a caregiver, transfer ownership, or delete the family
 * (docs/CONNECTED_FAMILIES_PLAN.md Phase 6). The server enforces this regardless of what this
 * screen shows or hides — the UI gating here is purely to avoid a confusing server error.
 */
export default function TeamScreen() {
  const mode = useConnectedFamilyStore((s) => s.mode);
  const myRole = useConnectedFamilyStore((s) => s.myRole);
  const caregivers = useConnectedFamilyStore((s) => s.caregivers);
  const familyInvitations = useConnectedFamilyStore((s) => s.familyInvitations);
  const refreshCaregivers = useConnectedFamilyStore((s) => s.refreshCaregivers);
  const loadFamilyInvitations = useConnectedFamilyStore((s) => s.loadFamilyInvitations);
  const inviteCaregiver = useConnectedFamilyStore((s) => s.inviteCaregiver);
  const revokeInvitation = useConnectedFamilyStore((s) => s.revokeInvitation);
  const removeCaregiver = useConnectedFamilyStore((s) => s.removeCaregiver);
  const transferFamilyOwnership = useConnectedFamilyStore((s) => s.transferFamilyOwnership);

  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmTransferTo, setConfirmTransferTo] = useState<string | null>(null);

  useEffect(() => {
    void refreshCaregivers();
    void loadFamilyInvitations();
  }, [refreshCaregivers, loadFamilyInvitations]);

  if (mode !== 'caregiver') return <Redirect href="/connect" />;

  const onInvite = async () => {
    setError(null);
    setMessage(null);
    try {
      await inviteCaregiver(email.trim());
      setMessage(`Invited ${email.trim()}. They can accept next time they sign in with that email.`);
      setEmail('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const onRevoke = async (invitationId: string) => {
    setError(null);
    try {
      await revokeInvitation(invitationId);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const onRemove = async (authUserId: string) => {
    setError(null);
    try {
      await removeCaregiver(authUserId);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const onTransfer = async (authUserId: string) => {
    setError(null);
    try {
      await transferFamilyOwnership(authUserId);
      setConfirmTransferTo(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Grown-up mode</Kicker>
        <Text accessibilityRole="header" style={[type.display, { color: colors.ink }]}>Caregivers</Text>
        <Body>Every caregiver has equal access to every child. Only the owner can invite, remove, or transfer ownership.</Body>
      </View>
      <RoadDivider />

      {caregivers.map((caregiver) => (
        <Card key={caregiver.authUserId}>
          <View style={{ gap: space.xs }}>
            <Text style={[type.body, { color: colors.ink, fontWeight: '700' }]}>
              {caregiver.email}{caregiver.role === 'owner' ? ' · Owner' : ''}
            </Text>
            {myRole === 'owner' && caregiver.role === 'caregiver' ? (
              confirmTransferTo === caregiver.authUserId ? (
                <View style={{ gap: space.xs }}>
                  <Body>Make {caregiver.email} the owner? You’ll become a regular caregiver.</Body>
                  <Button label="Yes, transfer ownership" variant="danger" onPress={() => void onTransfer(caregiver.authUserId)} />
                  <Button label="Cancel" variant="ghost" onPress={() => setConfirmTransferTo(null)} />
                </View>
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                  <Button label="Make owner" variant="secondary" onPress={() => setConfirmTransferTo(caregiver.authUserId)} />
                  <Button label="Remove" variant="danger" onPress={() => void onRemove(caregiver.authUserId)} />
                </View>
              )
            ) : null}
          </View>
        </Card>
      ))}

      {myRole === 'owner' ? (
        <SignPanel title="Invite a caregiver">
          <Body>They’ll sign in with this email using the usual one-time code, then see an option to accept.</Body>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="caregiver@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
            accessibilityLabel="Email address"
            placeholderTextColor={colors.muted}
            style={{ minHeight: TOUCH, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: space.md, fontSize: 16, color: colors.ink, backgroundColor: colors.paper }}
          />
          <Button label="Send invitation" onPress={() => void onInvite()} disabled={!email.trim()} />
        </SignPanel>
      ) : null}

      {myRole === 'owner' && familyInvitations.some((i) => i.status === 'pending') ? (
        <View style={{ gap: space.sm }}>
          <Kicker>Pending invitations</Kicker>
          {familyInvitations
            .filter((i) => i.status === 'pending')
            .map((invitation) => (
              <Card key={invitation.id}>
                <View style={{ gap: space.xs }}>
                  <Text style={[type.body, { color: colors.ink, fontWeight: '700' }]}>{invitation.invitedEmail}</Text>
                  <Text style={[type.small, { color: colors.muted }]}>
                    Expires {new Date(invitation.expiresAt).toLocaleDateString()}
                  </Text>
                  <Button label="Revoke" variant="danger" onPress={() => void onRevoke(invitation.id)} />
                </View>
              </Card>
            ))}
        </View>
      ) : null}

      {message ? <Body>{message}</Body> : null}
      {error ? (
        <Text accessibilityRole="alert" style={[type.small, { color: colors.danger, fontWeight: '700' }]}>{error}</Text>
      ) : null}
    </Screen>
  );
}
