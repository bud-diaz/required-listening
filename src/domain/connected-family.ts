import { z } from 'zod';
import { Lane } from '../content/schemas';
import { PROVIDERS } from '../lib/links';

/**
 * Connected Families domain types: roles, device mode, family/child membership, and pairing.
 * Use "caregiver"/"child" here and in storage; "Grown-up"/"Listener" are product-copy terms only
 * (see docs/CONNECTED_FAMILIES_PLAN.md).
 *
 * Phase 1 only: everything here is pure/local. No network, auth, or Supabase client may be
 * imported from this file — see docs/CONNECTED_FAMILIES_PLAN.md's "Local architecture" section.
 */

const id = () => z.string().min(1);

export const Role = z.enum(['caregiver', 'child']);
export type Role = z.infer<typeof Role>;

/** Mirrors the plan's "Routing" section. `pending-listener` is a paired-but-unapproved device. */
export const DEVICE_MODES = [
  'unconfigured',
  'local-family',
  'caregiver',
  'pending-listener',
  'listener',
  'revoked',
] as const;
export const DeviceMode = z.enum(DEVICE_MODES);
export type DeviceMode = z.infer<typeof DeviceMode>;

export const Family = z
  .object({
    id: id(),
    createdBy: id(),
    createdAt: z.string(),
    deletedAt: z.string().nullable(),
  })
  .strict();
export type Family = z.infer<typeof Family>;

/**
 * Phase 6: exactly one `owner` per family at all times (enforced server-side by a partial unique
 * index). Only the owner can invite/remove a caregiver, transfer ownership, or delete the family;
 * every caregiver has equal day-to-day power over every child (plan: "Define whether all
 * caregivers have equal queue/device/deletion power or introduce owner/caregiver distinctions").
 */
export const FamilyMemberRole = z.enum(['owner', 'caregiver']);
export type FamilyMemberRole = z.infer<typeof FamilyMemberRole>;

export const FamilyMember = z
  .object({
    familyId: id(),
    authUserId: id(),
    role: FamilyMemberRole,
  })
  .strict();
export type FamilyMember = z.infer<typeof FamilyMember>;

/** A row from `list_family_caregivers()` — visible only to a fellow caregiver on the same family. */
export const FamilyCaregiver = z
  .object({
    authUserId: id(),
    email: z.string().min(1),
    role: FamilyMemberRole,
    joinedAt: z.string(),
  })
  .strict();
export type FamilyCaregiver = z.infer<typeof FamilyCaregiver>;

export const FAMILY_INVITATION_STATUSES = ['pending', 'accepted', 'revoked', 'expired'] as const;
export const FamilyInvitationStatus = z.enum(FAMILY_INVITATION_STATUSES);
export type FamilyInvitationStatus = z.infer<typeof FamilyInvitationStatus>;

export const FamilyInvitation = z
  .object({
    id: id(),
    familyId: id(),
    invitedEmail: z.string().min(1),
    status: FamilyInvitationStatus,
    invitedBy: id(),
    createdAt: z.string(),
    expiresAt: z.string(),
    acceptedAt: z.string().nullable(),
    acceptedBy: z.string().nullable(),
  })
  .strict();
export type FamilyInvitation = z.infer<typeof FamilyInvitation>;

export const ChildProfile = z
  .object({
    id: id(),
    familyId: id(),
    nickname: z.string().trim().min(1).max(24),
    avatar: z.string().min(1),
    lane: Lane,
    providers: z.array(z.enum(PROVIDERS)).min(1),
    /** Default `false` per Phase 0: auto-release is opt-in per child. */
    autoReleaseNext: z.boolean(),
    /** Default `true` per Phase 9: a caregiver-shared music collection reaches this child unless turned off. */
    shareMusicLibrary: z.boolean(),
    syncRevision: z.number().int().min(0),
    createdAt: z.string(),
  })
  .strict();
export type ChildProfile = z.infer<typeof ChildProfile>;

export function createChildProfile(
  draft: Pick<ChildProfile, 'familyId' | 'nickname' | 'avatar' | 'lane' | 'providers'>,
  newChildId: string,
  now = new Date()
): ChildProfile {
  return ChildProfile.parse({
    ...draft,
    id: newChildId,
    autoReleaseNext: false,
    shareMusicLibrary: true,
    syncRevision: 0,
    createdAt: now.toISOString(),
  });
}

export const DEVICE_MEMBERSHIP_STATUSES = ['pending', 'active', 'revoked'] as const;
export const DeviceMembershipStatus = z.enum(DEVICE_MEMBERSHIP_STATUSES);
export type DeviceMembershipStatus = z.infer<typeof DeviceMembershipStatus>;

/** A single device's binding to one child. A caregiver device is not represented here. */
export const DeviceMembership = z
  .object({
    id: id(),
    authUserId: id(),
    familyId: id(),
    childId: id(),
    deviceLabel: z.string().trim().min(1).max(60),
    status: DeviceMembershipStatus,
    lastSeenAt: z.string().nullable(),
    createdAt: z.string(),
    revokedAt: z.string().nullable(),
  })
  .strict();
export type DeviceMembership = z.infer<typeof DeviceMembership>;

export function revokeDeviceMembership(
  memberships: readonly DeviceMembership[],
  membershipId: string,
  now = new Date()
): DeviceMembership[] {
  return memberships.map((m) =>
    m.id === membershipId && m.status !== 'revoked'
      ? { ...m, status: 'revoked', revokedAt: now.toISOString() }
      : m
  );
}

export const PAIRING_CHALLENGE_TTL_MS = 10 * 60 * 1000;
export const PAIRING_MAX_ATTEMPTS = 5;

export const PAIRING_CHALLENGE_STATUSES = ['pending', 'claimed', 'approved', 'rejected', 'cancelled', 'expired'] as const;
export const PairingChallengeStatus = z.enum(PAIRING_CHALLENGE_STATUSES);
export type PairingChallengeStatus = z.infer<typeof PairingChallengeStatus>;

/**
 * A single-use device-pairing challenge. In Phase 1 this models the shape and lifecycle only; the
 * server (Phase 2) stores a hash of `code`, never the raw value, and enforces the rate limit this
 * file only simulates locally.
 */
export const PairingChallenge = z
  .object({
    id: id(),
    childId: id(),
    code: z.string().min(1),
    confirmationPhrase: z.string().min(1),
    status: PairingChallengeStatus,
    createdAt: z.string(),
    expiresAt: z.string(),
    claimedByDeviceId: z.string().nullable(),
    claimedAt: z.string().nullable(),
    approvedAt: z.string().nullable(),
    attempts: z.number().int().min(0),
  })
  .strict();
export type PairingChallenge = z.infer<typeof PairingChallenge>;

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CONFIRMATION_WORDS = [
  'harbor', 'maple', 'cedar', 'violet', 'ember', 'quartz', 'willow', 'ridge',
  'coral', 'summit', 'brook', 'linen', 'orchid', 'granite', 'meadow', 'canyon',
];

function randomFrom<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length) % items.length];
}

function generateCode(random: () => number, length = 6): string {
  return Array.from({ length }, () => randomFrom(CODE_ALPHABET.split(''), random)).join('');
}

function generateConfirmationPhrase(random: () => number): string {
  return `${randomFrom(CONFIRMATION_WORDS, random)}-${randomFrom(CONFIRMATION_WORDS, random)}`;
}

export function createPairingChallenge(
  childId: string,
  newChallengeId: string,
  now = new Date(),
  random: () => number = Math.random
): PairingChallenge {
  return PairingChallenge.parse({
    id: newChallengeId,
    childId,
    code: generateCode(random),
    confirmationPhrase: generateConfirmationPhrase(random),
    status: 'pending',
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + PAIRING_CHALLENGE_TTL_MS).toISOString(),
    claimedByDeviceId: null,
    claimedAt: null,
    approvedAt: null,
    attempts: 0,
  });
}

export function isPairingChallengeExpired(challenge: PairingChallenge, now = Date.now()): boolean {
  return Date.parse(challenge.expiresAt) <= now;
}

/** True only while a code can still be entered: pending, unexpired, and under the attempt cap. */
export function isPairingChallengeClaimable(challenge: PairingChallenge, now = Date.now()): boolean {
  return (
    challenge.status === 'pending' &&
    !isPairingChallengeExpired(challenge, now) &&
    challenge.attempts < PAIRING_MAX_ATTEMPTS
  );
}

export type ClaimPairingChallengeResult =
  | { ok: true; challenge: PairingChallenge }
  | { ok: false; challenge: PairingChallenge; reason: 'expired' | 'wrong-code' | 'rate-limited' | 'already-claimed' };

/** Second-installation entry of a manually-typed or scanned code. Records every attempt. */
export function claimPairingChallenge(
  challenge: PairingChallenge,
  enteredCode: string,
  claimedByDeviceId: string,
  now = new Date()
): ClaimPairingChallengeResult {
  if (isPairingChallengeExpired(challenge, now.getTime())) {
    return { ok: false, challenge: { ...challenge, status: 'expired' }, reason: 'expired' };
  }
  if (challenge.status !== 'pending') {
    return { ok: false, challenge, reason: 'already-claimed' };
  }
  if (challenge.attempts >= PAIRING_MAX_ATTEMPTS) {
    return { ok: false, challenge, reason: 'rate-limited' };
  }
  const attempted = { ...challenge, attempts: challenge.attempts + 1 };
  if (enteredCode.trim().toUpperCase() !== challenge.code) {
    return { ok: false, challenge: attempted, reason: 'wrong-code' };
  }
  return {
    ok: true,
    challenge: {
      ...attempted,
      status: 'claimed',
      claimedByDeviceId,
      claimedAt: now.toISOString(),
    },
  };
}

/** Caregiver explicitly approves a claimed challenge. The pairing secret alone never grants access. */
export function approvePairingChallenge(
  challenge: PairingChallenge,
  now = new Date()
): PairingChallenge | null {
  if (challenge.status !== 'claimed' || !challenge.claimedByDeviceId) return null;
  return { ...challenge, status: 'approved', approvedAt: now.toISOString() };
}

export function rejectPairingChallenge(challenge: PairingChallenge): PairingChallenge {
  return { ...challenge, status: 'rejected' };
}

export function cancelPairingChallenge(challenge: PairingChallenge): PairingChallenge {
  return challenge.status === 'pending' ? { ...challenge, status: 'cancelled' } : challenge;
}

/**
 * Server-read kill switch (docs/CONNECTED_FAMILIES_PHASE0.md). Local family mode never reads this;
 * Phase 1's fixture repository stubs it as always-on so dependent logic/UI is exercised by tests.
 */
export const FeatureFlags = z
  .object({
    pairingEnabled: z.boolean(),
    autoReleaseEnabled: z.boolean(),
  })
  .strict();
export type FeatureFlags = z.infer<typeof FeatureFlags>;

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  pairingEnabled: true,
  autoReleaseEnabled: true,
};
