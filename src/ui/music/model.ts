export const MUSIC_UI_STATES = ['default', 'loading', 'error', 'empty', 'offline', 'restricted'] as const;

export type MusicUiState = (typeof MUSIC_UI_STATES)[number];
export type MusicStatePanelState = Exclude<MusicUiState, 'default'>;

export const MUSIC_STATE_COPY: Record<
  MusicStatePanelState,
  { title: string; message: string; tone: MusicStatePanelState }
> = {
  loading: {
    title: 'Loading music',
    message: 'Getting the approved music details ready.',
    tone: 'loading',
  },
  error: {
    title: 'Music details unavailable',
    message: 'Something went wrong. Your lesson and saved work are still here.',
    tone: 'error',
  },
  empty: {
    title: 'Nothing here yet',
    message: 'Music will appear here when an approved item is available.',
    tone: 'empty',
  },
  offline: {
    title: 'You are offline',
    message: 'Downloaded lessons still work. Music links need a connection.',
    tone: 'offline',
  },
  restricted: {
    title: 'Grown-up access required',
    message: 'This music action is not available for this listener profile.',
    tone: 'restricted',
  },
};

export const TRACK_AVAILABILITIES = [
  'available',
  'preview-required',
  'explicit',
  'unavailable',
  'no-provider',
] as const;

export type TrackAvailability = (typeof TRACK_AVAILABILITIES)[number];

export const TRACK_AVAILABILITY_COPY: Record<
  TrackAvailability,
  { label: string; hint: string; actionable: boolean }
> = {
  available: {
    label: 'Available',
    hint: 'Opens the approved music action.',
    actionable: true,
  },
  'preview-required': {
    label: 'Parent preview required',
    hint: 'A grown-up must check the exact version before playing.',
    actionable: true,
  },
  explicit: {
    label: 'Explicit version',
    hint: 'This version is marked explicit. Check it before playing.',
    actionable: true,
  },
  unavailable: {
    label: 'Unavailable',
    hint: 'This exact recording is not currently available.',
    actionable: false,
  },
  'no-provider': {
    label: 'No music service selected',
    hint: 'A grown-up can select an approved music service in settings.',
    actionable: false,
  },
};

export function buildTrackAccessibilityLabel({
  title,
  artist,
  metadata,
  availability,
}: {
  title: string;
  artist: string;
  metadata?: string;
  availability: TrackAvailability;
}) {
  return [title, `by ${artist}`, metadata, TRACK_AVAILABILITY_COPY[availability].label]
    .filter(Boolean)
    .join('. ');
}

export const PLAYBACK_PRESENTATION_STATES = [
  'observed-playing',
  'observed-paused',
  'external-handoff',
  'mock',
] as const;

export type PlaybackPresentationState = (typeof PLAYBACK_PRESENTATION_STATES)[number];

export const PLAYBACK_PRESENTATION_COPY: Record<
  PlaybackPresentationState,
  { label: string; actionLabel: string }
> = {
  'observed-playing': { label: 'Playing in this app', actionLabel: 'Open player' },
  'observed-paused': { label: 'Paused in this app', actionLabel: 'Open player' },
  'external-handoff': { label: 'Opened in another music app', actionLabel: 'View handoff status' },
  mock: { label: 'Development mock — no audio session', actionLabel: 'View mock player' },
};

export const PLAYBACK_CONTROL_IDS = ['previous', 'seek-back', 'play-pause', 'seek-forward', 'next'] as const;
export type PlaybackControlId = (typeof PLAYBACK_CONTROL_IDS)[number];
export type PlaybackCapabilities = Record<PlaybackControlId, boolean>;

export function isMusicUiGalleryEnabled(isDevelopment: boolean) {
  return isDevelopment;
}
