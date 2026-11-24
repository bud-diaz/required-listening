import { describe, expect, it } from 'vitest';
import {
  activeAssignmentFor,
  approveAndAddAssignment,
  completeAssignment,
  completedAssignmentsFor,
  DestinationPolicy,
  evaluateEligibility,
  type LessonAssignment,
  queuedAssignmentsFor,
  reconcileActiveAssignment,
  reopenAssignment,
  reorderQueuedAssignment,
  resolveListenerAssignmentAccess,
  skipAssignment,
  withdrawAssignment,
  type EligibilityContext,
} from '../src/domain/assignments';

describe('DestinationPolicy exact recording safety', () => {
  it('accepts canonical recording URLs for every supported provider', () => {
    const urls = [
      ['spotify', 'https://open.spotify.com/track/abc123'],
      ['apple-music', 'https://music.apple.com/us/album/example/123?i=456'],
      ['youtube-music', 'https://music.youtube.com/watch?v=abc123'],
      ['youtube', 'https://www.youtube.com/watch?v=abc123'],
    ] as const;
    for (const [provider, url] of urls) {
      expect(DestinationPolicy.safeParse({
        kind: 'approved-exact', provider, url, trackLabel: 'Track (clean)',
        approvedAt: new Date().toISOString(), approvedBy: 'caregiver',
      }).success).toBe(true);
    }
  });

  it('rejects search pages, mismatched provider hosts, custom schemes, and unrelated hosts', () => {
    const urls = [
      ['spotify', 'https://open.spotify.com/search/example'],
      ['youtube', 'https://www.youtube.com/results?search_query=example'],
      ['spotify', 'https://music.apple.com/us/album/example/123?i=456'],
      ['spotify', 'spotify://track/abc123'],
      ['youtube', 'https://example.com/watch?v=abc123'],
    ] as const;
    for (const [provider, url] of urls) {
      expect(DestinationPolicy.safeParse({
        kind: 'approved-exact', provider, url, trackLabel: 'Track',
        approvedAt: new Date().toISOString(), approvedBy: 'caregiver',
      }).success).toBe(false);
    }
  });
});

const ELIGIBLE: EligibilityContext = {
  contentExists: true,
  editorialApproved: true,
  withdrawn: false,
  laneAllows: true,
  contentNotesAcknowledged: true,
  appVersionCompatible: true,
};

const CHILD = 'child_1';

function draft(id: string, overrides: Partial<Parameters<typeof approveAndAddAssignment>[1]> = {}) {
  return {
    id,
    childId: CHILD,
    collectionId: 'core-v1',
    lessonId: `lesson-${id}`,
    contentVersion: 'v1',
    destinationPolicy: { kind: 'listen-together' as const },
    approvedBy: 'caregiver_1',
    ...overrides,
  };
}

function queueOf(...ids: string[]): LessonAssignment[] {
  return ids.reduce<LessonAssignment[]>((acc, id) => approveAndAddAssignment(acc, draft(id)), []);
}

const eligibleResolver = () => ELIGIBLE;

describe('evaluateEligibility', () => {
  it('passes when every check is satisfied', () => {
    expect(evaluateEligibility(ELIGIBLE)).toEqual({ eligible: true });
  });

  const cases: [keyof EligibilityContext, boolean, string][] = [
    ['contentExists', false, 'content-missing'],
    ['withdrawn', true, 'content-withdrawn'],
    ['editorialApproved', false, 'editorial-not-approved'],
    ['laneAllows', false, 'lane-mismatch'],
    ['contentNotesAcknowledged', false, 'content-notes-unacknowledged'],
    ['appVersionCompatible', false, 'app-version-incompatible'],
  ];
  for (const [field, value, reason] of cases) {
    it(`reports "${reason}" when ${field} fails`, () => {
      expect(evaluateEligibility({ ...ELIGIBLE, [field]: value })).toEqual({ eligible: false, reason });
    });
  }
});

describe('approveAndAddAssignment', () => {
  it('appends to the end of that childs queued positions, starting at 0', () => {
    const assignments = queueOf('a', 'b', 'c');
    expect(queuedAssignmentsFor(assignments, CHILD).map((a) => a.id)).toEqual(['a', 'b', 'c']);
    expect(queuedAssignmentsFor(assignments, CHILD).map((a) => a.queuePosition)).toEqual([0, 1, 2]);
  });

  it('does not affect another childs queue', () => {
    const assignments = approveAndAddAssignment(queueOf('a'), draft('b', { childId: 'child_2' }));
    expect(queuedAssignmentsFor(assignments, CHILD)).toHaveLength(1);
    expect(queuedAssignmentsFor(assignments, 'child_2')).toHaveLength(1);
  });
});

describe('reconcileActiveAssignment — auto-release off/on', () => {
  it('does nothing with auto-release off and a non-empty queue', () => {
    const assignments = queueOf('a', 'b');
    const result = reconcileActiveAssignment(assignments, false, eligibleResolver);
    expect(result.activated).toBeNull();
    expect(activeAssignmentFor(result.assignments, CHILD)).toBeNull();
  });

  it('does nothing with auto-release off and an empty queue', () => {
    const result = reconcileActiveAssignment([], false, eligibleResolver);
    expect(result.activated).toBeNull();
    expect(result.assignments).toEqual([]);
  });

  it('does nothing with auto-release on and an empty queue', () => {
    const result = reconcileActiveAssignment([], true, eligibleResolver);
    expect(result.activated).toBeNull();
    expect(result.blockReason).toBeNull();
  });

  it('activates the first queued item with auto-release on and one item queued', () => {
    const result = reconcileActiveAssignment(queueOf('a'), true, eligibleResolver);
    expect(result.activated?.id).toBe('a');
    expect(result.activated?.releaseReason).toBe('automatic');
    expect(activeAssignmentFor(result.assignments, CHILD)?.id).toBe('a');
  });

  it('activates only the first of many queued items, by stable position', () => {
    const result = reconcileActiveAssignment(queueOf('a', 'b', 'c'), true, eligibleResolver);
    expect(result.activated?.id).toBe('a');
    expect(queuedAssignmentsFor(result.assignments, CHILD).map((a) => a.id)).toEqual(['b', 'c']);
  });

  it('does nothing when an active lesson already exists, even with auto-release on', () => {
    const afterFirst = reconcileActiveAssignment(queueOf('a', 'b'), true, eligibleResolver).assignments;
    const result = reconcileActiveAssignment(afterFirst, true, eligibleResolver);
    expect(result.activated).toBeNull();
    expect(activeAssignmentFor(result.assignments, CHILD)?.id).toBe('a');
    expect(queuedAssignmentsFor(result.assignments, CHILD).map((a) => a.id)).toEqual(['b']);
  });

  it('toggling on with no active lesson releases the first queued item immediately', () => {
    const assignments = queueOf('a');
    const result = reconcileActiveAssignment(assignments, true, eligibleResolver);
    expect(result.activated?.id).toBe('a');
  });

  it('turning auto-release off never removes an existing active lesson', () => {
    const activated = reconcileActiveAssignment(queueOf('a', 'b'), true, eligibleResolver).assignments;
    const result = reconcileActiveAssignment(activated, false, eligibleResolver);
    expect(activeAssignmentFor(result.assignments, CHILD)?.id).toBe('a');
    expect(result.activated).toBeNull();
  });
});

describe('reconcileActiveAssignment — ineligibility', () => {
  it('blocks and does not activate when the first item is ineligible', () => {
    const assignments = queueOf('a', 'b');
    const result = reconcileActiveAssignment(assignments, true, () => ({ ...ELIGIBLE, laneAllows: false }));
    expect(result.activated).toBeNull();
    expect(result.blockReason).toBe('lane-mismatch');
    expect(activeAssignmentFor(result.assignments, CHILD)).toBeNull();
    const blocked = queuedAssignmentsFor(result.assignments, CHILD).find((a) => a.id === 'a');
    expect(blocked?.blockReason).toBe('lane-mismatch');
  });

  it('never skips ahead to a later eligible item when the first is blocked', () => {
    const assignments = queueOf('a', 'b');
    const resolver = (assignment: LessonAssignment) =>
      assignment.id === 'a' ? { ...ELIGIBLE, withdrawn: true } : ELIGIBLE;
    const result = reconcileActiveAssignment(assignments, true, resolver);
    expect(result.activated).toBeNull();
    expect(activeAssignmentFor(result.assignments, CHILD)).toBeNull();
    expect(queuedAssignmentsFor(result.assignments, CHILD).map((a) => a.id)).toEqual(['a', 'b']);
  });

  it('explicit Release now surfaces the same block reason instead of forcing activation', () => {
    const assignments = queueOf('a');
    const result = reconcileActiveAssignment(assignments, false, () => ({ ...ELIGIBLE, appVersionCompatible: false }), {
      explicitReleaseNow: true,
    });
    expect(result.activated).toBeNull();
    expect(result.blockReason).toBe('app-version-incompatible');
  });
});

describe('reconcileActiveAssignment — manual Release now', () => {
  it('releases the first queued item even with auto-release off when explicitly requested', () => {
    const result = reconcileActiveAssignment(queueOf('a'), false, eligibleResolver, { explicitReleaseNow: true });
    expect(result.activated?.id).toBe('a');
    expect(result.activated?.releaseReason).toBe('manual');
  });
});

describe('reconcileActiveAssignment — idempotency / concurrency', () => {
  it('calling reconcile twice in a row only activates once', () => {
    const once = reconcileActiveAssignment(queueOf('a', 'b'), true, eligibleResolver);
    const twice = reconcileActiveAssignment(once.assignments, true, eligibleResolver);
    expect(twice.activated).toBeNull();
    expect(activeAssignmentFor(twice.assignments, CHILD)?.id).toBe('a');
    expect(queuedAssignmentsFor(twice.assignments, CHILD).map((a) => a.id)).toEqual(['b']);
  });

  it('simulates two simultaneous manual releases: only the first produces an activation', () => {
    const assignments = queueOf('a');
    const first = reconcileActiveAssignment(assignments, false, eligibleResolver, { explicitReleaseNow: true });
    const second = reconcileActiveAssignment(first.assignments, false, eligibleResolver, { explicitReleaseNow: true });
    expect(first.activated?.id).toBe('a');
    expect(second.activated).toBeNull();
    expect(activeAssignmentFor(second.assignments, CHILD)?.id).toBe('a');
  });
});

describe('completeAssignment', () => {
  it('completes the active assignment and clears active', () => {
    const activated = reconcileActiveAssignment(queueOf('a'), true, eligibleResolver).assignments;
    const result = completeAssignment(activated, 'a', 'mut_1', new Set());
    expect(result.completed?.state).toBe('completed');
    expect(activeAssignmentFor(result.assignments, CHILD)).toBeNull();
    expect(completedAssignmentsFor(result.assignments, CHILD).map((a) => a.id)).toEqual(['a']);
  });

  it('does nothing for a non-active assignment', () => {
    const assignments = queueOf('a');
    const result = completeAssignment(assignments, 'a', 'mut_1', new Set());
    expect(result.completed).toBeNull();
    expect(result.assignments).toEqual(assignments);
  });

  it('is idempotent for a repeated clientMutationId (double tap / offline replay)', () => {
    const activated = reconcileActiveAssignment(queueOf('a'), true, eligibleResolver).assignments;
    const first = completeAssignment(activated, 'a', 'mut_1', new Set());
    const seen = new Set(['mut_1']);
    const second = completeAssignment(first.assignments, 'a', 'mut_1', seen);
    expect(second.completed).toBeNull();
    expect(second.assignments).toEqual(first.assignments);
  });

  it('simulates two racing devices completing the same assignment: second request is a no-op', () => {
    const activated = reconcileActiveAssignment(queueOf('a'), true, eligibleResolver).assignments;
    const deviceA = completeAssignment(activated, 'a', 'mut_device_a', new Set());
    const deviceB = completeAssignment(deviceA.assignments, 'a', 'mut_device_b', new Set(['mut_device_a']));
    expect(deviceA.completed?.id).toBe('a');
    expect(deviceB.completed).toBeNull();
    expect(completedAssignmentsFor(deviceB.assignments, CHILD)).toHaveLength(1);
  });

  it('completing offline then syncing can trigger exactly one auto-release', () => {
    const activated = reconcileActiveAssignment(queueOf('a', 'b'), true, eligibleResolver).assignments;
    const completed = completeAssignment(activated, 'a', 'mut_offline_1', new Set()).assignments;
    const reconciled = reconcileActiveAssignment(completed, true, eligibleResolver);
    expect(reconciled.activated?.id).toBe('b');
  });
});

describe('skip / withdraw / reopen never create two active assignments', () => {
  it('skip removes a queued item without touching others', () => {
    const assignments = skipAssignment(queueOf('a', 'b'), 'a');
    expect(queuedAssignmentsFor(assignments, CHILD).map((a) => a.id)).toEqual(['b']);
    expect(assignments.find((a) => a.id === 'a')?.state).toBe('skipped');
  });

  it('skipping the active lesson frees the slot for the next reconcile call', () => {
    const activated = reconcileActiveAssignment(queueOf('a', 'b'), true, eligibleResolver).assignments;
    const skipped = skipAssignment(activated, 'a');
    expect(activeAssignmentFor(skipped, CHILD)).toBeNull();
    const reconciled = reconcileActiveAssignment(skipped, true, eligibleResolver);
    expect(reconciled.activated?.id).toBe('b');
  });

  it('withdraw behaves like skip but records a distinct terminal state', () => {
    const assignments = withdrawAssignment(queueOf('a'), 'a');
    expect(assignments[0].state).toBe('withdrawn');
  });

  it('reopening a completed lesson with no active lesson succeeds', () => {
    const activated = reconcileActiveAssignment(queueOf('a'), true, eligibleResolver).assignments;
    const completed = completeAssignment(activated, 'a', 'mut_1', new Set()).assignments;
    const { assignments, reopened } = reopenAssignment(completed, 'a');
    expect(reopened).toBe(true);
    expect(activeAssignmentFor(assignments, CHILD)?.id).toBe('a');
  });

  it('reopening a completed lesson while another is active requires an explicit replace', () => {
    const activatedA = reconcileActiveAssignment(queueOf('a'), true, eligibleResolver).assignments;
    const completedA = completeAssignment(activatedA, 'a', 'mut_1', new Set()).assignments;
    const withB = approveAndAddAssignment(completedA, draft('b'));
    const activatedB = reconcileActiveAssignment(withB, true, eligibleResolver).assignments;

    const refused = reopenAssignment(activatedB, 'a');
    expect(refused.reopened).toBe(false);
    expect(activeAssignmentFor(refused.assignments, CHILD)?.id).toBe('b');

    const replaced = reopenAssignment(activatedB, 'a', { replaceActive: true });
    expect(replaced.reopened).toBe(true);
    expect(activeAssignmentFor(replaced.assignments, CHILD)?.id).toBe('a');
    const bumped = replaced.assignments.find((item) => item.id === 'b');
    expect(bumped?.state).toBe('queued');
  });

  it('a lane change that invalidates the queued item blocks without creating a second active row', () => {
    const activated = reconcileActiveAssignment(queueOf('a', 'b'), true, eligibleResolver).assignments;
    const completed = completeAssignment(activated, 'a', 'mut_1', new Set()).assignments;
    const laneChanged = reconcileActiveAssignment(completed, true, () => ({ ...ELIGIBLE, laneAllows: false }));
    expect(laneChanged.activated).toBeNull();
    expect(activeAssignmentFor(laneChanged.assignments, CHILD)).toBeNull();
    expect(laneChanged.assignments.filter((a) => a.state === 'active')).toHaveLength(0);
  });
});

describe('reorderQueuedAssignment', () => {
  it('swaps two queued items and renumbers positions contiguously', () => {
    const assignments = reorderQueuedAssignment(queueOf('a', 'b', 'c'), CHILD, 'b', -1);
    expect(queuedAssignmentsFor(assignments, CHILD).map((a) => a.id)).toEqual(['b', 'a', 'c']);
  });

  it('is a no-op past either end of the queue', () => {
    const assignments = queueOf('a', 'b');
    expect(reorderQueuedAssignment(assignments, CHILD, 'a', -1)).toEqual(assignments);
    expect(reorderQueuedAssignment(assignments, CHILD, 'b', 1)).toEqual(assignments);
  });

  it('never moves or renumbers the active assignment', () => {
    const activated = reconcileActiveAssignment(queueOf('a', 'b', 'c'), true, eligibleResolver).assignments;
    const reordered = reorderQueuedAssignment(activated, CHILD, 'c', -1);
    const active = activeAssignmentFor(reordered, CHILD);
    expect(active?.id).toBe('a');
    expect(active?.queuePosition).toBe(0);
  });
});

describe('resolveListenerAssignmentAccess — direct/notification link guard', () => {
  it('allows reading the active assignment', () => {
    const activated = reconcileActiveAssignment(queueOf('a'), true, eligibleResolver).assignments;
    const result = resolveListenerAssignmentAccess(activated, CHILD, 'a');
    expect(result.ok).toBe(true);
  });

  it('allows reading a completed assignment', () => {
    const activated = reconcileActiveAssignment(queueOf('a'), true, eligibleResolver).assignments;
    const completed = completeAssignment(activated, 'a', 'mut_1', new Set()).assignments;
    expect(resolveListenerAssignmentAccess(completed, CHILD, 'a').ok).toBe(true);
  });

  it('refuses a queued assignment', () => {
    const result = resolveListenerAssignmentAccess(queueOf('a'), CHILD, 'a');
    expect(result).toEqual({ ok: false, reason: 'not-visible' });
  });

  it('refuses a skipped assignment', () => {
    const result = resolveListenerAssignmentAccess(skipAssignment(queueOf('a'), 'a'), CHILD, 'a');
    expect(result).toEqual({ ok: false, reason: 'not-visible' });
  });

  it('refuses a withdrawn assignment', () => {
    const result = resolveListenerAssignmentAccess(withdrawAssignment(queueOf('a'), 'a'), CHILD, 'a');
    expect(result).toEqual({ ok: false, reason: 'not-visible' });
  });

  it('refuses an assignment belonging to another child', () => {
    const activated = reconcileActiveAssignment(queueOf('a'), true, eligibleResolver).assignments;
    const result = resolveListenerAssignmentAccess(activated, 'child_2', 'a');
    expect(result).toEqual({ ok: false, reason: 'wrong-child' });
  });

  it('refuses an unknown assignment id', () => {
    const result = resolveListenerAssignmentAccess(queueOf('a'), CHILD, 'does-not-exist');
    expect(result).toEqual({ ok: false, reason: 'not-found' });
  });
});

describe('content/pack updates', () => {
  it('a pinned assignment whose content version no longer exists blocks instead of silently dropping', () => {
    const assignments = queueOf('a');
    const result = reconcileActiveAssignment(assignments, true, () => ({ ...ELIGIBLE, contentExists: false }));
    expect(result.activated).toBeNull();
    expect(result.blockReason).toBe('content-missing');
    expect(queuedAssignmentsFor(result.assignments, CHILD)).toHaveLength(1);
  });
});
