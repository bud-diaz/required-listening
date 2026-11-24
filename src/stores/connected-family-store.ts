import { create } from 'zustand';
import type { ConnectedFamilyRepository } from '../data/ConnectedFamilyRepository';
import { resolveAssignmentEligibility } from '../domain/assignment-content';
import type {
  CompleteAssignmentResult,
  LessonAssignment,
  NewAssignmentDraft,
  ReconcileOptions,
  ReconcileResult,
} from '../domain/assignments';
import type {
  ChildProfile,
  ClaimPairingChallengeResult,
  DeviceMembership,
  DeviceMode,
  Family,
} from '../domain/connected-family';
import { isDuplicate, newId, type CrateEntry, type CrateEntryDraft, type Reflection } from '../domain/crate';
import type { InstalledPack } from '../domain/lesson-packs';
import type * as BackendModule from '../services/connected-family-backend';

/**
 * Whether the real Supabase backend is configured, checked without statically importing
 * `supabase-client.ts` — that file (transitively) pulls in `react-native`/`expo-secure-store`,
 * which Vitest's plain-node environment can't parse (Flow syntax). A dynamic `import()` below
 * only loads that chain when this is true, which never happens under `vitest run`.
 */
const isSupabaseConfigured = (): boolean =>
  typeof process !== 'undefined' &&
  Boolean(process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

let backendModule: typeof BackendModule | null = null;
async function getBackend(): Promise<typeof BackendModule> {
  if (!backendModule) backendModule = await import('../services/connected-family-backend');
  return backendModule;
}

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

/**
 * A caregiver-visible pairing challenge in progress. Deliberately smaller than the full
 * `PairingChallenge` domain type: once Supabase is configured this is backed by a server row the
 * client only ever reads a projection of (it never sees the stored code hash, for instance).
 */
export type PendingPairingChallenge = {
  id: string;
  code: string;
  confirmationPhrase: string;
  expiresAt: string;
  status: 'pending' | 'claimed' | 'approved' | 'rejected' | 'cancelled' | 'expired';
};

export type ClaimByCodeResult =
  | { ok: true; confirmationPhrase: string }
  | { ok: false; reason: 'wrong-code' | 'expired' | 'rate-limited' | 'already-claimed' };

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
  pendingChallenge: PendingPairingChallenge | null;

  /**
   * `createdBy` is only meaningful when Supabase isn't configured (fixture mode): the real
   * backend identifies the caregiver via the already-authenticated Supabase session instead.
   */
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

  /** Caregiver side: generate a code/QR for a child, then poll until a device claims it. */
  startPairing(childId: string): Promise<PendingPairingChallenge>;
  /** Caregiver side: re-reads the challenge's status (call this from a poll loop). */
  refreshPairingStatus(): Promise<PendingPairingChallenge | null>;
  cancelPairing(): Promise<void>;
  approvePairing(deviceLabel: string): Promise<DeviceMembership | null>;
  rejectPairing(): Promise<void>;
  revokeDevice(membershipId: string): Promise<void>;
  /**
   * Fixture-mode-only: the single-process pairing demo (src/app/connect/pair.tsx's "both roles
   * on one screen" fallback) drives this directly with an explicit challenge id, since the
   * in-memory repository has no concept of "the caller's own session" the way Supabase's
   * auth.uid() does. Real mode uses `claimPairingByCode` instead.
   */
  claimPairing(challengeId: string, code: string, deviceId: string): Promise<ClaimPairingChallengeResult>;
  /** Listener side: claim using only the human code (typed or scanned), never a challenge id. */
  claimPairingByCode(code: string): Promise<ClaimByCodeResult>;
  /** Listener side, after approval: discover which child this device is now bound to. */
  completeListenerPairing(repo: ConnectedFamilyRepository): Promise<string | null>;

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
 *
 * Family/child/pairing/device-membership operations go through the real Supabase backend
 * (`src/services/connected-family-backend.ts`) whenever it's configured, and fall back to the
 * Phase 1 in-memory fixture otherwise (e.g. in tests, where no `EXPO_PUBLIC_SUPABASE_*` env is
 * set). Assignments, crate, and reflections stay on the fixture repository in both cases — their
 * Supabase sync is Phase 3 work.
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
      if (isSupabaseConfigured()) {
        const b = await getBackend();
        const family = await b.createFamily();
        const [children, deviceMemberships] = await Promise.all([
          b.listChildren(family.id),
          b.listDeviceMemberships(family.id),
        ]);
        set({
          status: 'ready',
          mode: 'caregiver',
          family,
          children,
          activeChildId: children[0]?.id ?? null,
          deviceMemberships,
        });
        return;
      }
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
      if (isSupabaseConfigured()) {
        const child = await (await getBackend()).getChild(childId);
        if (!child) throw new Error('Unknown child');
      } else {
        const child = await r.getChild(childId);
        if (!child) throw new Error('Unknown child');
      }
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
    const child = isSupabaseConfigured()
      ? await (await getBackend()).createChild({ ...draft, familyId: family.id })
      : await requireRepo().createChild({ ...draft, familyId: family.id });
    set((s) => ({ children: [...s.children, child], activeChildId: s.activeChildId ?? child.id }));
    return child;
  },

  async setAutoRelease(childId, autoReleaseNext, context) {
    const child = isSupabaseConfigured()
      ? await (await getBackend()).setChildAutoRelease(childId, autoReleaseNext)
      : await requireRepo().setAutoRelease(childId, autoReleaseNext);
    set((s) => ({ children: s.children.map((c) => (c.id === childId ? child : c)) }));
    if (autoReleaseNext) await get().reconcileChild(childId, context);
  },

  async startPairing(childId) {
    if (isSupabaseConfigured()) {
      const challenge = await (await getBackend()).createPairingChallenge(childId);
      const pending: PendingPairingChallenge = {
        id: challenge.id,
        code: challenge.code,
        confirmationPhrase: challenge.confirmationPhrase,
        expiresAt: challenge.expiresAt,
        status: 'pending',
      };
      set({ pendingChallenge: pending });
      return pending;
    }
    const challenge = await requireRepo().createPairingChallenge(childId);
    const pending: PendingPairingChallenge = {
      id: challenge.id,
      code: challenge.code,
      confirmationPhrase: challenge.confirmationPhrase,
      expiresAt: challenge.expiresAt,
      status: challenge.status,
    };
    set({ pendingChallenge: pending });
    return pending;
  },

  async refreshPairingStatus() {
    const current = get().pendingChallenge;
    if (!current) return null;
    if (isSupabaseConfigured()) {
      const status = await (await getBackend()).getPairingChallengeStatus(current.id);
      if (!status) return null;
      const next: PendingPairingChallenge = { ...current, status: status.status };
      set({ pendingChallenge: next });
      return next;
    }
    const challenge = await requireRepo().getPairingChallenge(current.id);
    if (!challenge) return null;
    const next: PendingPairingChallenge = { ...current, status: challenge.status };
    set({ pendingChallenge: next });
    return next;
  },

  async cancelPairing() {
    const challenge = get().pendingChallenge;
    if (!challenge) return;
    if (isSupabaseConfigured()) await (await getBackend()).cancelPairingChallenge(challenge.id);
    else await requireRepo().cancelPairingChallenge(challenge.id);
    set({ pendingChallenge: null });
  },

  async claimPairing(challengeId, code, deviceId) {
    const result = await requireRepo().claimPairingChallenge(challengeId, code, deviceId);
    set((s) => (s.pendingChallenge?.id === challengeId ? { pendingChallenge: { ...s.pendingChallenge, status: result.challenge.status } } : {}));
    return result;
  },

  async claimPairingByCode(code) {
    if (isSupabaseConfigured()) return (await getBackend()).claimPairingChallengeByCode(code);
    throw new Error('claimPairingByCode requires Supabase to be configured');
  },

  async approvePairing(deviceLabel) {
    const challenge = get().pendingChallenge;
    if (!challenge) return null;
    const membership = isSupabaseConfigured()
      ? await (await getBackend()).approvePairingChallenge(challenge.id, deviceLabel)
      : await requireRepo().approvePairingChallenge(challenge.id, deviceLabel);
    if (membership) {
      set((s) => ({ deviceMemberships: [...s.deviceMemberships, membership], pendingChallenge: null }));
    }
    return membership;
  },

  async rejectPairing() {
    const challenge = get().pendingChallenge;
    if (!challenge) return;
    if (isSupabaseConfigured()) await (await getBackend()).rejectPairingChallenge(challenge.id);
    else await requireRepo().rejectPairingChallenge(challenge.id);
    set({ pendingChallenge: null });
  },

  async revokeDevice(membershipId) {
    if (isSupabaseConfigured()) await (await getBackend()).revokeDeviceMembership(membershipId);
    else await requireRepo().revokeDevice(membershipId);
    set((s) => ({
      deviceMemberships: s.deviceMemberships.map((m) =>
        m.id === membershipId ? { ...m, status: 'revoked', revokedAt: new Date().toISOString() } : m
      ),
    }));
  },

  async completeListenerPairing(r) {
    repo = r;
    if (!isSupabaseConfigured()) return get().listenerChildId;
    const membership = await (await getBackend()).getMyActiveDeviceMembership();
    if (!membership) return null;
    set({
      status: 'ready',
      mode: 'listener',
      listenerChildId: membership.childId,
      listenerDeviceId: membership.id,
    });
    await refreshChild(membership.childId, set);
    return membership.childId;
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
