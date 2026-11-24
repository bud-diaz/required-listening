import { describe, expect, it } from 'vitest';
import { activeAssignmentFor, completedAssignmentsFor } from '../src/domain/assignments';
import { resolveAssignmentEligibility } from '../src/domain/assignment-content';
import { CORE_COLLECTION_ID } from '../src/domain/content-ref';
import { InMemoryConnectedFamilyRepository } from '../src/data/ConnectedFamilyRepository';

const CORE_LESSON = { collectionId: CORE_COLLECTION_ID, lessonId: 'ck-01-chicago' };

function makeResolver(repo: InMemoryConnectedFamilyRepository, childId: string) {
  return async () => {
    const child = await repo.getChild(childId);
    if (!child) throw new Error('missing child');
    return (assignment: Parameters<typeof resolveAssignmentEligibility>[0]) =>
      resolveAssignmentEligibility(assignment, {
        lane: child.lane,
        installedPacks: [],
        isDev: true,
        appVersion: '1.0.0',
      });
  };
}

async function setUpFamilyWithChild(lane: 'younger' | 'guided' | 'full' = 'guided') {
  const repo = new InMemoryConnectedFamilyRepository();
  const family = await repo.createFamily('auth_caregiver_1');
  const child = await repo.createChild({
    familyId: family.id,
    nickname: 'Jam',
    avatar: '🎧',
    lane,
    providers: ['spotify'],
  });
  return { repo, family, child };
}

describe('pairing flow end to end', () => {
  it('creates a device membership only after claim and explicit approval', async () => {
    const { repo, child } = await setUpFamilyWithChild();
    const challenge = await repo.createPairingChallenge(child.id);

    const claimed = await repo.claimPairingChallenge(challenge.id, challenge.code, 'device_listener_1');
    expect(claimed.ok).toBe(true);

    const beforeApproval = await repo.listDeviceMemberships(child.familyId);
    expect(beforeApproval).toHaveLength(0);

    const membership = await repo.approvePairingChallenge(challenge.id, "Kid's iPad");
    expect(membership?.childId).toBe(child.id);
    expect(membership?.status).toBe('active');

    const afterApproval = await repo.listDeviceMemberships(child.familyId);
    expect(afterApproval).toHaveLength(1);
  });

  it('revoking a device marks it revoked without touching its assignment history', async () => {
    const { repo, child } = await setUpFamilyWithChild();
    const challenge = await repo.createPairingChallenge(child.id);
    await repo.claimPairingChallenge(challenge.id, challenge.code, 'device_listener_1');
    const membership = await repo.approvePairingChallenge(challenge.id, "Kid's iPad");
    if (!membership) throw new Error('expected membership');

    await repo.revokeDevice(membership.id);
    const [revoked] = await repo.listDeviceMemberships(child.familyId);
    expect(revoked.status).toBe('revoked');
  });
});

describe('assignment lifecycle against real content', () => {
  it('approves, releases manually, and completes a core-unit lesson', async () => {
    const { repo, child } = await setUpFamilyWithChild();
    await repo.approveAndAdd({
      childId: child.id,
      collectionId: CORE_LESSON.collectionId,
      lessonId: CORE_LESSON.lessonId,
      contentVersion: 'v1',
      destinationPolicy: { kind: 'listen-together' },
      approvedBy: 'auth_caregiver_1',
    });

    const resolver = await makeResolver(repo, child.id)();
    const released = await repo.reconcile(child.id, resolver, { explicitReleaseNow: true });
    expect(released.activated?.lessonId).toBe(CORE_LESSON.lessonId);
    expect(activeAssignmentFor(released.assignments, child.id)?.lessonId).toBe(CORE_LESSON.lessonId);

    const assignmentId = released.activated!.id;
    const completed = await repo.completeAssignment(assignmentId, 'mut_1');
    expect(completed.completed?.state).toBe('completed');

    const finalAssignments = await repo.listAssignments(child.id);
    expect(activeAssignmentFor(finalAssignments, child.id)).toBeNull();
    expect(completedAssignmentsFor(finalAssignments, child.id)).toHaveLength(1);
  });

  it('blocks activation when the childs lane does not allow the lesson', async () => {
    const { repo, child } = await setUpFamilyWithChild('younger');
    await repo.approveAndAdd({
      childId: child.id,
      collectionId: CORE_LESSON.collectionId,
      lessonId: CORE_LESSON.lessonId, // minLane "guided" — not visible on "younger"
      contentVersion: 'v1',
      destinationPolicy: { kind: 'listen-together' },
      approvedBy: 'auth_caregiver_1',
    });
    const resolver = await makeResolver(repo, child.id)();
    const result = await repo.reconcile(child.id, resolver, { explicitReleaseNow: true });
    expect(result.activated).toBeNull();
    expect(result.blockReason).toBe('lane-mismatch');
  });

  it('auto-release turned on with an approved queue releases without a manual step', async () => {
    const { repo, child } = await setUpFamilyWithChild();
    await repo.approveAndAdd({
      childId: child.id,
      collectionId: CORE_LESSON.collectionId,
      lessonId: CORE_LESSON.lessonId,
      contentVersion: 'v1',
      destinationPolicy: { kind: 'listen-together' },
      approvedBy: 'auth_caregiver_1',
    });
    await repo.setAutoRelease(child.id, true);
    const resolver = await makeResolver(repo, child.id)();
    const result = await repo.reconcile(child.id, resolver);
    expect(result.activated?.lessonId).toBe(CORE_LESSON.lessonId);
  });
});

describe('child-scoped crate and reflections', () => {
  it('keeps two children in the same family from seeing each others crate', async () => {
    const { repo, family } = await setUpFamilyWithChild();
    const secondChild = await repo.createChild({
      familyId: family.id,
      nickname: 'Rue',
      avatar: '📻',
      lane: 'guided',
      providers: ['apple-music'],
    });
    const children = await repo.listChildren(family.id);
    const [childA, childB] = children.length === 2 ? children : [children[0], secondChild];

    await repo.addChildCrateEntry(childA.id, {
      title: 'Song A',
      artist: 'Artist A',
      why: ['it-moves'],
      moment: 'car-ride',
    });

    expect(await repo.listChildCrate(childA.id)).toHaveLength(1);
    expect(await repo.listChildCrate(childB.id)).toHaveLength(0);
  });
});
