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
import {
  DEFAULT_FEATURE_FLAGS,
  type ChildProfile,
  type ClaimPairingChallengeResult,
  type DeviceMembership,
  type DeviceMode,
  type Family,
  type FamilyCaregiver,
  type FamilyInvitation,
  type FamilyMemberRole,
  type FeatureFlags,
} from '../domain/connected-family';
import { isDuplicate, newId, type CrateEntry, type CrateEntryDraft, type Reflection } from '../domain/crate';
import type { InstalledPack } from '../domain/lesson-packs';
import type { SharedMusicCollection, SharedMusicItemSnapshot } from '../music/collections';
import type * as BackendModule from '../services/connected-family-backend';
import type {
  ConnectedSyncCache,
  OperationalEventPayload,
} from '../data/connected-sync-cache.types';
import {
  operationalReasonFromBlockReason,
  operationalReasonFromError,
} from '../domain/operational-monitoring';

/**
 * Whether the real Supabase backend is configured, checked without statically importing
 * `supabase-client.ts` — that file (transitively) pulls in `react-native`/`expo-secure-store`,
 * which Vitest's plain-node environment can't parse (Flow syntax). A dynamic `import()` below
 * only loads that chain when this is true, which never happens under `vitest run`.
 */
const isSupabaseConfigured = (): boolean =>
  typeof process !== 'undefined' &&
  Boolean(process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

const APP_VERSION = '0.1.0';
const APP_PLATFORM = typeof process === 'undefined' ? 'unknown' : process.env.EXPO_OS ?? 'unknown';

let backendModule: typeof BackendModule | null = null;
async function getBackend(): Promise<typeof BackendModule> {
  if (!backendModule) backendModule = await import('../services/connected-family-backend');
  return backendModule;
}

let syncCache: ConnectedSyncCache | null = null;
async function getSyncCache(): Promise<ConnectedSyncCache> {
  if (!syncCache) {
    const module = await import('../data/sqlite-sync-repository');
    syncCache = module.createConnectedSyncCache();
  }
  return syncCache;
}

async function recordOperationalEventBestEffort(payload: OperationalEventPayload): Promise<boolean> {
  try {
    await (await getBackend()).recordOperationalEvent(payload);
    return true;
  } catch {
    return false;
  }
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
export type ChildSyncState = {
  status: 'idle' | 'syncing' | 'ready' | 'offline' | 'revoked';
  lastSyncedAt: string | null;
  pendingCount: number;
  error?: string;
};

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
  /** This device's own role on `family` — null until a caregiver session is loaded. */
  myRole: FamilyMemberRole | null;
  /** Every caregiver on the family, including fellow caregivers' emails (Phase 6). */
  caregivers: FamilyCaregiver[];
  /** Invitations addressed to the signed-in-but-not-yet-in-a-family caregiver's own email. */
  myPendingInvitations: FamilyInvitation[];
  /** Every invitation (any status) sent for the caregiver's own family, newest first. */
  familyInvitations: FamilyInvitation[];
  children: ChildProfile[];
  /** Caregiver's current child-switcher selection. Not meaningful in listener mode. */
  activeChildId: string | null;
  assignmentsByChild: Record<string, LessonAssignment[]>;
  deviceMemberships: DeviceMembership[];
  crateByChild: Record<string, CrateEntry[]>;
  reflectionsByChild: Record<string, Reflection[]>;
  /** Caregiver-shared collections visible for this child; empty without Supabase configured. */
  sharedCollectionsByChild: Record<string, SharedMusicCollection[]>;
  syncByChild: Record<string, ChildSyncState>;
  featureFlags: FeatureFlags;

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

  /** Real backend only: invitations addressed to the signed-in caregiver's own email. */
  loadMyPendingInvitations(): Promise<FamilyInvitation[]>;
  /** Joins the inviting family as a caregiver, then loads it the same way initCaregiver does. */
  acceptInvitation(repo: ConnectedFamilyRepository, invitationId: string): Promise<void>;
  /** Owner only. */
  inviteCaregiver(email: string): Promise<FamilyInvitation>;
  /** Owner only. */
  revokeInvitation(invitationId: string): Promise<void>;
  /** Any caregiver may see the full invitation list (any status) for their own family. */
  loadFamilyInvitations(): Promise<FamilyInvitation[]>;
  refreshCaregivers(): Promise<FamilyCaregiver[]>;
  /** Owner only; cannot remove themselves. */
  removeCaregiver(authUserId: string): Promise<void>;
  /** Owner only. Target must already be an accepted caregiver on the same family. */
  transferFamilyOwnership(authUserId: string): Promise<void>;
  /** Non-owner only — the owner must transfer ownership before they can leave. */
  leaveFamily(): Promise<void>;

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
  /** Uploads the ordered outbox first, then pulls the authoritative child snapshot. */
  syncChild(childId: string): Promise<void>;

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
  /** Caregiver only. Creating or updating uses the same call (the server upserts by collection id). */
  shareMusicCollection(input: {
    childId: string;
    collectionId: string;
    name: string;
    artworkKey: SharedMusicCollection['artworkKey'];
    items: SharedMusicItemSnapshot[];
    expectedRevision?: number | null;
  }): Promise<SharedMusicCollection>;
  /** Caregiver only. */
  unshareMusicCollection(childId: string, collectionId: string): Promise<void>;
  /** Caregiver only; master per-child kill switch independent of any one collection. */
  setMusicLibrarySharing(childId: string, enabled: boolean): Promise<void>;
  recordAssignmentProgress(
    childId: string,
    assignmentId: string,
    stage: 'briefing' | 'listen' | 'notice' | 'talk' | 'crate'
  ): Promise<void>;
  exportConnectedFamily(): Promise<Record<string, unknown>>;
  unlinkListenerDevice(): Promise<void>;
  deleteConnectedFamily(): Promise<void>;
  importLocalFamily(
    childId: string,
    payload: { crate: CrateEntry[]; reflections: Reflection[]; explored: string[] }
  ): Promise<{ crateEntries: number; reflections: number; completedLessons: number; replayed: boolean }>;
}

/**
 * Stable empty fallbacks for `assignmentsByChild[id] ?? ...` style selectors. A fresh `[]` literal
 * on every call breaks zustand's `useSyncExternalStore` equality check and causes an infinite
 * render loop ("Maximum update depth exceeded") — always fall back to one of these instead.
 */
export const EMPTY_ASSIGNMENTS: readonly LessonAssignment[] = [];
export const EMPTY_CRATE: readonly CrateEntry[] = [];
export const EMPTY_REFLECTIONS: readonly Reflection[] = [];
export const EMPTY_SHARED_COLLECTIONS: readonly SharedMusicCollection[] = [];

let repo: ConnectedFamilyRepository | null = null;
const requireRepo = (): ConnectedFamilyRepository => {
  if (!repo) throw new Error('Connected family store used before init');
  return repo;
};

async function refreshFixtureChild(childId: string, set: (fn: (s: ConnectedFamilyState) => Partial<ConnectedFamilyState>) => void) {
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

async function pullCloudChild(
  childId: string,
  set: (fn: (s: ConnectedFamilyState) => Partial<ConnectedFamilyState>) => void,
  persistListenerSnapshot: boolean
): Promise<void> {
  const backend = await getBackend();
  const [assignments, crate, reflections, child, sharedMusicCollections] = await Promise.all([
    backend.listAssignments(childId),
    backend.listChildCrate(childId),
    backend.listChildReflections(childId),
    backend.getChild(childId),
    backend.listSharedMusicCollections(childId),
  ]);
  if (!child) throw new Error('This listener device no longer has access to the child profile.');
  const syncedAt = new Date().toISOString();
  let pendingCount = 0;
  if (persistListenerSnapshot) {
    const cache = await getSyncCache();
    await cache.saveSnapshot({
      childId, assignments, crate, reflections, sharedMusicCollections,
      syncRevision: child.syncRevision, syncedAt,
    });
    pendingCount = (await cache.listOutbox(childId)).length;
  }
  set((s) => ({
    children: s.children.some((item) => item.id === childId)
      ? s.children.map((item) => (item.id === childId ? child : item))
      : s.mode === 'listener' ? [...s.children, child] : s.children,
    assignmentsByChild: { ...s.assignmentsByChild, [childId]: assignments },
    crateByChild: { ...s.crateByChild, [childId]: crate },
    reflectionsByChild: { ...s.reflectionsByChild, [childId]: reflections },
    sharedCollectionsByChild: { ...s.sharedCollectionsByChild, [childId]: sharedMusicCollections },
    syncByChild: {
      ...s.syncByChild,
      [childId]: { status: 'ready', lastSyncedAt: syncedAt, pendingCount },
    },
  }));
}

async function loadCachedChild(
  childId: string,
  set: (fn: (s: ConnectedFamilyState) => Partial<ConnectedFamilyState>) => void,
  error?: string
): Promise<boolean> {
  const cache = await getSyncCache();
  const [snapshot, outbox] = await Promise.all([cache.loadSnapshot(childId), cache.listOutbox(childId)]);
  if (!snapshot) return false;
  const listenerAssignments = snapshot.assignments.filter(
    (assignment) => assignment.state === 'active' || assignment.state === 'completed'
  );
  set((s) => ({
    assignmentsByChild: { ...s.assignmentsByChild, [childId]: listenerAssignments },
    crateByChild: { ...s.crateByChild, [childId]: snapshot.crate },
    reflectionsByChild: { ...s.reflectionsByChild, [childId]: snapshot.reflections },
    sharedCollectionsByChild: { ...s.sharedCollectionsByChild, [childId]: snapshot.sharedMusicCollections },
    syncByChild: {
      ...s.syncByChild,
      [childId]: {
        status: 'offline',
        lastSyncedAt: snapshot.syncedAt,
        pendingCount: outbox.length,
        error,
      },
    },
  }));
  return true;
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
 * set). Configured builds use RPC-backed content sync; fixture mode keeps assignments, crate and
 * reflections entirely in memory.
 */
export const useConnectedFamilyStore = create<ConnectedFamilyState>()((set, get) => ({
  status: 'idle',
  mode: 'unconfigured',
  family: null,
  myRole: null,
  caregivers: [],
  myPendingInvitations: [],
  familyInvitations: [],
  children: [],
  activeChildId: null,
  assignmentsByChild: {},
  deviceMemberships: [],
  crateByChild: {},
  reflectionsByChild: {},
  sharedCollectionsByChild: {},
  syncByChild: {},
  featureFlags: DEFAULT_FEATURE_FLAGS,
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
        const [children, deviceMemberships, featureFlags, caregivers, myAuthUserId] = await Promise.all([
          b.listChildren(family.id),
          b.listDeviceMemberships(family.id),
          b.getFeatureFlags(),
          b.listFamilyCaregivers(),
          b.getCurrentAuthUserId(),
        ]);
        // A caregiver response includes queued lessons. Never leave that broader projection in the
        // child-keyed Listener cache if this installation changes roles later.
        await (await getSyncCache()).clearAll();
        set({
          status: 'ready',
          mode: 'caregiver',
          family,
          children,
          activeChildId: children[0]?.id ?? null,
          deviceMemberships,
          featureFlags,
          caregivers,
          myRole: caregivers.find((c) => c.authUserId === myAuthUserId)?.role ?? null,
        });
        for (const child of children) await get().syncChild(child.id);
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
      const child = isSupabaseConfigured()
        ? await (await getBackend()).getChild(childId)
        : await r.getChild(childId);
      if (!child) throw new Error('Unknown child');
      set({ status: 'ready', mode: 'listener', listenerChildId: childId, listenerDeviceId: deviceId, children: [child] });
      if (isSupabaseConfigured()) {
        await loadCachedChild(childId, set);
        await get().syncChild(childId);
      } else {
        await refreshFixtureChild(childId, set);
      }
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
    if (isSupabaseConfigured()) {
      const result = await (await getBackend()).setAutoReleaseAndReconcile(childId, autoReleaseNext);
      if (result.blockReason) {
        void recordOperationalEventBestEffort({
          eventType: 'blocked-release', outcome: 'blocked',
          reasonCode: operationalReasonFromBlockReason(result.blockReason),
          platform: APP_PLATFORM, appVersion: APP_VERSION,
        });
      }
      await get().syncChild(childId);
      return;
    }
    const child = await requireRepo().setAutoRelease(childId, autoReleaseNext);
    set((s) => ({ children: s.children.map((c) => (c.id === childId ? child : c)) }));
    if (autoReleaseNext) await get().reconcileChild(childId, context);
  },

  async startPairing(childId) {
    if (isSupabaseConfigured()) {
      try {
        const flags = await (await getBackend()).getFeatureFlags();
        set({ featureFlags: flags });
        if (!flags.pairingEnabled) throw new Error('Pairing is temporarily unavailable.');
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
      } catch (error) {
        void recordOperationalEventBestEffort({
          eventType: 'pairing', outcome: 'failed', reasonCode: operationalReasonFromError(error),
          platform: APP_PLATFORM, appVersion: APP_VERSION,
        });
        throw error;
      }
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
    if (isSupabaseConfigured()) {
      try {
        const result = await (await getBackend()).claimPairingChallengeByCode(code);
        void recordOperationalEventBestEffort({
          eventType: 'pairing', outcome: result.ok ? 'succeeded' : 'failed',
          reasonCode: result.ok ? 'none' : result.reason,
          platform: APP_PLATFORM, appVersion: APP_VERSION,
        });
        return result;
      } catch (error) {
        void recordOperationalEventBestEffort({
          eventType: 'pairing', outcome: 'failed', reasonCode: operationalReasonFromError(error),
          platform: APP_PLATFORM, appVersion: APP_VERSION,
        });
        throw error;
      }
    }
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
      if (isSupabaseConfigured()) void recordOperationalEventBestEffort({
        eventType: 'pairing', outcome: 'succeeded', reasonCode: 'none',
        platform: APP_PLATFORM, appVersion: APP_VERSION,
      });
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
    await loadCachedChild(membership.childId, set);
    await get().syncChild(membership.childId);
    return membership.childId;
  },

  async syncChild(childId) {
    if (!isSupabaseConfigured()) {
      await refreshFixtureChild(childId, set);
      return;
    }
    const previous = get().syncByChild[childId];
    set((s) => ({
      syncByChild: {
        ...s.syncByChild,
        [childId]: { status: 'syncing', lastSyncedAt: previous?.lastSyncedAt ?? null, pendingCount: previous?.pendingCount ?? 0 },
      },
    }));
    const cache = await getSyncCache();
    const useListenerCache = get().mode === 'listener';
    try {
      const backend = await getBackend();
      const flags = await backend.getFeatureFlags();
      set({ featureFlags: flags });
      await backend.touchDeviceMembership(process.env.EXPO_OS ?? 'web', '0.1.0');
      const outbox = useListenerCache ? await cache.listOutbox(childId) : [];
      for (const mutation of outbox) {
        try {
          if (mutation.kind === 'operational-event') {
            await backend.recordOperationalEvent(mutation.payload as OperationalEventPayload);
          } else if (mutation.kind === 'complete-assignment') {
            await backend.completeConnectedAssignment(String(mutation.payload.assignmentId), mutation.id);
          } else if (mutation.kind === 'add-crate-entry') {
            await backend.saveChildCrateEntry(mutation.id, mutation.payload as CrateEntryDraft);
          } else if (mutation.kind === 'add-reflection') {
            await backend.saveChildReflection(
              mutation.id,
              mutation.payload as Omit<Reflection, 'id' | 'createdAt'> & { assignmentId?: string }
            );
          } else {
            await backend.recordAssignmentProgress(
              String(mutation.payload.assignmentId),
              mutation.payload.stage as 'briefing' | 'listen' | 'notice' | 'talk' | 'crate',
              mutation.id
            );
          }
          await cache.markSent(mutation.id);
        } catch (error) {
          await cache.markFailed(mutation.id, error instanceof Error ? error.message : String(error));
          throw error;
        }
      }
      await pullCloudChild(childId, set, useListenerCache);
      void recordOperationalEventBestEffort({
        eventType: 'sync', outcome: 'succeeded', reasonCode: 'none',
        platform: APP_PLATFORM, appVersion: APP_VERSION,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const revoked = /no longer has access|active listener membership|required|not authorized/i.test(message);
      const reasonCode = operationalReasonFromError(error);
      const operationalEvent: OperationalEventPayload = {
        eventType: 'sync',
        outcome: revoked ? 'revoked' : reasonCode === 'network' || reasonCode === 'timeout' ? 'offline' : 'failed',
        reasonCode,
        platform: APP_PLATFORM,
        appVersion: APP_VERSION,
      };
      const recorded = await recordOperationalEventBestEffort(operationalEvent);
      if (!recorded && useListenerCache) {
        await cache.enqueue({
          id: `monitor:sync:${Math.floor(Date.now() / 300000)}`,
          childId,
          kind: 'operational-event',
          payload: operationalEvent,
          attempts: 0,
          createdAt: new Date().toISOString(),
          lastError: null,
        });
      }
      const loaded = useListenerCache ? await loadCachedChild(childId, set, message) : false;
      set((s) => ({
        mode: revoked && s.mode === 'listener' ? 'revoked' : s.mode,
        syncByChild: {
          ...s.syncByChild,
          [childId]: {
            status: revoked ? 'revoked' : 'offline',
            lastSyncedAt: s.syncByChild[childId]?.lastSyncedAt ?? null,
            pendingCount: s.syncByChild[childId]?.pendingCount ?? 0,
            error: loaded ? message : `No cached lessons are available. ${message}`,
          },
        },
      }));
    }
  },

  async approveAndAddAssignment(draft, context) {
    if (isSupabaseConfigured()) {
      const child = get().children.find((item) => item.id === draft.childId);
      if (!child) throw new Error(`Unknown child ${draft.childId}`);
      const provisional: LessonAssignment = {
        ...draft,
        id: 'eligibility-preview',
        queuePosition: 0,
        state: 'queued',
        contentNoteAcknowledgedAt: new Date().toISOString(),
        approvedAt: null,
        releasedAt: null,
        releaseReason: null,
        completedAt: null,
        blockReason: null,
        revision: 0,
      };
      const eligibility = resolveAssignmentEligibility(provisional, {
        lane: child.lane,
        installedPacks: context.installedPacks,
        isDev: context.isDev,
        appVersion: context.appVersion,
      });
      await (await getBackend()).approveAssignment({ ...draft, eligibility });
      await get().syncChild(draft.childId);
      return;
    }
    await requireRepo().approveAndAdd(draft);
    await get().reconcileChild(draft.childId, context);
  },

  async reorderAssignment(childId, assignmentId, direction) {
    if (isSupabaseConfigured()) {
      await (await getBackend()).reorderAssignment(assignmentId, direction);
      await get().syncChild(childId);
      return;
    }
    await requireRepo().reorderAssignment(childId, assignmentId, direction);
    await refreshFixtureChild(childId, set);
  },

  async reconcileChild(childId, context, options) {
    if (isSupabaseConfigured()) {
      const result = await (await getBackend()).reconcileActiveAssignment(childId, options?.explicitReleaseNow);
      if (result.blockReason) {
        void recordOperationalEventBestEffort({
          eventType: 'blocked-release', outcome: 'blocked',
          reasonCode: operationalReasonFromBlockReason(result.blockReason),
          platform: APP_PLATFORM, appVersion: APP_VERSION,
        });
      }
      await get().syncChild(childId);
      return { ...result, assignments: get().assignmentsByChild[childId] ?? [] };
    }
    const child = get().children.find((c) => c.id === childId) ?? (await requireRepo().getChild(childId));
    if (!child) throw new Error(`Unknown child ${childId}`);
    const resolver = (assignment: LessonAssignment) =>
      resolveAssignmentEligibility(assignment, { lane: child.lane, installedPacks: context.installedPacks, isDev: context.isDev, appVersion: context.appVersion });
    const result = await requireRepo().reconcile(childId, resolver, options);
    await refreshFixtureChild(childId, set);
    return result;
  },

  async completeAssignment(childId, assignmentId, clientMutationId, context) {
    if (isSupabaseConfigured()) {
      const cache = await getSyncCache();
      await cache.enqueue({
        id: clientMutationId,
        childId,
        kind: 'complete-assignment',
        payload: { assignmentId },
        attempts: 0,
        createdAt: new Date().toISOString(),
        lastError: null,
      });
      const current = get().assignmentsByChild[childId] ?? [];
      const active = current.find((item) => item.id === assignmentId && item.state === 'active') ?? null;
      if (active) {
        const completed = { ...active, state: 'completed' as const, completedAt: new Date().toISOString(), revision: active.revision + 1 };
        set((s) => ({
          assignmentsByChild: {
            ...s.assignmentsByChild,
            [childId]: current.map((item) => (item.id === assignmentId ? completed : item)),
          },
          syncByChild: {
            ...s.syncByChild,
            [childId]: {
              status: 'syncing',
              lastSyncedAt: s.syncByChild[childId]?.lastSyncedAt ?? null,
              pendingCount: (s.syncByChild[childId]?.pendingCount ?? 0) + 1,
            },
          },
        }));
        const state = get();
        await cache.saveSnapshot({
          childId,
          assignments: state.assignmentsByChild[childId] ?? [],
          crate: state.crateByChild[childId] ?? [],
          reflections: state.reflectionsByChild[childId] ?? [],
          sharedMusicCollections: state.sharedCollectionsByChild[childId] ?? [],
          syncRevision: state.children.find((item) => item.id === childId)?.syncRevision ?? 0,
          syncedAt: state.syncByChild[childId]?.lastSyncedAt ?? null,
        });
      }
      await get().syncChild(childId);
      return { assignments: get().assignmentsByChild[childId] ?? [], completed: active };
    }
    const result = await requireRepo().completeAssignment(assignmentId, clientMutationId);
    if (result.completed) {
      await get().reconcileChild(childId, context);
    } else {
      await refreshFixtureChild(childId, set);
    }
    return result;
  },

  async skipAssignment(childId, assignmentId, context) {
    if (isSupabaseConfigured()) {
      await (await getBackend()).transitionAssignment(assignmentId, 'skip', { continue: true });
      await get().syncChild(childId);
      return;
    }
    await requireRepo().skipAssignment(assignmentId);
    await get().reconcileChild(childId, context);
  },

  async withdrawAssignment(childId, assignmentId, context) {
    if (isSupabaseConfigured()) {
      await (await getBackend()).transitionAssignment(assignmentId, 'withdraw', { continue: true });
      await get().syncChild(childId);
      return;
    }
    await requireRepo().withdrawAssignment(assignmentId);
    await get().reconcileChild(childId, context);
  },

  async reopenAssignment(childId, assignmentId, options) {
    if (isSupabaseConfigured()) {
      await (await getBackend()).transitionAssignment(assignmentId, 'reopen', options);
      await get().syncChild(childId);
      return;
    }
    await requireRepo().reopenAssignment(assignmentId, options);
    await refreshFixtureChild(childId, set);
  },

  async addChildCrateEntry(childId, draft) {
    const existing = get().crateByChild[childId] ?? (await requireRepo().listChildCrate(childId));
    if (isDuplicate(existing, draft)) return { ok: false, reason: 'duplicate' };
    if (isSupabaseConfigured()) {
      const optimistic = { ...draft, id: newId('crate'), addedAt: new Date().toISOString() } as CrateEntry;
      const mutationId = newId('mut');
      const cache = await getSyncCache();
      await cache.enqueue({ id: mutationId, childId, kind: 'add-crate-entry', payload: draft, attempts: 0, createdAt: optimistic.addedAt, lastError: null });
      set((s) => ({ crateByChild: { ...s.crateByChild, [childId]: [...(s.crateByChild[childId] ?? []), optimistic] } }));
      const state = get();
      await cache.saveSnapshot({
        childId,
        assignments: state.assignmentsByChild[childId] ?? [],
        crate: state.crateByChild[childId] ?? [],
        reflections: state.reflectionsByChild[childId] ?? [],
        sharedMusicCollections: state.sharedCollectionsByChild[childId] ?? [],
        syncRevision: state.children.find((item) => item.id === childId)?.syncRevision ?? 0,
        syncedAt: state.syncByChild[childId]?.lastSyncedAt ?? null,
      });
      await get().syncChild(childId);
      return { ok: true, entry: optimistic };
    }
    const entry = await requireRepo().addChildCrateEntry(childId, draft);
    set((s) => ({ crateByChild: { ...s.crateByChild, [childId]: [...(s.crateByChild[childId] ?? []), entry] } }));
    return { ok: true, entry };
  },

  async addChildReflection(childId, input) {
    if (isSupabaseConfigured()) {
      const reflection: Reflection = { ...input, id: newId('refl'), createdAt: new Date().toISOString() };
      const mutationId = newId('mut');
      const cache = await getSyncCache();
      await cache.enqueue({ id: mutationId, childId, kind: 'add-reflection', payload: input, attempts: 0, createdAt: reflection.createdAt, lastError: null });
      set((s) => ({ reflectionsByChild: { ...s.reflectionsByChild, [childId]: [...(s.reflectionsByChild[childId] ?? []), reflection] } }));
      const state = get();
      await cache.saveSnapshot({
        childId,
        assignments: state.assignmentsByChild[childId] ?? [],
        crate: state.crateByChild[childId] ?? [],
        reflections: state.reflectionsByChild[childId] ?? [],
        sharedMusicCollections: state.sharedCollectionsByChild[childId] ?? [],
        syncRevision: state.children.find((item) => item.id === childId)?.syncRevision ?? 0,
        syncedAt: state.syncByChild[childId]?.lastSyncedAt ?? null,
      });
      await get().syncChild(childId);
      return reflection;
    }
    const reflection = await requireRepo().addChildReflection(childId, input);
    set((s) => ({
      reflectionsByChild: { ...s.reflectionsByChild, [childId]: [...(s.reflectionsByChild[childId] ?? []), reflection] },
    }));
    return reflection;
  },

  async shareMusicCollection(input) {
    if (!isSupabaseConfigured()) throw new Error('Sharing a collection requires the connected backend.');
    const saved = await (await getBackend()).saveSharedMusicCollection(input);
    set((s) => ({
      sharedCollectionsByChild: {
        ...s.sharedCollectionsByChild,
        [input.childId]: [
          ...(s.sharedCollectionsByChild[input.childId] ?? []).filter((item) => item.id !== saved.id),
          saved,
        ],
      },
    }));
    return saved;
  },

  async unshareMusicCollection(childId, collectionId) {
    if (!isSupabaseConfigured()) throw new Error('Sharing a collection requires the connected backend.');
    const existing = (get().sharedCollectionsByChild[childId] ?? []).find((item) => item.id === collectionId);
    if (!existing) return;
    await (await getBackend()).unshareMusicCollection(childId, collectionId, existing.revision);
    set((s) => ({
      sharedCollectionsByChild: {
        ...s.sharedCollectionsByChild,
        [childId]: (s.sharedCollectionsByChild[childId] ?? []).filter((item) => item.id !== collectionId),
      },
    }));
  },

  async setMusicLibrarySharing(childId, enabled) {
    if (!isSupabaseConfigured()) {
      set((s) => ({
        children: s.children.map((child) => (child.id === childId ? { ...child, shareMusicLibrary: enabled } : child)),
      }));
      return;
    }
    const child = await (await getBackend()).setChildMusicLibrarySharing(childId, enabled);
    set((s) => ({ children: s.children.map((item) => (item.id === childId ? child : item)) }));
  },

  async recordAssignmentProgress(childId, assignmentId, stage) {
    if (!isSupabaseConfigured()) return;
    const cache = await getSyncCache();
    await cache.enqueue({
      id: `progress:${assignmentId}:${stage}`, childId, kind: 'record-progress',
      payload: { assignmentId, stage }, attempts: 0, createdAt: new Date().toISOString(), lastError: null,
    });
    await get().syncChild(childId);
  },

  async exportConnectedFamily() {
    if (!isSupabaseConfigured()) throw new Error('Cloud export requires the connected backend.');
    return (await getBackend()).exportConnectedFamily();
  },

  async unlinkListenerDevice() {
    if (!isSupabaseConfigured()) return;
    await (await getBackend()).unlinkThisDevice();
    await (await import('../services/auth-session')).signOut();
    const childId = get().listenerChildId;
    if (childId) await (await getSyncCache()).clearChild(childId);
    set({ mode: 'revoked', listenerChildId: null, listenerDeviceId: null });
  },

  async deleteConnectedFamily() {
    if (!isSupabaseConfigured()) throw new Error('Cloud deletion requires the connected backend.');
    await (await getBackend()).deleteFamily();
    await (await getSyncCache()).clearAll();
    set({
      mode: 'unconfigured', family: null, myRole: null, caregivers: [], children: [], activeChildId: null,
      assignmentsByChild: {}, crateByChild: {}, reflectionsByChild: {}, sharedCollectionsByChild: {},
      deviceMemberships: [], syncByChild: {},
    });
  },

  async importLocalFamily(childId, payload) {
    if (!isSupabaseConfigured()) throw new Error('Local-family import requires the connected backend.');
    const result = await (await getBackend()).importLocalFamily(childId, `local-family-v1:${childId}`, payload);
    await get().syncChild(childId);
    return result;
  },

  async loadMyPendingInvitations() {
    if (!isSupabaseConfigured()) return [];
    const invitations = await (await getBackend()).myPendingInvitations();
    set({ myPendingInvitations: invitations });
    return invitations;
  },

  async acceptInvitation(r, invitationId) {
    if (!isSupabaseConfigured()) throw new Error('Invitations require the connected backend.');
    repo = r;
    await (await getBackend()).acceptInvitation(invitationId);
    set({ myPendingInvitations: [] });
    // Loads the now-joined family exactly the way a fresh caregiver sign-in would.
    await get().initCaregiver(r, '');
  },

  async inviteCaregiver(email) {
    if (!isSupabaseConfigured()) throw new Error('Invitations require the connected backend.');
    const invitation = await (await getBackend()).inviteCaregiver(email);
    await get().loadFamilyInvitations();
    return invitation;
  },

  async revokeInvitation(invitationId) {
    if (!isSupabaseConfigured()) return;
    await (await getBackend()).revokeInvitation(invitationId);
    await get().loadFamilyInvitations();
  },

  async loadFamilyInvitations() {
    const family = get().family;
    if (!isSupabaseConfigured() || !family) return [];
    const invitations = await (await getBackend()).listFamilyInvitations(family.id);
    set({ familyInvitations: invitations });
    return invitations;
  },

  async refreshCaregivers() {
    if (!isSupabaseConfigured()) return get().caregivers;
    const caregivers = await (await getBackend()).listFamilyCaregivers();
    set({ caregivers });
    return caregivers;
  },

  async removeCaregiver(authUserId) {
    if (!isSupabaseConfigured()) return;
    await (await getBackend()).removeCaregiver(authUserId);
    await get().refreshCaregivers();
  },

  async transferFamilyOwnership(authUserId) {
    if (!isSupabaseConfigured()) return;
    const b = await getBackend();
    await b.transferFamilyOwnership(authUserId);
    const myAuthUserId = await b.getCurrentAuthUserId();
    const caregivers = await get().refreshCaregivers();
    set({ myRole: caregivers.find((c) => c.authUserId === myAuthUserId)?.role ?? null });
  },

  async leaveFamily() {
    if (!isSupabaseConfigured()) return;
    await (await getBackend()).leaveFamily();
    await (await import('../services/auth-session')).signOut();
    set({
      mode: 'unconfigured', family: null, myRole: null, caregivers: [], children: [], activeChildId: null,
      assignmentsByChild: {}, crateByChild: {}, reflectionsByChild: {}, sharedCollectionsByChild: {},
      deviceMemberships: [], syncByChild: {},
    });
  },
}));

export function newConnectedFamilyId(prefix: string): string {
  return newId(prefix);
}
