import {
  FeatureFlags,
  type ChildProfile,
  type DeviceMembership,
  type DeviceMembershipStatus,
  type Family,
  type FamilyCaregiver,
  type FamilyInvitation,
  type FamilyInvitationStatus,
  type FamilyMemberRole,
  type PairingChallengeStatus,
} from '../domain/connected-family';
import type { Lane } from '../content/schemas';
import type { Provider } from '../lib/links';
import {
  LessonAssignment,
  type CompleteAssignmentResult,
  type DestinationPolicy,
  type EligibilityContext,
  type LessonAssignment as LessonAssignmentType,
  type ReconcileResult,
} from '../domain/assignments';
import { CrateEntry, Reflection, type CrateEntryDraft } from '../domain/crate';
import { SharedMusicCollection, type SharedMusicItemSnapshot } from '../music/collections';
import type {
  OperationalEventType,
  OperationalOutcome,
  OperationalReasonCode,
} from '../domain/operational-monitoring';
import { supabase } from './supabase-client';

/**
 * Real Supabase-backed Connected Families operations. Postgres RPCs own every assignment state
 * transition; direct table reads are only authoritative snapshots for rendering and caching.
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
  share_music_library: boolean;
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
type AssignmentRow = {
  id: string;
  child_id: string;
  collection_id: string;
  lesson_id: string;
  content_version: string;
  queue_position: number;
  state: LessonAssignmentType['state'];
  destination_policy: DestinationPolicy;
  content_note_acknowledged_at: string | null;
  approved_at: string | null;
  approved_by: string | null;
  released_at: string | null;
  release_reason: LessonAssignmentType['releaseReason'];
  completed_at: string | null;
  block_reason: string | null;
  revision: number;
};
type CrateRow = {
  id: string; title: string; artist: string; track_id: string | null; unit_id: string | null;
  collection_id: string | null; why: string[]; moment: string; note: string | null; created_at: string;
};
type ReflectionRow = {
  id: string; collection_id: string | null; lesson_id: string | null; feelings: string[];
  body: string | null; created_at: string;
};
type SharedMusicCollectionRow = {
  id: string; child_id: string; name: string; artwork_key: SharedMusicCollection['artworkKey'];
  items: SharedMusicItemSnapshot[]; revision: number; updated_at: string; created_at: string;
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
    shareMusicLibrary: row.share_music_library,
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

function toAssignment(row: AssignmentRow): LessonAssignmentType {
  return LessonAssignment.parse({
    id: row.id,
    childId: row.child_id,
    collectionId: row.collection_id,
    lessonId: row.lesson_id,
    contentVersion: row.content_version,
    queuePosition: row.queue_position,
    state: row.state,
    destinationPolicy: row.destination_policy,
    contentNoteAcknowledgedAt: row.content_note_acknowledged_at,
    approvedAt: row.approved_at,
    approvedBy: row.approved_by,
    releasedAt: row.released_at,
    releaseReason: row.release_reason,
    completedAt: row.completed_at,
    blockReason: row.block_reason,
    revision: row.revision,
  });
}

function toCrateEntry(row: CrateRow): CrateEntry {
  return CrateEntry.parse({
    id: row.id,
    title: row.title,
    artist: row.artist,
    trackId: row.track_id ?? undefined,
    unitId: row.unit_id ?? undefined,
    collectionId: row.collection_id ?? undefined,
    why: row.why,
    moment: row.moment,
    note: row.note ?? undefined,
    addedAt: row.created_at,
  });
}

function toReflection(row: ReflectionRow): Reflection {
  return Reflection.parse({
    id: row.id,
    unitId: row.collection_id ?? 'connected',
    lessonId: row.lesson_id ?? 'unknown',
    collectionId: row.collection_id ?? undefined,
    feelings: row.feelings,
    text: row.body ?? undefined,
    createdAt: row.created_at,
  });
}

function toSharedMusicCollection(row: SharedMusicCollectionRow): SharedMusicCollection {
  return SharedMusicCollection.parse({
    id: row.id,
    childId: row.child_id,
    name: row.name,
    artworkKey: row.artwork_key,
    items: row.items,
    revision: row.revision,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  });
}

function parseReconcile(data: unknown): ReconcileResult {
  const value = data as { activated?: AssignmentRow | null; blockReason?: string | null };
  const activated = value?.activated ? toAssignment(value.activated) : null;
  return { assignments: [], activated, blockReason: value?.blockReason ?? null };
}

/**
 * The store needs this to figure out "which row in `listFamilyCaregivers()` is me," without
 * statically importing `auth-session.ts` (which — like this file — transitively pulls in
 * react-native, so it must only ever be reached through the store's dynamic `getBackend()` call).
 */
export async function getCurrentAuthUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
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

type FamilyInvitationRow = {
  id: string;
  family_id: string;
  invited_email: string;
  status: FamilyInvitationStatus;
  invited_by: string;
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
  accepted_by: string | null;
};

function toInvitation(row: FamilyInvitationRow): FamilyInvitation {
  return {
    id: row.id,
    familyId: row.family_id,
    invitedEmail: row.invited_email,
    status: row.status,
    invitedBy: row.invited_by,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    acceptedAt: row.accepted_at,
    acceptedBy: row.accepted_by,
  };
}

/** Owner only. Replaces any still-pending invitation already sent to the same email. */
export async function inviteCaregiver(email: string): Promise<FamilyInvitation> {
  const { data, error } = await supabase.rpc('create_family_invitation', { p_email: email });
  if (error) throw error;
  return toInvitation(data as FamilyInvitationRow);
}

export async function revokeInvitation(invitationId: string): Promise<void> {
  const { error } = await supabase.rpc('revoke_family_invitation', { p_invitation_id: invitationId });
  if (error) throw error;
}

/** What a newly-signed-in caregiver sees before deciding whether to create their own family. */
export async function myPendingInvitations(): Promise<FamilyInvitation[]> {
  const { data, error } = await supabase.rpc('my_pending_invitations');
  if (error) throw error;
  return (data as FamilyInvitationRow[]).map(toInvitation);
}

/** Every invitation (any status) ever sent for the caller's own family — any caregiver may see these. */
export async function listFamilyInvitations(familyId: string): Promise<FamilyInvitation[]> {
  const { data, error } = await supabase
    .from('family_invitations')
    .select('*')
    .eq('family_id', familyId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data as FamilyInvitationRow[]).map(toInvitation);
}

/** Joins the inviting family as a 'caregiver'. Fails if this identity already belongs to one. */
export async function acceptInvitation(invitationId: string): Promise<Family> {
  const { data, error } = await supabase.rpc('accept_family_invitation', { p_invitation_id: invitationId });
  if (error) throw error;
  return toFamily(data as FamilyRow);
}

type FamilyCaregiverRow = { auth_user_id: string; email: string; role: FamilyMemberRole; joined_at: string };

/** Every caregiver on the caller's own family, including fellow caregivers' emails. */
export async function listFamilyCaregivers(): Promise<FamilyCaregiver[]> {
  const { data, error } = await supabase.rpc('list_family_caregivers');
  if (error) throw error;
  return (data as FamilyCaregiverRow[]).map((row) => ({
    authUserId: row.auth_user_id,
    email: row.email,
    role: row.role,
    joinedAt: row.joined_at,
  }));
}

/** Owner only; cannot remove themselves (transfer ownership first). */
export async function removeCaregiver(authUserId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_caregiver', { p_auth_user_id: authUserId });
  if (error) throw error;
}

/** Owner only. The target must already be an accepted caregiver on the same family. */
export async function transferFamilyOwnership(newOwnerAuthUserId: string): Promise<void> {
  const { error } = await supabase.rpc('transfer_family_ownership', { p_new_owner_auth_user_id: newOwnerAuthUserId });
  if (error) throw error;
}

/** Non-owner only — the owner must transfer ownership before they can leave. */
export async function leaveFamily(): Promise<void> {
  const { error } = await supabase.rpc('leave_family');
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

export async function getFeatureFlags(): Promise<FeatureFlags> {
  const { data, error } = await supabase
    .from('feature_flags')
    .select('pairing_enabled, auto_release_enabled')
    .eq('id', true)
    .single();
  if (error) throw error;
  return FeatureFlags.parse({ pairingEnabled: data.pairing_enabled, autoReleaseEnabled: data.auto_release_enabled });
}

export async function listAssignments(childId: string): Promise<LessonAssignmentType[]> {
  const { data, error } = await supabase
    .from('lesson_assignments')
    .select('*')
    .eq('child_id', childId)
    .order('queue_position');
  if (error) throw error;
  return (data as AssignmentRow[]).map(toAssignment);
}

export async function approveAssignment(input: {
  childId: string;
  collectionId: string;
  lessonId: string;
  contentVersion: string;
  destinationPolicy: DestinationPolicy;
  eligibility: EligibilityContext;
}): Promise<LessonAssignmentType> {
  const { data, error } = await supabase.rpc('approve_assignment', {
    p_child_id: input.childId,
    p_collection_id: input.collectionId,
    p_lesson_id: input.lessonId,
    p_content_version: input.contentVersion,
    p_destination_policy: input.destinationPolicy,
    p_eligibility_snapshot: input.eligibility,
  });
  if (error) throw error;
  return toAssignment(data as AssignmentRow);
}

export async function reconcileActiveAssignment(
  childId: string,
  explicitReleaseNow = false
): Promise<ReconcileResult> {
  const { data, error } = await supabase.rpc('reconcile_active_assignment', {
    p_child_id: childId,
    p_explicit_release_now: explicitReleaseNow,
  });
  if (error) throw error;
  return parseReconcile(data);
}

export async function setAutoReleaseAndReconcile(childId: string, enabled: boolean): Promise<ReconcileResult> {
  const { data, error } = await supabase.rpc('set_auto_release_and_reconcile', {
    p_child_id: childId,
    p_enabled: enabled,
  });
  if (error) throw error;
  return parseReconcile(data);
}

export async function reorderAssignment(assignmentId: string, direction: -1 | 1): Promise<void> {
  const { error } = await supabase.rpc('reorder_assignment', {
    p_assignment_id: assignmentId,
    p_direction: direction,
  });
  if (error) throw error;
}

export async function transitionAssignment(
  assignmentId: string,
  action: 'skip' | 'withdraw' | 'reopen',
  options: { continue?: boolean; replaceActive?: boolean } = {}
): Promise<ReconcileResult> {
  const { data, error } = await supabase.rpc('transition_assignment', {
    p_assignment_id: assignmentId,
    p_action: action,
    p_continue: options.continue ?? false,
    p_replace_active: options.replaceActive ?? false,
  });
  if (error) throw error;
  return parseReconcile(data);
}

export async function completeConnectedAssignment(
  assignmentId: string,
  clientMutationId: string
): Promise<CompleteAssignmentResult> {
  const { data, error } = await supabase.rpc('complete_assignment', {
    p_assignment_id: assignmentId,
    p_client_mutation_id: clientMutationId,
  });
  if (error) throw error;
  const value = data as { completed?: AssignmentRow | null };
  const completed = value.completed ? toAssignment(value.completed) : null;
  return { assignments: [], completed };
}

export async function listChildCrate(childId: string): Promise<CrateEntry[]> {
  const { data, error } = await supabase
    .from('crate_entries').select('*').eq('child_id', childId).is('deleted_at', null).order('created_at');
  if (error) throw error;
  return (data as CrateRow[]).map(toCrateEntry);
}

export async function saveChildCrateEntry(clientMutationId: string, draft: CrateEntryDraft): Promise<CrateEntry> {
  const { data, error } = await supabase.rpc('save_crate_entry', {
    p_client_mutation_id: clientMutationId,
    p_payload: draft,
  });
  if (error) throw error;
  return toCrateEntry(data as CrateRow);
}

export async function listChildReflections(childId: string): Promise<Reflection[]> {
  const { data, error } = await supabase
    .from('reflections').select('*').eq('child_id', childId).eq('visibility', 'family').is('deleted_at', null).order('created_at');
  if (error) throw error;
  return (data as ReflectionRow[]).map(toReflection);
}

export async function saveChildReflection(
  clientMutationId: string,
  input: Omit<Reflection, 'id' | 'createdAt'> & { assignmentId?: string }
): Promise<Reflection> {
  const { data, error } = await supabase.rpc('save_family_reflection', {
    p_client_mutation_id: clientMutationId,
    p_payload: input,
  });
  if (error) throw error;
  return toReflection(data as ReflectionRow);
}

export async function listSharedMusicCollections(childId: string): Promise<SharedMusicCollection[]> {
  const { data, error } = await supabase
    .from('shared_music_collections').select('*').eq('child_id', childId).is('deleted_at', null).order('created_at');
  if (error) throw error;
  return (data as SharedMusicCollectionRow[]).map(toSharedMusicCollection);
}

export async function saveSharedMusicCollection(input: {
  childId: string;
  collectionId: string;
  name: string;
  artworkKey: SharedMusicCollection['artworkKey'];
  items: SharedMusicItemSnapshot[];
  expectedRevision?: number | null;
}): Promise<SharedMusicCollection> {
  const { data, error } = await supabase.rpc('save_shared_music_collection', {
    p_child_id: input.childId,
    p_collection_id: input.collectionId,
    p_name: input.name,
    p_artwork_key: input.artworkKey,
    p_items: input.items,
    p_expected_revision: input.expectedRevision ?? null,
  });
  if (error) throw error;
  return toSharedMusicCollection(data as SharedMusicCollectionRow);
}

export async function unshareMusicCollection(
  childId: string,
  collectionId: string,
  expectedRevision: number,
): Promise<void> {
  const { error } = await supabase.rpc('unshare_music_collection', {
    p_child_id: childId,
    p_collection_id: collectionId,
    p_expected_revision: expectedRevision,
  });
  if (error) throw error;
}

export async function setChildMusicLibrarySharing(childId: string, enabled: boolean): Promise<ChildProfile> {
  const { data, error } = await supabase.rpc('set_child_music_library_sharing', {
    p_child_id: childId,
    p_enabled: enabled,
  });
  if (error) throw error;
  return toChild(data as ChildRow);
}

export async function recordAssignmentProgress(
  assignmentId: string,
  stage: 'briefing' | 'listen' | 'notice' | 'talk' | 'crate',
  clientMutationId: string
): Promise<void> {
  const { error } = await supabase.rpc('record_assignment_progress', {
    p_assignment_id: assignmentId,
    p_stage: stage,
    p_client_mutation_id: clientMutationId,
  });
  if (error) throw error;
}

export async function touchDeviceMembership(platform: string, appVersion: string): Promise<DeviceMembership | null> {
  const { data, error } = await supabase.rpc('touch_device_membership', {
    p_platform: platform,
    p_app_version: appVersion,
  });
  if (error) throw error;
  return data ? toDeviceMembership(data as DeviceMembershipRow) : null;
}

export async function unlinkThisDevice(): Promise<void> {
  const { error } = await supabase.rpc('unlink_this_device');
  if (error) throw error;
}

export async function exportConnectedFamily(): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.rpc('export_connected_family');
  if (error) throw error;
  return data as Record<string, unknown>;
}

export type LocalFamilyImportPayload = {
  crate: CrateEntry[];
  reflections: Reflection[];
  explored: string[];
};

export async function importLocalFamily(
  childId: string,
  idempotencyKey: string,
  payload: LocalFamilyImportPayload
): Promise<{ crateEntries: number; reflections: number; completedLessons: number; replayed: boolean }> {
  const { data, error } = await supabase.rpc('import_local_family', {
    p_child_id: childId,
    p_idempotency_key: idempotencyKey,
    p_payload: payload,
  });
  if (error) throw error;
  const result = data as { crateEntries: number; reflections: number; completedLessons: number; replayed: boolean };
  return result;
}

export async function recordOperationalEvent(input: {
  eventType: OperationalEventType;
  outcome: OperationalOutcome;
  reasonCode?: OperationalReasonCode;
  platform: string;
  appVersion: string;
}): Promise<void> {
  const { error } = await supabase.rpc('record_operational_event', {
    p_event_type: input.eventType,
    p_outcome: input.outcome,
    p_reason_code: input.reasonCode ?? 'none',
    p_platform: input.platform,
    p_app_version: input.appVersion,
  });
  if (error) throw error;
}
