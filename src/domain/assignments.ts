import { z } from 'zod';
import { isAllowedExactDestination, PROVIDERS } from '../lib/links';

/**
 * Per-child lesson assignment state machine and auto-release selector
 * (docs/CONNECTED_FAMILIES_PLAN.md, "Assignment and auto-release model").
 *
 * These are pure functions operating on plain arrays so they can run identically inside Phase 1's
 * in-memory fixture repository and, unmodified, as the body of Phase 2's Postgres
 * `reconcile_active_assignment`/`complete_assignment` transactions. Every function here returns a
 * new array; callers own persistence and locking.
 */

export const ASSIGNMENT_STATES = ['queued', 'active', 'completed', 'skipped', 'withdrawn'] as const;
export const AssignmentState = z.enum(ASSIGNMENT_STATES);
export type AssignmentState = z.infer<typeof AssignmentState>;

/**
 * Exactly one of two shapes: an approved exact destination, or "listen together" (no link). A
 * search-result URL is never a valid destination — see the plan's "Provider and content safety".
 */
export const DestinationPolicy = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('approved-exact'),
      provider: z.enum(PROVIDERS),
      url: z.string().url(),
      trackLabel: z.string().min(1),
      approvedAt: z.string(),
      approvedBy: z.string().min(1),
    })
    .strict(),
  z.object({ kind: z.literal('listen-together') }).strict(),
]).superRefine((policy, ctx) => {
  if (policy.kind !== 'approved-exact') return;
  if (!isAllowedExactDestination(policy.url, policy.provider)) {
    ctx.addIssue({ code: 'custom', message: 'Exact destinations must identify one recording on the approved provider host' });
  }
});
export type DestinationPolicy = z.infer<typeof DestinationPolicy>;

export const RELEASE_REASONS = ['manual', 'automatic'] as const;
export const ReleaseReason = z.enum(RELEASE_REASONS);
export type ReleaseReason = z.infer<typeof ReleaseReason>;

export const LessonAssignment = z
  .object({
    id: z.string().min(1),
    childId: z.string().min(1),
    collectionId: z.string().min(1),
    lessonId: z.string().min(1),
    /** Pinned content version this assignment was approved against. */
    contentVersion: z.string().min(1),
    /** Stable sort key among this child's `queued` assignments. Not unique across all states. */
    queuePosition: z.number().int(),
    state: AssignmentState,
    destinationPolicy: DestinationPolicy,
    contentNoteAcknowledgedAt: z.string().nullable(),
    approvedAt: z.string().nullable(),
    approvedBy: z.string().nullable(),
    releasedAt: z.string().nullable(),
    releaseReason: ReleaseReason.nullable(),
    completedAt: z.string().nullable(),
    /** Caregiver-visible reason the first queue item couldn't activate. Cleared once eligible. */
    blockReason: z.string().nullable(),
    /** Incremented on every transition; used for stale-write detection, never for ordering. */
    revision: z.number().int().min(0),
  })
  .strict();
export type LessonAssignment = z.infer<typeof LessonAssignment>;

export type NewAssignmentDraft = {
  id: string;
  childId: string;
  collectionId: string;
  lessonId: string;
  contentVersion: string;
  destinationPolicy: DestinationPolicy;
  approvedBy: string;
};

/** Caregiver's "Approve & add": appends to the end of that child's queue. */
export function approveAndAddAssignment(
  assignments: readonly LessonAssignment[],
  draft: NewAssignmentDraft,
  now = new Date()
): LessonAssignment[] {
  const queued = assignments.filter((a) => a.childId === draft.childId && a.state === 'queued');
  const nextPosition = queued.length === 0 ? 0 : Math.max(...queued.map((a) => a.queuePosition)) + 1;
  const created = LessonAssignment.parse({
    id: draft.id,
    childId: draft.childId,
    collectionId: draft.collectionId,
    lessonId: draft.lessonId,
    contentVersion: draft.contentVersion,
    queuePosition: nextPosition,
    state: 'queued',
    destinationPolicy: draft.destinationPolicy,
    contentNoteAcknowledgedAt: now.toISOString(),
    approvedAt: now.toISOString(),
    approvedBy: draft.approvedBy,
    releasedAt: null,
    releaseReason: null,
    completedAt: null,
    blockReason: null,
    revision: 0,
  });
  return [...assignments, created];
}

/** Reorders within `queued` only. Never touches the active lesson's position. */
export function reorderQueuedAssignment(
  assignments: readonly LessonAssignment[],
  childId: string,
  assignmentId: string,
  direction: -1 | 1
): LessonAssignment[] {
  const queued = assignments
    .filter((a) => a.childId === childId && a.state === 'queued')
    .sort((a, b) => a.queuePosition - b.queuePosition);
  const index = queued.findIndex((a) => a.id === assignmentId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= queued.length) return [...assignments];
  const reordered = [...queued];
  [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
  const positions = new Map(reordered.map((a, i) => [a.id, i]));
  return assignments.map((a) =>
    positions.has(a.id) ? { ...a, queuePosition: positions.get(a.id)!, revision: a.revision + 1 } : a
  );
}

/** Removed from the child's path. Does not touch other assignments or any active lesson. */
export function skipAssignment(assignments: readonly LessonAssignment[], assignmentId: string): LessonAssignment[] {
  return assignments.map((a) =>
    a.id === assignmentId && (a.state === 'queued' || a.state === 'active')
      ? { ...a, state: 'skipped', blockReason: null, revision: a.revision + 1 }
      : a
  );
}

/** Blocked by a revoked approval or withdrawn content. Distinct from a caregiver's deliberate skip. */
export function withdrawAssignment(assignments: readonly LessonAssignment[], assignmentId: string): LessonAssignment[] {
  return assignments.map((a) =>
    a.id === assignmentId && (a.state === 'queued' || a.state === 'active')
      ? { ...a, state: 'withdrawn', blockReason: null, revision: a.revision + 1 }
      : a
  );
}

export type ReopenResult = { assignments: LessonAssignment[]; reopened: boolean };

/**
 * Reopens a completed lesson. If another lesson is currently active, this requires an explicit
 * `replaceActive` choice; the displaced lesson returns to the front of the queue rather than being
 * lost, so no reflection/crate/approval history is erased (plan invariant #9).
 */
export function reopenAssignment(
  assignments: readonly LessonAssignment[],
  assignmentId: string,
  options: { replaceActive?: boolean } = {},
  now = new Date()
): ReopenResult {
  const target = assignments.find((a) => a.id === assignmentId);
  if (!target || target.state !== 'completed') {
    return { assignments: [...assignments], reopened: false };
  }
  const existingActive = assignments.find((a) => a.state === 'active' && a.childId === target.childId);
  if (existingActive && !options.replaceActive) {
    return { assignments: [...assignments], reopened: false };
  }
  const updated = assignments.map((a): LessonAssignment => {
    if (a.id === target.id) {
      return {
        ...a,
        state: 'active',
        completedAt: null,
        releasedAt: now.toISOString(),
        releaseReason: 'manual',
        blockReason: null,
        revision: a.revision + 1,
      };
    }
    if (existingActive && a.id === existingActive.id) {
      return {
        ...a,
        state: 'queued',
        queuePosition: -1,
        releasedAt: null,
        releaseReason: null,
        revision: a.revision + 1,
      };
    }
    return a;
  });
  return { assignments: updated, reopened: true };
}

/** What `reconcileActiveAssignment` needs to know about one assignment's underlying content. */
export type EligibilityContext = {
  contentExists: boolean;
  editorialApproved: boolean;
  withdrawn: boolean;
  laneAllows: boolean;
  contentNotesAcknowledged: boolean;
  appVersionCompatible: boolean;
};

export type EligibilityResult = { eligible: true } | { eligible: false; reason: string };

/**
 * The plan's five eligibility checks. The sixth ("Listen-stage policy is explicit") is enforced by
 * `DestinationPolicy`'s schema shape, not here — a parsed assignment can't fail to have one.
 */
export function evaluateEligibility(context: EligibilityContext): EligibilityResult {
  if (!context.contentExists) return { eligible: false, reason: 'content-missing' };
  if (context.withdrawn) return { eligible: false, reason: 'content-withdrawn' };
  if (!context.editorialApproved) return { eligible: false, reason: 'editorial-not-approved' };
  if (!context.laneAllows) return { eligible: false, reason: 'lane-mismatch' };
  if (!context.contentNotesAcknowledged) return { eligible: false, reason: 'content-notes-unacknowledged' };
  if (!context.appVersionCompatible) return { eligible: false, reason: 'app-version-incompatible' };
  return { eligible: true };
}

export type ResolveEligibilityContext = (assignment: LessonAssignment) => EligibilityContext;

export type ReconcileOptions = {
  /** Bypasses the `autoReleaseNext` gate once, for the caregiver's manual "Release now". */
  explicitReleaseNow?: boolean;
};

export type ReconcileResult = {
  assignments: LessonAssignment[];
  /** The assignment that just transitioned queued → active, if any. */
  activated: LessonAssignment | null;
  /** Set when the queue is non-empty but its first item couldn't activate. Never skips ahead. */
  blockReason: string | null;
};

/**
 * Mirrors the plan's `reconcile_active_assignment(child_id)` transaction body exactly, minus the
 * row lock (the caller is responsible for calling this against a consistent, serialized view of
 * one child's assignments — Phase 2's Postgres function provides that; Phase 1's fixture
 * repository provides it by running everything on one in-memory array per call).
 */
export function reconcileActiveAssignment(
  assignments: readonly LessonAssignment[],
  autoReleaseNext: boolean,
  resolveContext: ResolveEligibilityContext,
  options: ReconcileOptions = {},
  now = new Date()
): ReconcileResult {
  const unchanged = { assignments: [...assignments], activated: null, blockReason: null };

  if (assignments.some((a) => a.state === 'active')) return unchanged;
  if (!autoReleaseNext && !options.explicitReleaseNow) return unchanged;

  const queued = assignments
    .filter((a) => a.state === 'queued')
    .sort((a, b) => a.queuePosition - b.queuePosition);
  const first = queued[0];
  if (!first) return unchanged;

  const result = evaluateEligibility(resolveContext(first));
  if (!result.eligible) {
    const assignmentsWithBlock = assignments.map((a) =>
      a.id === first.id && a.blockReason !== result.reason
        ? { ...a, blockReason: result.reason, revision: a.revision + 1 }
        : a
    );
    return { assignments: assignmentsWithBlock, activated: null, blockReason: result.reason };
  }

  const releaseReason: ReleaseReason = options.explicitReleaseNow ? 'manual' : 'automatic';
  const activated: LessonAssignment = {
    ...first,
    state: 'active',
    releasedAt: now.toISOString(),
    releaseReason,
    blockReason: null,
    revision: first.revision + 1,
  };
  const assignmentsWithActive = assignments.map((a) => (a.id === first.id ? activated : a));
  return { assignments: assignmentsWithActive, activated, blockReason: null };
}

export type CompleteAssignmentResult = {
  assignments: LessonAssignment[];
  /** Null if this `clientMutationId` was already applied, or the target wasn't active. */
  completed: LessonAssignment | null;
};

/**
 * Mirrors `complete_assignment(assignment_id, client_mutation_id)`. `seenMutationIds` stands in for
 * Phase 2's `mutation_receipts` table: a repeated ID is treated as the same operation and produces
 * no further state change, so a double tap, offline replay, or two racing devices complete the
 * lesson at most once.
 */
export function completeAssignment(
  assignments: readonly LessonAssignment[],
  assignmentId: string,
  clientMutationId: string,
  seenMutationIds: ReadonlySet<string>,
  now = new Date()
): CompleteAssignmentResult {
  if (seenMutationIds.has(clientMutationId)) {
    return { assignments: [...assignments], completed: null };
  }
  const target = assignments.find((a) => a.id === assignmentId);
  if (!target || target.state !== 'active') {
    return { assignments: [...assignments], completed: null };
  }
  const completed: LessonAssignment = {
    ...target,
    state: 'completed',
    completedAt: now.toISOString(),
    revision: target.revision + 1,
  };
  return { assignments: assignments.map((a) => (a.id === target.id ? completed : a)), completed };
}

export function activeAssignmentFor(assignments: readonly LessonAssignment[], childId: string): LessonAssignment | null {
  return assignments.find((a) => a.childId === childId && a.state === 'active') ?? null;
}

export function completedAssignmentsFor(assignments: readonly LessonAssignment[], childId: string): LessonAssignment[] {
  return assignments
    .filter((a) => a.childId === childId && a.state === 'completed')
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
}

export function queuedAssignmentsFor(assignments: readonly LessonAssignment[], childId: string): LessonAssignment[] {
  return assignments
    .filter((a) => a.childId === childId && a.state === 'queued')
    .sort((a, b) => a.queuePosition - b.queuePosition);
}

export type AssignmentAccessResult =
  | { ok: true; assignment: LessonAssignment }
  | { ok: false; reason: 'not-found' | 'wrong-child' | 'not-visible' };

/**
 * Guards a listener direct/notification link (plan: "a direct or notification link must fetch the
 * assignment, verify that it belongs to the device's child, and confirm that its state is `active`
 * or `completed` before rendering"). A real build also needs server-side RLS for this — this
 * function is the client-side UX guard half of that, not a substitute for it.
 */
export function resolveListenerAssignmentAccess(
  assignments: readonly LessonAssignment[],
  childId: string,
  assignmentId: string
): AssignmentAccessResult {
  const assignment = assignments.find((a) => a.id === assignmentId);
  if (!assignment) return { ok: false, reason: 'not-found' };
  if (assignment.childId !== childId) return { ok: false, reason: 'wrong-child' };
  if (assignment.state !== 'active' && assignment.state !== 'completed') {
    return { ok: false, reason: 'not-visible' };
  }
  return { ok: true, assignment };
}
