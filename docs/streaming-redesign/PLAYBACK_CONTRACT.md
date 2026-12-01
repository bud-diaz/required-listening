# Playback Contract

This contract defines honest state and ownership before any production audio provider is selected.
It is provider-agnostic and does not authorize audio, artwork, metadata use, or listener browsing.

## Core types

```ts
type PlaybackProviderId = 'external-handoff' | 'mock' | 'apple-music' | 'spotify';

type PlaybackCapabilities = {
  embeddedPlayback: boolean;
  externalPlayback: boolean;
  pause: boolean;
  resume: boolean;
  seek: boolean;
  queue: boolean;
  shuffle: boolean;
  repeat: boolean;
  backgroundPlayback: boolean;
  offlinePlayback: boolean;
  observableProgress: boolean;
  observableCompletion: boolean;
};

type PlaybackContext = {
  identityId: string;
  mode: 'local-family' | 'caregiver' | 'listener';
  childId?: string;
  lane: 'younger' | 'guided' | 'full';
  assignmentId?: string;
  educationalRef?: { collectionId: string; lessonId: string };
};

type ResolvedRecording = {
  providerId: PlaybackProviderId;
  catalogTrackId: string;
  trackVersionId: string;
  providerReference: string;
  display: { title: string; artist: string; artworkUrl?: string };
  resolvedAt: string;
};
```

`trackVersionId` is required. Clean edits, explicit recordings, instrumentals, live recordings,
remasters, videos, and similarly named songs are not interchangeable.

## State machine

```text
idle
  -> resolving
  -> preview-required | authorization-required | subscription-required | unavailable | error
  -> buffering
  -> playing <-> paused
  -> completed | stopped | error

resolving -> external-handoff-launched
```

Every state carries a monotonically increasing session revision so stale provider callbacks cannot
overwrite a newer session. `external-handoff-launched` is not playing, paused, or completed. It has
no elapsed time, duration, queue advancement, or listening-history event unless a future authorized
provider reports those facts.

## Provider interface

```ts
interface PlaybackProvider {
  readonly id: PlaybackProviderId;
  getCapabilities(): Promise<PlaybackCapabilities>;
  authorize(signal: AbortSignal): Promise<PlaybackResult<void>>;
  resolveTrack(trackVersionId: string, signal: AbortSignal): Promise<PlaybackResult<ResolvedRecording>>;
  play(recording: ResolvedRecording, signal: AbortSignal): Promise<PlaybackResult<void>>;
  pause(): Promise<PlaybackResult<void>>;
  resume(): Promise<PlaybackResult<void>>;
  seek(positionMs: number): Promise<PlaybackResult<void>>;
  stop(): Promise<PlaybackResult<void>>;
  subscribe(listener: (event: ProviderPlaybackEvent) => void): () => void;
  disconnect(): Promise<void>;
}

type PlaybackResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: PlaybackFailure; retryable: boolean };
```

Typed failures include unsupported, cancelled, not-authorized, subscription-required,
provider-app-missing, no-network, unavailable-in-market, version-mismatch, preview-required,
eligibility-changed, interrupted, provider-disconnected, and unknown. Unsupported controls remain
visible only when useful and explain the limitation; they never silently no-op.

## Eligibility contract

Before resolve, before play, and before each automatic advance, all applicable checks must pass:

1. editorial item is seeded/installed and approved;
2. current lane allows the lesson and exact TrackVersion;
3. role/mode permits browsing or the active/completed assignment authorizes the item;
4. core briefing and lesson gates remain satisfied where the action comes from learning;
5. connected membership is active and child/assignment match;
6. destination/provider reference is exact and still approved;
7. unverified versions stop at `preview-required`; prior search confirmation is never remembered;
8. app/content/provider versions and market/subscription capabilities remain valid.

Eligibility returns structured reasons for UI and audit; it does not silently remove the first queue
item or substitute a different recording.

## Queue contract

- The playback store owns one queue for one active identity/context and provider session.
- Queue items pin catalog ID, TrackVersion ID, educational reference, and eligibility snapshot
  revision. They do not embed mutable curriculum copy.
- Queue insertion runs the same eligibility checks as browsing and direct links.
- Automatic advance re-resolves/revalidates the next exact version. A preview, authorization,
  restriction, missing pack, or revoked assignment blocks advance and surfaces the reason.
- Role/profile/provider switch cancels stale resolution, clears unauthorized entries, and stops
  controlled audio where supported.
- Shuffle/repeat are disabled unless the provider supports them and the resulting order remains
  eligible. Listener mode has no unrestricted autoplay by default.

## Observability and history

- Position, duration, playing, paused, and completion enter state only from provider events.
- Local timers may animate between recent observed positions but must be labeled internally as an
  estimate, snap to provider truth, and never create completion/history.
- A handoff attempt may be recorded only as an operational event if privacy policy allows; it is
  not a listen.
- Educational `explored` remains a manual family action and is not derived from playback completion.
- Listening history records only provider-observed events meeting a documented threshold. The
  threshold and retention are owner decisions before Phase 6.

## Session lifecycle

- Serialize mutations. A new play cancels the prior resolve/play through `AbortController` and
  increments the revision.
- On background/foreground, follow provider lifecycle requirements and re-fetch authoritative state.
- Audio interruption, route change, app switch, account expiry, and provider disconnect produce
  explicit states; no automatic resume without provider/user policy.
- Credentials/tokens live in provider-approved secure storage, never ordinary SQLite, analytics,
  errors, or server audit payloads.
- Sign-out/revocation clears tokens, queue, session metadata, callbacks, and controlled playback.

## Adapter rules

| Adapter | Production | Truth contract |
|---|---:|---|
| External handoff | Yes | May report launch success/failure only. |
| Mock | No | Deterministic virtual time; conspicuous DEVELOPMENT MOCK label; test fixtures only. |
| Apple Music | Not approved | Capabilities come from the implemented SDK and subscription state, not this plan. |
| Spotify | Blocked pending policy approval | Remote-control state only if policy/child/commercial review and written approval permit it. |

## Logging and privacy

Allowed operational fields: provider ID, categorical state/failure, app/platform version, timestamp,
and opaque session ID. Do not log access tokens, provider user IDs unless strictly necessary and
disclosed, search text, child nickname, reflections, Crate text, pairing data, or raw provider errors
that may contain credentials. Any server history requires its own retention/export/delete policy.
