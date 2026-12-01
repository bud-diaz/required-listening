import { laneAllows, type Lane } from '../../content';
import type { Review } from '../../content/schemas';

export type CatalogAudience = 'local-family' | 'caregiver' | 'listener';

export type CatalogSourceEligibility = {
  sourceInstalled: boolean;
  developmentOnly: boolean;
  review: Review;
  familyLane: Lane;
  minLane: Lane;
};

export type CatalogEligibilityResult =
  | { eligible: true }
  | { eligible: false; reason: 'source-not-installed' | 'development-only' | 'editorial-not-approved' | 'lane-mismatch' };

export function evaluateCatalogSourceEligibility(context: CatalogSourceEligibility): CatalogEligibilityResult {
  if (!context.sourceInstalled) return { eligible: false, reason: 'source-not-installed' };
  if (context.developmentOnly) return { eligible: false, reason: 'development-only' };
  if (context.review.status !== 'approved') return { eligible: false, reason: 'editorial-not-approved' };
  if (!laneAllows(context.familyLane, context.minLane)) return { eligible: false, reason: 'lane-mismatch' };
  return { eligible: true };
}

export function listenerMayBrowseTrack(
  audience: CatalogAudience,
  educationalContentKeys: readonly string[],
  visibleAssignmentContentKeys: ReadonlySet<string>,
) {
  if (audience !== 'listener') return true;
  return educationalContentKeys.some((key) => visibleAssignmentContentKeys.has(key));
}
