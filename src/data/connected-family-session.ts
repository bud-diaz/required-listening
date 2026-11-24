import { InMemoryConnectedFamilyRepository, type ConnectedFamilyRepository } from './ConnectedFamilyRepository';

/**
 * Phase 1 has no backend, so one in-memory repository instance stands in for the server for the
 * life of the app process. Caregiver and listener route shells share it so a single device can
 * demo both roles (see the plan's "Build caregiver queue/device mock screens" Phase 1 task).
 * Phase 2 replaces this with a Supabase-backed implementation behind the same interface.
 */
let instance: ConnectedFamilyRepository | null = null;

export function getConnectedFamilyRepository(): ConnectedFamilyRepository {
  if (!instance) instance = new InMemoryConnectedFamilyRepository();
  return instance;
}
