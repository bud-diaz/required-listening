import type { Track } from '../content/schemas';
import { searchQueryFor } from '../lib/links';
import { ProviderSearchSheet } from './ProviderSearchSheet';

/**
 * Outbound confirmation before leaving the app. It names the provider, says
 * it's a search (not a verified version), and repeats any caregiver note.
 */
export function ProviderSheet({ track, onClose }: { track: Track | null; onClose: () => void }) {
  const guidance = track?.requiresCaregiverPreview
    ? 'Parent preview required. This opens search results, not a verified version. Results can change. Preview the exact result before playing.'
    : track?.cleanVersionStatus === 'explicit'
      ? 'This opens search results, not a verified version. The main version has explicit content, so preview the exact result before playing.'
      : 'This opens search results, not a guaranteed recording. Confirm the exact result before playing.';

  return (
    <ProviderSearchSheet
      request={track ? {
        query: searchQueryFor(track),
        heading: `Search for “${track.title}” — ${track.artist}`,
        guidance,
        caregiverNote: track.caregiverNote,
      } : null}
      onClose={onClose}
    />
  );
}
