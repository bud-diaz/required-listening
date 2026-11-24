import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryConnectedFamilyRepository } from '../src/data/ConnectedFamilyRepository';
import { activeAssignmentFor } from '../src/domain/assignments';
import { CORE_COLLECTION_ID } from '../src/domain/content-ref';
import { useConnectedFamilyStore } from '../src/stores/connected-family-store';

const CONTEXT = { installedPacks: [], isDev: true, appVersion: '1.0.0' };
const CORE_LESSON = { collectionId: CORE_COLLECTION_ID, lessonId: 'ck-01-chicago' };

beforeEach(() => {
  useConnectedFamilyStore.setState({
    status: 'idle',
    mode: 'unconfigured',
    family: null,
    children: [],
    activeChildId: null,
    assignmentsByChild: {},
    deviceMemberships: [],
    crateByChild: {},
    reflectionsByChild: {},
    listenerChildId: null,
    listenerDeviceId: null,
    pendingChallenge: null,
  });
});

describe('caregiver onboarding', () => {
  it('creates a family and switches to caregiver mode', async () => {
    const repo = new InMemoryConnectedFamilyRepository();
    await useConnectedFamilyStore.getState().initCaregiver(repo, 'auth_1');
    const state = useConnectedFamilyStore.getState();
    expect(state.mode).toBe('caregiver');
    expect(state.family).not.toBeNull();
  });

  it('creating a child selects it as the active child when none was selected', async () => {
    const repo = new InMemoryConnectedFamilyRepository();
    await useConnectedFamilyStore.getState().initCaregiver(repo, 'auth_1');
    const child = await useConnectedFamilyStore
      .getState()
      .createChild({ nickname: 'Jam', avatar: '🎧', lane: 'guided', providers: ['spotify'] });
    expect(useConnectedFamilyStore.getState().activeChildId).toBe(child.id);
  });
});

describe('pairing through the store', () => {
  it('goes from pending to approved and records a device membership', async () => {
    const repo = new InMemoryConnectedFamilyRepository();
    const store = useConnectedFamilyStore.getState();
    await store.initCaregiver(repo, 'auth_1');
    const child = await store.createChild({ nickname: 'Jam', avatar: '🎧', lane: 'guided', providers: ['spotify'] });

    const challenge = await store.startPairing(child.id);
    expect(useConnectedFamilyStore.getState().pendingChallenge?.id).toBe(challenge.id);

    const claimed = await store.claimPairing(challenge.id, challenge.code, 'device_1');
    expect(claimed.ok).toBe(true);

    const membership = await store.approvePairing("Kid's iPad");
    expect(membership?.childId).toBe(child.id);
    expect(useConnectedFamilyStore.getState().pendingChallenge).toBeNull();
    expect(useConnectedFamilyStore.getState().deviceMemberships).toHaveLength(1);
  });

  it('a wrong code does not clear the pending challenge, so the caregiver can retry', async () => {
    const repo = new InMemoryConnectedFamilyRepository();
    const store = useConnectedFamilyStore.getState();
    await store.initCaregiver(repo, 'auth_1');
    const child = await store.createChild({ nickname: 'Jam', avatar: '🎧', lane: 'guided', providers: ['spotify'] });
    const challenge = await store.startPairing(child.id);

    const result = await store.claimPairing(challenge.id, 'WRONGCODE', 'device_1');
    expect(result.ok).toBe(false);
    expect(useConnectedFamilyStore.getState().pendingChallenge?.status).toBe('pending');
  });
});

describe('listener releases end to end through the store', () => {
  it('approve, manual release, and complete surfaces in the listener-visible assignment lists', async () => {
    const repo = new InMemoryConnectedFamilyRepository();
    const store = useConnectedFamilyStore.getState();
    await store.initCaregiver(repo, 'auth_1');
    const child = await store.createChild({ nickname: 'Jam', avatar: '🎧', lane: 'guided', providers: ['spotify'] });

    await store.approveAndAddAssignment(
      {
        childId: child.id,
        collectionId: CORE_LESSON.collectionId,
        lessonId: CORE_LESSON.lessonId,
        contentVersion: 'v1',
        destinationPolicy: { kind: 'listen-together' },
        approvedBy: 'auth_1',
      },
      CONTEXT
    );

    const released = await store.reconcileChild(child.id, CONTEXT, { explicitReleaseNow: true });
    expect(released.activated?.lessonId).toBe(CORE_LESSON.lessonId);

    const active = activeAssignmentFor(useConnectedFamilyStore.getState().assignmentsByChild[child.id], child.id);
    expect(active).not.toBeNull();
    if (!active) throw new Error('expected an active assignment');

    const result = await store.completeAssignment(child.id, active.id, 'mut_1', CONTEXT);
    expect(result.completed?.state).toBe('completed');
    expect(activeAssignmentFor(useConnectedFamilyStore.getState().assignmentsByChild[child.id], child.id)).toBeNull();
  });

  it('auto-release on releases the next lesson immediately after completion', async () => {
    const repo = new InMemoryConnectedFamilyRepository();
    const store = useConnectedFamilyStore.getState();
    await store.initCaregiver(repo, 'auth_1');
    const child = await store.createChild({ nickname: 'Jam', avatar: '🎧', lane: 'guided', providers: ['spotify'] });
    await store.setAutoRelease(child.id, true, CONTEXT);

    await store.approveAndAddAssignment(
      {
        childId: child.id,
        collectionId: CORE_LESSON.collectionId,
        lessonId: CORE_LESSON.lessonId,
        contentVersion: 'v1',
        destinationPolicy: { kind: 'listen-together' },
        approvedBy: 'auth_1',
      },
      CONTEXT
    );
    await store.approveAndAddAssignment(
      {
        childId: child.id,
        collectionId: CORE_LESSON.collectionId,
        lessonId: 'ck-02-the-sound',
        contentVersion: 'v1',
        destinationPolicy: { kind: 'listen-together' },
        approvedBy: 'auth_1',
      },
      CONTEXT
    );

    await store.reconcileChild(child.id, CONTEXT);
    const first = activeAssignmentFor(useConnectedFamilyStore.getState().assignmentsByChild[child.id], child.id);
    expect(first?.lessonId).toBe(CORE_LESSON.lessonId);
    if (!first) throw new Error('expected the first lesson to auto-release');

    await store.completeAssignment(child.id, first.id, 'mut_auto_1', CONTEXT);
    const second = activeAssignmentFor(useConnectedFamilyStore.getState().assignmentsByChild[child.id], child.id);
    expect(second?.state).toBe('active');
  });
});
