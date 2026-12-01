import { describe, expect, it } from 'vitest';
import {
  approvePairingChallenge,
  cancelPairingChallenge,
  claimPairingChallenge,
  createChildProfile,
  createPairingChallenge,
  isPairingChallengeClaimable,
  isPairingChallengeExpired,
  PAIRING_MAX_ATTEMPTS,
  rejectPairingChallenge,
  revokeDeviceMembership,
  type DeviceMembership,
} from '../src/domain/connected-family';

const FAMILY = 'family_1';
const CHILD = 'child_1';
const fixedRandom = () => 0.5;

describe('createChildProfile', () => {
  it('defaults autoReleaseNext to false and syncRevision to 0', () => {
    const child = createChildProfile(
      { familyId: FAMILY, nickname: 'Jam', avatar: '🎧', lane: 'guided', providers: ['spotify'] },
      CHILD
    );
    expect(child.autoReleaseNext).toBe(false);
    expect(child.shareMusicLibrary).toBe(true);
    expect(child.syncRevision).toBe(0);
    expect(child.id).toBe(CHILD);
  });
});

describe('pairing challenge lifecycle', () => {
  it('creates a claimable challenge that expires after its TTL', () => {
    const now = new Date('2026-11-24T00:00:00.000Z');
    const challenge = createPairingChallenge(CHILD, 'pair_1', now, fixedRandom);
    expect(isPairingChallengeClaimable(challenge, now.getTime())).toBe(true);
    expect(isPairingChallengeExpired(challenge, now.getTime())).toBe(false);
    const afterExpiry = now.getTime() + 11 * 60 * 1000;
    expect(isPairingChallengeExpired(challenge, afterExpiry)).toBe(true);
    expect(isPairingChallengeClaimable(challenge, afterExpiry)).toBe(false);
  });

  it('rejects a claim attempt after expiry', () => {
    const now = new Date('2026-11-24T00:00:00.000Z');
    const challenge = createPairingChallenge(CHILD, 'pair_1', now, fixedRandom);
    const later = new Date(now.getTime() + 11 * 60 * 1000);
    const result = claimPairingChallenge(challenge, challenge.code, 'device_1', later);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('expired');
  });

  it('rejects the wrong code and records the attempt', () => {
    const challenge = createPairingChallenge(CHILD, 'pair_1', new Date(), fixedRandom);
    const result = claimPairingChallenge(challenge, 'WRONGCODE', 'device_1');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('wrong-code');
      expect(result.challenge.attempts).toBe(1);
    }
  });

  it('rate-limits after the maximum number of wrong attempts', () => {
    let challenge = createPairingChallenge(CHILD, 'pair_1', new Date(), fixedRandom);
    for (let i = 0; i < PAIRING_MAX_ATTEMPTS; i++) {
      const result = claimPairingChallenge(challenge, 'WRONGCODE', 'device_1');
      expect(result.ok).toBe(false);
      challenge = result.challenge;
    }
    const final = claimPairingChallenge(challenge, challenge.code, 'device_1');
    expect(final.ok).toBe(false);
    if (!final.ok) expect(final.reason).toBe('rate-limited');
  });

  it('accepts the correct code once, and a second claim on the same challenge fails', () => {
    const challenge = createPairingChallenge(CHILD, 'pair_1', new Date(), fixedRandom);
    const claimed = claimPairingChallenge(challenge, challenge.code, 'device_1');
    expect(claimed.ok).toBe(true);
    if (!claimed.ok) return;
    expect(claimed.challenge.claimedByDeviceId).toBe('device_1');

    const approved = approvePairingChallenge(claimed.challenge);
    expect(approved?.status).toBe('approved');

    const reclaim = claimPairingChallenge(claimed.challenge, challenge.code, 'device_2');
    expect(reclaim.ok).toBe(false);
    if (!reclaim.ok) expect(reclaim.reason).toBe('already-claimed');
  });

  it('cannot be approved before it is claimed', () => {
    const challenge = createPairingChallenge(CHILD, 'pair_1', new Date(), fixedRandom);
    expect(approvePairingChallenge(challenge)).toBeNull();
  });

  it('caregiver rejection leaves the challenge unusable', () => {
    const challenge = createPairingChallenge(CHILD, 'pair_1', new Date(), fixedRandom);
    const claimed = claimPairingChallenge(challenge, challenge.code, 'device_1');
    if (!claimed.ok) throw new Error('expected claim to succeed');
    const rejected = rejectPairingChallenge(claimed.challenge);
    expect(rejected.status).toBe('rejected');
    expect(approvePairingChallenge(rejected)).toBeNull();
  });

  it('caregiver cancellation before any claim leaves the challenge unusable', () => {
    const challenge = createPairingChallenge(CHILD, 'pair_1', new Date(), fixedRandom);
    const cancelled = cancelPairingChallenge(challenge);
    expect(cancelled.status).toBe('cancelled');
    const claimAfterCancel = claimPairingChallenge(cancelled, cancelled.code, 'device_1');
    expect(claimAfterCancel.ok).toBe(false);
  });

  it('simulates a claim race: only the device that claims first can be approved', () => {
    const challenge = createPairingChallenge(CHILD, 'pair_1', new Date(), fixedRandom);
    const deviceA = claimPairingChallenge(challenge, challenge.code, 'device_a');
    if (!deviceA.ok) throw new Error('expected first claim to succeed');
    const deviceB = claimPairingChallenge(deviceA.challenge, challenge.code, 'device_b');
    expect(deviceB.ok).toBe(false);
    if (!deviceB.ok) expect(deviceB.reason).toBe('already-claimed');
  });
});

describe('revokeDeviceMembership', () => {
  const membership: DeviceMembership = {
    id: 'device_1',
    authUserId: 'auth_1',
    familyId: FAMILY,
    childId: CHILD,
    deviceLabel: "Kid's iPad",
    status: 'active',
    lastSeenAt: null,
    createdAt: '2026-11-24T00:00:00.000Z',
    revokedAt: null,
  };

  it('revokes an active membership', () => {
    const [revoked] = revokeDeviceMembership([membership], 'device_1');
    expect(revoked.status).toBe('revoked');
    expect(revoked.revokedAt).not.toBeNull();
  });

  it('does not re-revoke an already-revoked membership', () => {
    const [revoked] = revokeDeviceMembership([membership], 'device_1');
    const [revokedAgain] = revokeDeviceMembership([revoked], 'device_1');
    expect(revokedAgain.revokedAt).toBe(revoked.revokedAt);
  });
});
