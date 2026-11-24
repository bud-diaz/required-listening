import {
  approveAndAddAssignment,
  completeAssignment as completeAssignmentPure,
  type CompleteAssignmentResult,
  type LessonAssignment,
  type NewAssignmentDraft,
  type ReconcileOptions,
  reconcileActiveAssignment,
  type ReconcileResult,
  reopenAssignment as reopenAssignmentPure,
  type ReopenResult,
  reorderQueuedAssignment,
  type ResolveEligibilityContext,
  skipAssignment as skipAssignmentPure,
  withdrawAssignment as withdrawAssignmentPure,
} from '../domain/assignments';
import {
  approvePairingChallenge as approvePairingChallengePure,
  cancelPairingChallenge as cancelPairingChallengePure,
  type ChildProfile,
  claimPairingChallenge as claimPairingChallengePure,
  type ClaimPairingChallengeResult,
  createChildProfile,
  createPairingChallenge as createPairingChallengePure,
  DEFAULT_FEATURE_FLAGS,
  type DeviceMembership,
  type Family,
  type FeatureFlags,
  type PairingChallenge,
  rejectPairingChallenge as rejectPairingChallengePure,
  revokeDeviceMembership,
} from '../domain/connected-family';
import { createCrateEntry, newId, type CrateEntry, type CrateEntryDraft, type Reflection } from '../domain/crate';

/**
 * Child-scoped, caregiver-managed family data: the opposite end of the stack from
 * `FamilyRepository` (one local, account-free family). Phase 1 ships only this in-memory
 * implementation; Phase 2 adds a Supabase-backed implementation behind the same interface.
 */
export interface ConnectedFamilyRepository {
  getFeatureFlags(): Promise<FeatureFlags>;

  createFamily(createdBy: string): Promise<Family>;
  getFamily(familyId: string): Promise<Family | null>;

  listChildren(familyId: string): Promise<ChildProfile[]>;
  getChild(childId: string): Promise<ChildProfile | null>;
  createChild(
    draft: Pick<ChildProfile, 'familyId' | 'nickname' | 'avatar' | 'lane' | 'providers'>
  ): Promise<ChildProfile>;
  setAutoRelease(childId: string, autoReleaseNext: boolean): Promise<ChildProfile>;

  listDeviceMemberships(familyId: string): Promise<DeviceMembership[]>;
  revokeDevice(membershipId: string): Promise<void>;

  createPairingChallenge(childId: string): Promise<PairingChallenge>;
  getPairingChallenge(challengeId: string): Promise<PairingChallenge | null>;
  claimPairingChallenge(challengeId: string, code: string, deviceId: string): Promise<ClaimPairingChallengeResult>;
  /** Creates the active device membership once the caregiver explicitly approves. */
  approvePairingChallenge(challengeId: string, deviceLabel: string): Promise<DeviceMembership | null>;
  rejectPairingChallenge(challengeId: string): Promise<void>;
  cancelPairingChallenge(challengeId: string): Promise<void>;

  listAssignments(childId: string): Promise<LessonAssignment[]>;
  approveAndAdd(draft: Omit<NewAssignmentDraft, 'id'>): Promise<LessonAssignment[]>;
  reorderAssignment(childId: string, assignmentId: string, direction: -1 | 1): Promise<LessonAssignment[]>;
  /** Runs `reconcile_active_assignment` for this child. Pass `explicitReleaseNow` for manual release. */
  reconcile(
    childId: string,
    resolveContext: ResolveEligibilityContext,
    options?: ReconcileOptions
  ): Promise<ReconcileResult>;
  completeAssignment(assignmentId: string, clientMutationId: string): Promise<CompleteAssignmentResult>;
  skipAssignment(assignmentId: string): Promise<LessonAssignment[]>;
  withdrawAssignment(assignmentId: string): Promise<LessonAssignment[]>;
  reopenAssignment(assignmentId: string, options?: { replaceActive?: boolean }): Promise<ReopenResult>;

  listChildCrate(childId: string): Promise<CrateEntry[]>;
  addChildCrateEntry(childId: string, draft: CrateEntryDraft): Promise<CrateEntry>;
  listChildReflections(childId: string): Promise<Reflection[]>;
  addChildReflection(childId: string, input: Omit<Reflection, 'id' | 'createdAt'>): Promise<Reflection>;
}

/**
 * In-memory fixture implementation for Phase 1: caregiver/listener UI and the auto-release
 * reconciliation loop run against this with no network and no real child data. State is lost on
 * reload by design — there is nothing durable to leak.
 */
export class InMemoryConnectedFamilyRepository implements ConnectedFamilyRepository {
  private families = new Map<string, Family>();
  private children = new Map<string, ChildProfile>();
  private deviceMemberships = new Map<string, DeviceMembership>();
  private pairingChallenges = new Map<string, PairingChallenge>();
  private assignments: LessonAssignment[] = [];
  private crate = new Map<string, CrateEntry[]>();
  private reflections = new Map<string, Reflection[]>();
  private mutationReceipts = new Set<string>();
  private featureFlags: FeatureFlags = { ...DEFAULT_FEATURE_FLAGS };

  async getFeatureFlags(): Promise<FeatureFlags> {
    return this.featureFlags;
  }

  async createFamily(createdBy: string): Promise<Family> {
    const family: Family = {
      id: newId('family'),
      createdBy,
      createdAt: new Date().toISOString(),
      deletedAt: null,
    };
    this.families.set(family.id, family);
    return family;
  }

  async getFamily(familyId: string): Promise<Family | null> {
    return this.families.get(familyId) ?? null;
  }

  async listChildren(familyId: string): Promise<ChildProfile[]> {
    return [...this.children.values()].filter((child) => child.familyId === familyId);
  }

  async getChild(childId: string): Promise<ChildProfile | null> {
    return this.children.get(childId) ?? null;
  }

  async createChild(
    draft: Pick<ChildProfile, 'familyId' | 'nickname' | 'avatar' | 'lane' | 'providers'>
  ): Promise<ChildProfile> {
    const child = createChildProfile(draft, newId('child'));
    this.children.set(child.id, child);
    return child;
  }

  async setAutoRelease(childId: string, autoReleaseNext: boolean): Promise<ChildProfile> {
    const child = this.children.get(childId);
    if (!child) throw new Error(`Unknown child ${childId}`);
    const updated: ChildProfile = { ...child, autoReleaseNext, syncRevision: child.syncRevision + 1 };
    this.children.set(childId, updated);
    return updated;
  }

  async listDeviceMemberships(familyId: string): Promise<DeviceMembership[]> {
    return [...this.deviceMemberships.values()].filter((m) => m.familyId === familyId);
  }

  async revokeDevice(membershipId: string): Promise<void> {
    const membership = this.deviceMemberships.get(membershipId);
    if (!membership) return;
    const [revoked] = revokeDeviceMembership([membership], membershipId);
    this.deviceMemberships.set(membershipId, revoked);
  }

  async createPairingChallenge(childId: string): Promise<PairingChallenge> {
    const challenge = createPairingChallengePure(childId, newId('pair'));
    this.pairingChallenges.set(challenge.id, challenge);
    return challenge;
  }

  async getPairingChallenge(challengeId: string): Promise<PairingChallenge | null> {
    return this.pairingChallenges.get(challengeId) ?? null;
  }

  async claimPairingChallenge(
    challengeId: string,
    code: string,
    deviceId: string
  ): Promise<ClaimPairingChallengeResult> {
    const challenge = this.pairingChallenges.get(challengeId);
    if (!challenge) throw new Error(`Unknown pairing challenge ${challengeId}`);
    const result = claimPairingChallengePure(challenge, code, deviceId);
    this.pairingChallenges.set(challengeId, result.challenge);
    return result;
  }

  async approvePairingChallenge(challengeId: string, deviceLabel: string): Promise<DeviceMembership | null> {
    const challenge = this.pairingChallenges.get(challengeId);
    if (!challenge) return null;
    const approved = approvePairingChallengePure(challenge);
    if (!approved || !approved.claimedByDeviceId) return null;
    this.pairingChallenges.set(challengeId, approved);
    const child = this.children.get(approved.childId);
    if (!child) return null;
    const membership: DeviceMembership = {
      id: approved.claimedByDeviceId,
      authUserId: approved.claimedByDeviceId,
      familyId: child.familyId,
      childId: child.id,
      deviceLabel,
      status: 'active',
      lastSeenAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      revokedAt: null,
    };
    this.deviceMemberships.set(membership.id, membership);
    return membership;
  }

  async rejectPairingChallenge(challengeId: string): Promise<void> {
    const challenge = this.pairingChallenges.get(challengeId);
    if (!challenge) return;
    this.pairingChallenges.set(challengeId, rejectPairingChallengePure(challenge));
  }

  async cancelPairingChallenge(challengeId: string): Promise<void> {
    const challenge = this.pairingChallenges.get(challengeId);
    if (!challenge) return;
    this.pairingChallenges.set(challengeId, cancelPairingChallengePure(challenge));
  }

  async listAssignments(childId: string): Promise<LessonAssignment[]> {
    return this.assignments.filter((a) => a.childId === childId);
  }

  async approveAndAdd(draft: Omit<NewAssignmentDraft, 'id'>): Promise<LessonAssignment[]> {
    this.assignments = approveAndAddAssignment(this.assignments, { ...draft, id: newId('assign') });
    return this.listAssignments(draft.childId);
  }

  async reorderAssignment(childId: string, assignmentId: string, direction: -1 | 1): Promise<LessonAssignment[]> {
    this.assignments = reorderQueuedAssignment(this.assignments, childId, assignmentId, direction);
    return this.listAssignments(childId);
  }

  async reconcile(
    childId: string,
    resolveContext: ResolveEligibilityContext,
    options?: ReconcileOptions
  ): Promise<ReconcileResult> {
    const child = this.children.get(childId);
    if (!child) throw new Error(`Unknown child ${childId}`);
    const result = reconcileActiveAssignment(this.assignments, child.autoReleaseNext, resolveContext, options);
    this.assignments = this.assignments.map(
      (a) => result.assignments.find((updated) => updated.id === a.id) ?? a
    );
    return { ...result, assignments: await this.listAssignments(childId) };
  }

  async completeAssignment(assignmentId: string, clientMutationId: string): Promise<CompleteAssignmentResult> {
    const result = completeAssignmentPure(this.assignments, assignmentId, clientMutationId, this.mutationReceipts);
    this.mutationReceipts.add(clientMutationId);
    this.assignments = result.assignments;
    return result;
  }

  async skipAssignment(assignmentId: string): Promise<LessonAssignment[]> {
    this.assignments = skipAssignmentPure(this.assignments, assignmentId);
    return [...this.assignments];
  }

  async withdrawAssignment(assignmentId: string): Promise<LessonAssignment[]> {
    this.assignments = withdrawAssignmentPure(this.assignments, assignmentId);
    return [...this.assignments];
  }

  async reopenAssignment(assignmentId: string, options?: { replaceActive?: boolean }): Promise<ReopenResult> {
    const result = reopenAssignmentPure(this.assignments, assignmentId, options);
    this.assignments = result.assignments;
    return result;
  }

  async listChildCrate(childId: string): Promise<CrateEntry[]> {
    return this.crate.get(childId) ?? [];
  }

  async addChildCrateEntry(childId: string, draft: CrateEntryDraft): Promise<CrateEntry> {
    const entry = createCrateEntry(draft);
    this.crate.set(childId, [...(this.crate.get(childId) ?? []), entry]);
    return entry;
  }

  async listChildReflections(childId: string): Promise<Reflection[]> {
    return this.reflections.get(childId) ?? [];
  }

  async addChildReflection(childId: string, input: Omit<Reflection, 'id' | 'createdAt'>): Promise<Reflection> {
    const reflection: Reflection = { ...input, id: newId('refl'), createdAt: new Date().toISOString() };
    this.reflections.set(childId, [...(this.reflections.get(childId) ?? []), reflection]);
    return reflection;
  }
}
