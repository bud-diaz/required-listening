import type {
  ChildProfile,
  DeviceMembership,
  DeviceMembershipStatus,
  Family,
  PairingChallengeStatus,
} from '../domain/connected-family';
import type { Lane } from '../content/schemas';
import type { Provider } from '../lib/links';
import { supabase } from './supabase-client';

/**
 * Real Supabase-backed operations for family/child/pairing/device-membership — the Phase 2 slice
 * of Connected Families (docs/CONNECTED_FAMILIES_PLAN.md). Assignments, crate, and reflections
 * stay on the Phase 1 in-memory `ConnectedFamilyRepository` until Phase 3 adds their sync.
 */

type FamilyRow = { id: string; created_by: string; created_at: string; deleted_at: string | null };
type ChildRow = {
  id: string;
  family_id: string;
  nickname: string;
  avatar: string;
  lane: Lane;
  providers: Provider[];
  auto_release_next: boolean;
  sync_revision: number;
  created_at: string;
};
type DeviceMembershipRow = {
  id: string;
  auth_user_id: string;
  family_id: string;
  child_id: string;
  device_label: string;
  status: DeviceMembershipStatus;
  last_seen_at: string | null;
  created_at: string;
  revoked_at: string | null;
};

function toFamily(row: FamilyRow): Family {
  return { id: row.id, createdBy: row.created_by, createdAt: row.created_at, deletedAt: row.deleted_at };
}

function toChild(row: ChildRow): ChildProfile {
  return {
    id: row.id,
    familyId: row.family_id,
    nickname: row.nickname,
    avatar: row.avatar,
    lane: row.lane,
    providers: row.providers,
    autoReleaseNext: row.auto_release_next,
    syncRevision: row.sync_revision,
    createdAt: row.created_at,
  };
}

function toDeviceMembership(row: DeviceMembershipRow): DeviceMembership {
  return {
    id: row.id,
    authUserId: row.auth_user_id,
    familyId: row.family_id,
    childId: row.child_id,
    deviceLabel: row.device_label,
    status: row.status,
    lastSeenAt: row.last_seen_at,
    createdAt: row.created_at,
    revokedAt: row.revoked_at,
  };
}

export async function createFamily(): Promise<Family> {
  const { data, error } = await supabase.rpc('create_family');
  if (error) throw error;
  return toFamily(data as FamilyRow);
}

export async function deleteFamily(): Promise<void> {
  const { error } = await supabase.rpc('delete_family');
  if (error) throw error;
}

export async function listChildren(familyId: string): Promise<ChildProfile[]> {
  const { data, error } = await supabase.from('children').select('*').eq('family_id', familyId);
  if (error) throw error;
  return (data as ChildRow[]).map(toChild);
}

export async function createChild(
  draft: Pick<ChildProfile, 'familyId' | 'nickname' | 'avatar' | 'lane' | 'providers'>
): Promise<ChildProfile> {
  const { data, error } = await supabase
    .from('children')
    .insert({
      family_id: draft.familyId,
      nickname: draft.nickname,
      avatar: draft.avatar,
      lane: draft.lane,
      providers: draft.providers,
    })
    .select()
    .single();
  if (error) throw error;
  return toChild(data as ChildRow);
}

export async function setChildAutoRelease(childId: string, autoReleaseNext: boolean): Promise<ChildProfile> {
  const { data, error } = await supabase
    .from('children')
    .update({ auto_release_next: autoReleaseNext })
    .eq('id', childId)
    .select()
    .single();
  if (error) throw error;
  return toChild(data as ChildRow);
}

export async function listDeviceMemberships(familyId: string): Promise<DeviceMembership[]> {
  const { data, error } = await supabase.from('device_memberships').select('*').eq('family_id', familyId);
  if (error) throw error;
  return (data as DeviceMembershipRow[]).map(toDeviceMembership);
}

export async function revokeDeviceMembership(membershipId: string): Promise<void> {
  const { error } = await supabase.rpc('revoke_device_membership', { p_membership_id: membershipId });
  if (error) throw error;
}

export type PairingChallenge = {
  id: string;
  code: string;
  confirmationPhrase: string;
  expiresAt: string;
};

export async function createPairingChallenge(childId: string): Promise<PairingChallenge> {
  const { data, error } = await supabase.rpc('create_pairing_challenge', { p_child_id: childId });
  if (error) throw error;
  const row = (data as { id: string; code: string; confirmation_phrase: string; expires_at: string }[])[0];
  return { id: row.id, code: row.code, confirmationPhrase: row.confirmation_phrase, expiresAt: row.expires_at };
}

export type PairingChallengeStatusRow = {
  id: string;
  status: PairingChallengeStatus;
  confirmationPhrase: string;
  expiresAt: string;
};

/** Caregiver polls this after showing the code/QR to learn when a device claims it. */
export async function getPairingChallengeStatus(challengeId: string): Promise<PairingChallengeStatusRow | null> {
  const { data, error } = await supabase
    .from('pairing_challenges')
    .select('id, status, confirmation_phrase, expires_at')
    .eq('id', challengeId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    status: data.status,
    confirmationPhrase: data.confirmation_phrase,
    expiresAt: data.expires_at,
  };
}

export type ClaimByCodeResult =
  | { ok: true; confirmationPhrase: string }
  | { ok: false; reason: 'wrong-code' | 'expired' | 'rate-limited' };

export async function claimPairingChallengeByCode(code: string): Promise<ClaimByCodeResult> {
  const { data, error } = await supabase.rpc('claim_pairing_challenge_by_code', { p_code: code });
  if (error) throw error;
  const row = (data as { ok: boolean; reason: string | null; confirmation_phrase: string | null }[])[0];
  return row.ok
    ? { ok: true, confirmationPhrase: row.confirmation_phrase! }
    : { ok: false, reason: row.reason as 'wrong-code' | 'expired' | 'rate-limited' };
}

export async function approvePairingChallenge(challengeId: string, deviceLabel: string): Promise<DeviceMembership> {
  const { data, error } = await supabase.rpc('approve_pairing_challenge', {
    p_challenge_id: challengeId,
    p_device_label: deviceLabel,
  });
  if (error) throw error;
  return toDeviceMembership(data as DeviceMembershipRow);
}

export async function rejectPairingChallenge(challengeId: string): Promise<void> {
  const { error } = await supabase.rpc('reject_pairing_challenge', { p_challenge_id: challengeId });
  if (error) throw error;
}

export async function cancelPairingChallenge(challengeId: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_pairing_challenge', { p_challenge_id: challengeId });
  if (error) throw error;
}

/** The listener device discovers its own child binding this way — never from the claim response. */
export async function getMyActiveDeviceMembership(): Promise<DeviceMembership | null> {
  const { data, error } = await supabase.rpc('my_active_device_membership');
  if (error) throw error;
  const row = data as DeviceMembershipRow | null;
  return row && row.id ? toDeviceMembership(row) : null;
}

export async function getChild(childId: string): Promise<ChildProfile | null> {
  const { data, error } = await supabase.from('children').select('*').eq('id', childId).maybeSingle();
  if (error) throw error;
  return data ? toChild(data as ChildRow) : null;
}
