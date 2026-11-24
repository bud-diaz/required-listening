import { create } from 'zustand';
import type { ConnectedFamilyRepository } from '../data/ConnectedFamilyRepository';
import { resolveAssignmentEligibility } from '../domain/assignment-content';
import type { CompleteAssignmentResult, LessonAssignment, NewAssignmentDraft, ReconcileOptions, ReconcileResult } from '../domain/assignments';
import type {
  ChildProfile,
  ClaimPairingChallengeResult,
  DeviceMembership,
  DeviceMode,
  Family,
  PairingChallenge,
} from '../domain/connected-family';
import { isDuplicate, newId, type CrateEntry, type CrateEntryDraft, type Reflection } from '../domain/crate';
import type { InstalledPack } from '../domain/lesson-packs';

/**
 * What the real content catalog looks like from this device's point of view. Supplied by the
 * caller (a route component), which is the only layer allowed to read `__DEV__` and the installed
 * packs list — see `src/domain/assignment-content.ts`.
 */
export type ContentContext = {
  installedPacks: readonly InstalledPack[];
  isDev: boolean;
  appVersion: string;
};

type Status = 'idle' | 'loading' | 'ready' | 'error';

export interface ConnectedFamilyState {
  status: Status;
  error?: string;
  mode: DeviceMode;

  family: Family | null;
  children: ChildProfile[];
  /** Caregiver's current child-switcher selection. Not meaningful in listener mode. */
  activeChildId: string | null;
  assignmentsByChild: Record<string, LessonAssignment[]>;
  deviceMemberships: DeviceMembership[];
  crateByChild: Record<string, CrateEntry[]>;
  reflectionsByChild: Record<string, Reflection[]>;

  /** Set once this device completes pairing as a listener. */
  listenerChildId: string | null;
  listenerDeviceId: string | null;
  pendingChallenge: PairingChallenge | null;

  initCaregiver(repo: ConnectedFamilyRepository, createdBy: string): Promise<void>;
  initListener(repo: ConnectedFamilyRepository, childId: string, deviceId: string): Promise<void>;
  selectChild(childId: string): void;

  createChild(draft: Pick<ChildProfile, 'nickname' | 'avatar' | 'lane' | 'providers'>): Promise<ChildProfile>;
  /**
   * Turning auto-release on is itself a reconcile trigger (plan: "Auto-release is turned on"), so
   * this reconciles immediately after saving — pass the real content context, not a stub, or an
   * eligible queued lesson won't release until the next unrelated reconcile call.
   */
  setAutoRelease(childId: string, autoReleaseNext: boolean, context: ContentContext): Promise<void>;

  startPairing(childId: string): Promise<PairingChallenge>;
  cancelPairing(): Promise<void>;
  claimPairing(challengeId: string, code: string, deviceId: string): Promise<ClaimPairingChallengeResult>;
  approvePairing(deviceLabel: string): Promise<DeviceMembership | null>;
  rejectPairing(): Promise<void>;
  revokeDevice(membershipId: string): Promise<void>;

  /** Approving while nothing is active is a reconcile trigger too — see `setAutoRelease` above. */
  approveAndAddAssignment(draft: Omit<NewAssignmentDraft, 'id'>, context: ContentContext): Promise<void>;
  reorderAssignment(childId: string, assignmentId: string, direction: -1 | 1): Promise<void>;
  reconcileChild(childId: string, context: ContentContext, options?: ReconcileOptions): Promise<ReconcileResult>;
  completeAssignment(
    childId: string,
    assignmentId: string,
    clientMutationId: string,
    context: ContentContext
  ): Promise<CompleteAssignmentResult>;
  /** Skipping/withdrawing the active assignment frees the slot, so this reconciles afterward too. */
  skipAssignment(childId: string, assignmentId: string, context: ContentContext): Promise<void>;
  withdrawAssignment(childId: string, assignmentId: string, context: ContentContext): Promise<void>;
  reopenAssignment(childId: string, assignmentId: string, options?: { replaceActive?: boolean }): Promise<void>;

  addChildCrateEntry(
    childId: string,
    draft: CrateEntryDraft
  ): Promise<{ ok: true; entry: CrateEntry } | { ok: false; reason: 'duplicate' }>;
  addChildReflection(childId: string, input: Omit<Reflection, 'id' | 'createdAt'>): Promise<Reflection>;
}

/**
 * Stable empty fallbacks for `assignmentsByChild[id] ?? ...` style selectors. A fresh `[]` literal
 * on every call breaks zustand's `useSyncExternalStore` equality check and causes an infinite
 * render loop ("Maximum update depth exceeded") — always fall back to one of these instead.
 */
export const EMPTY_ASSIGNMENTS: readonly LessonAssignment[] = [];
export const EMPTY_CRATE: readonly CrateEntry[] = [];
export const EMPTY_REFLECTIONS: readonly Reflection[] = [];

let repo: ConnectedFamilyRepository | null = null;
const requireRepo = (): ConnectedFamilyRepository => {
  if (!repo) throw new Error('Connected family store used before init');
  return repo;
};

async function refreshChild(childId: string, set: (fn: (s: ConnectedFamilyState) => Partial<ConnectedFamilyState>) => void) {
  const r = requireRepo();
  const [assignments, crate, reflections] = await Promise.all([
    r.listAssignments(childId),
    r.listChildCrate(childId),
    r.listChildReflections(childId),
  ]);
  set((s) => ({
    assignmentsByChild: { ...s.assignmentsByChild, [childId]: assignments },
    crateByChild: { ...s.crateByChild, [childId]: crate },
    reflectionsByChild: { ...s.reflectionsByChild, [childId]: reflections },
  }));
}

/**
 * Connected Families app state. This is the "other half" of `useFamilyStore`: local family mode
 * never touches this store, and this store never touches `FamilyRepository`. A device is in at
 * most one of `local-family`, `caregiver`, or `listener` mode at a time (see
 * docs/CONNECTED_FAMILIES_PLAN.md's "Routing" section).
 */
export const useConnectedFamilyStore = create<ConnectedFamilyState>()((set, get) => ({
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

  async initCaregiver(r, createdBy) {
    repo = r;
    set({ status: 'loading', error: undefined });
    try {
      const family = await r.createFamily(createdBy);
      const children = await r.listChildren(family.id);
      const deviceMemberships = await r.listDeviceMemberships(family.id);
      set({
        status: 'ready',
        mode: 'caregiver',
        family,
        children,
        activeChildId: children[0]?.id ?? null,
        deviceMemberships,
      });
    } catch (e) {
      set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
    }
  },

  async initListener(r, childId, deviceId) {
    repo = r;
    set({ status: 'loading', error: undefined });
    try {
      const child = await r.getChild(childId);
      if (!child) throw new Error('Unknown child');
      set({ status: 'ready', mode: 'listener', listenerChildId: childId, listenerDeviceId: deviceId });
      await refreshChild(childId, set);
    } catch (e) {
      set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
    }
  },

  selectChild(childId) {
    if (get().children.some((c) => c.id === childId)) set({ activeChildId: childId });
  },

  async createChild(draft) {
    const family = get().family;
    if (!family) throw new Error('No family yet — call initCaregiver first');
    const child = await requireRepo().createChild({ ...draft, familyId: family.id });
    set((s) => ({ children: [...s.children, child], activeChildId: s.activeChildId ?? child.id }));
    return child;
  },

  async setAutoRelease(childId, autoReleaseNext, context) {
    const child = await requireRepo().setAutoRelease(childId, autoReleaseNext);
    set((s) => ({ children: s.children.map((c) => (c.id === childId ? child : c)) }));
    if (autoReleaseNext) await get().reconcileChild(childId, context);
  },

  async startPairing(childId) {
    const challenge = await requireRepo().createPairingChallenge(childId);
    set({ pendingChallenge: challenge });
    return challenge;
  },

  async cancelPairing() {
    const challenge = get().pendingChallenge;
    if (!challenge) return;
    await requireRepo().cancelPairingChallenge(challenge.id);
    set({ pendingChallenge: null });
  },

  async claimPairing(challengeId, code, deviceId) {
    const result = await requireRepo().claimPairingChallenge(challengeId, code, deviceId);
    set({ pendingChallenge: result.challenge });
    return result;
  },

  async approvePairing(deviceLabel) {
    const challenge = get().pendingChallenge;
    if (!challenge) return null;
    const membership = await requireRepo().approvePairingChallenge(challenge.id, deviceLabel);
    if (membership) {
      set((s) => ({ deviceMemberships: [...s.deviceMemberships, membership], pendingChallenge: null }));
    }
    return membership;
  },

  async rejectPairing() {
    const challenge = get().pendingChallenge;
    if (!challenge) return;
    await requireRepo().rejectPairingChallenge(challenge.id);
    set({ pendingChallenge: null });
  },

  async revokeDevice(membershipId) {
    await requireRepo().revokeDevice(membershipId);
    set((s) => ({
      deviceMemberships: s.deviceMemberships.map((m) =>
        m.id === membershipId ? { ...m, status: 'revoked', revokedAt: new Date().toISOString() } : m
      ),
    }));
  },

  async approveAndAddAssignment(draft, context) {
    await requireRepo().approveAndAdd(draft);
    await get().reconcileChild(draft.childId, context);
  },

  async reorderAssignment(childId, assignmentId, direction) {
    await requireRepo().reorderAssignment(childId, assignmentId, direction);
    await refreshChild(childId, set);
  },

  async reconcileChild(childId, context, options) {
    const child = get().children.find((c) => c.id === childId) ?? (await requireRepo().getChild(childId));
    if (!child) throw new Error(`Unknown child ${childId}`);
    const resolver = (assignment: LessonAssignment) =>
      resolveAssignmentEligibility(assignment, { lane: child.lane, installedPacks: context.installedPacks, isDev: context.isDev, appVersion: context.appVersion });
    const result = await requireRepo().reconcile(childId, resolver, options);
    await refreshChild(childId, set);
    return result;
  },

  async completeAssignment(childId, assignmentId, clientMutationId, context) {
    const result = await requireRepo().completeAssignment(assignmentId, clientMutationId);
    if (result.completed) {
      await get().reconcileChild(childId, context);
    } else {
      await refreshChild(childId, set);
    }
    return result;
  },

  async skipAssignment(childId, assignmentId, context) {
    await requireRepo().skipAssignment(assignmentId);
    await get().reconcileChild(childId, context);
  },

  async withdrawAssignment(childId, assignmentId, context) {
    await requireRepo().withdrawAssignment(assignmentId);
    await get().reconcileChild(childId, context);
  },

  async reopenAssignment(childId, assignmentId, options) {
    await requireRepo().reopenAssignment(assignmentId, options);
    await refreshChild(childId, set);
  },

  async addChildCrateEntry(childId, draft) {
    const existing = get().crateByChild[childId] ?? (await requireRepo().listChildCrate(childId));
    if (isDuplicate(existing, draft)) return { ok: false, reason: 'duplicate' };
    const entry = await requireRepo().addChildCrateEntry(childId, draft);
    set((s) => ({ crateByChild: { ...s.crateByChild, [childId]: [...(s.crateByChild[childId] ?? []), entry] } }));
    return { ok: true, entry };
  },

  async addChildReflection(childId, input) {
    const reflection = await requireRepo().addChildReflection(childId, input);
    set((s) => ({
      reflectionsByChild: { ...s.reflectionsByChild, [childId]: [...(s.reflectionsByChild[childId] ?? []), reflection] },
    }));
    return reflection;
  },
}));

export function newConnectedFamilyId(prefix: string): string {
  return newId(prefix);
}
