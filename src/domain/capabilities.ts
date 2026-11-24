import type { DestinationPolicy } from './assignments';

/**
 * What a lesson-flow screen is allowed to do, independent of which store/repository backs it.
 * `LessonFlow` takes this as a prop so content components never need their own role/network
 * checks (docs/CONNECTED_FAMILIES_PLAN.md: "Never place networking, auth, or role checks inside
 * content components").
 */
export type LessonCapabilities = {
  /** Opening a provider search/link for an eligible track. */
  canOpenProviderDestination: boolean;
  /** Browsing outside this one lesson: other routes, Lesson Packs, Lesson Plan, catalog. */
  canBrowseCatalog: boolean;
};

/** Local family mode and the caregiver's own device: unrestricted, matching today's behavior. */
export const FULL_LESSON_CAPABILITIES: LessonCapabilities = {
  canOpenProviderDestination: true,
  canBrowseCatalog: true,
};

/**
 * Listener mode for one assignment. A search-result URL is never a valid destination (plan:
 * "Provider and content safety"), so only an `approved-exact` destination may open a provider;
 * otherwise the Listen stage says to listen together with a grown-up.
 */
export function listenerCapabilitiesFor(destinationPolicy: DestinationPolicy): LessonCapabilities {
  return {
    canOpenProviderDestination: destinationPolicy.kind === 'approved-exact',
    canBrowseCatalog: false,
  };
}
