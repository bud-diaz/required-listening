# Provider Feasibility

Review date: 2026-11-30. Provider policies and SDKs are volatile; re-check official documentation
immediately before implementation and legal/store review. This is a technical feasibility record,
not legal advice or provider approval.

## Existing production behavior

`src/lib/links.ts` supports allowlisted HTTPS searches on Spotify, Apple Music, YouTube Music, and
YouTube. `ProviderSheet` repeats preview guidance before every launch and never reports playback.
Connected listener assignments are stricter: `DestinationPolicy` accepts an exact Spotify track,
Apple Music song/album URL with a song identifier, or YouTube/YouTube Music watch URL—or
`listen-together`. Search URLs are never exact destinations.

This external handoff requires no provider login in Listening Required and remains the production
fallback. It cannot support a real mini-player, seek, completion, queue, or listening history.

## Candidate matrix

| Candidate | Technical shape | Current finding | Status |
|---|---|---|---|
| External handoff | Expo Linking to existing allowlisted search/exact URL | Cross-platform, existing, honest launch result only | Approved fallback |
| Deterministic mock | JS adapter and virtual clock | Useful for shell/tests; must never imply production playback | Development only |
| Apple Music / MusicKit | Native Apple framework; Apple also offers Android and web SDKs | Can search catalog/control playback and check subscription; needs user permission, developer token/media identifier, provider terms, and native implementation | Feasible candidate, not approved |
| Spotify App Remote | Native iOS/Android SDK controls the installed Spotify app and observes player state | Requires app registration, redirect URI, user authorization, installed/logged-in Spotify app; Android SDK is labeled beta | Technically possible but policy-blocked for this product |
| YouTube / YouTube Music | Current app uses external search/watch URLs only | No integrated native playback/terms review has been completed | External only |
| Local/hosted audio | App-owned player and files | No recording rights, ingestion, storage, DRM, or family-use contract | Deferred/blocked |

## Apple Music findings

Official Apple MusicKit materials state that MusicKit is available on Apple platforms, Android, and
the web, can access catalog/library content and control playback, and can check whether the user has
an active subscription. Apple-platform access requires the user's permission and an
`NSAppleMusicUsageDescription`; service communication requires a media identifier/private key and
signed developer tokens.

Implementation implications:

- Expo SDK 58 has no existing MusicKit dependency in this repository. Use CNG with a reviewed Expo
  Module/config plugin or an SDK-compatible library; do not commit hand-edited `ios/`/`android/`.
- Developer private keys cannot ship in the app. Token minting/rotation needs a secure server design.
- Authorization, subscription absence/trial, catalog market, exact TrackVersion, artwork/attribution,
  background/lock-screen controls, and Android parity require physical-device verification.
- Apple terms restrict downloading/modifying MusicKit content and use of artwork/metadata separately
  from permitted music playback/library functions. Product monetization and educational screen
  synchronization need qualified review against the current agreement.

Primary references:

- https://developer.apple.com/musickit/
- https://developer.apple.com/documentation/musickit
- https://developer.apple.com/support/downloads/terms/apple-developer-program/Apple-Developer-Program-License-Agreement-English.pdf

## Spotify findings and blocker

Spotify's iOS and Android App Remote SDKs control the installed Spotify app and can publish player
state. Official guides require app registration, redirect URIs, authorization, and the Spotify app.
The Developer Policy says music streaming through the Platform is for Premium subscribers, while the
current iOS getting-started page also describes shuffle behavior for Free users; that documentation
nuance must be resolved with Spotify for the exact implementation. The Android SDK is marked beta.

The decisive issue is policy, not API availability. Spotify's Developer Policy effective 2025-05-15
states that developers must not build products targeted to children and must block Spotify Platform
use when they know or suspect specific users are children. It also restricts commercial streaming
applications, requires content/brand attribution, and limits use of metadata/artwork. Listening
Required explicitly includes child/listener profiles and family learning, so integrated Spotify
control is **blocked** unless Spotify and qualified counsel approve a design that complies with the
actual audience, account ownership, marketing, and business model. An in-app age toggle is not an
assumed solution.

Primary references:

- https://developer.spotify.com/policy
- https://developer.spotify.com/documentation/ios
- https://developer.spotify.com/documentation/android
- https://developer.spotify.com/documentation/ios/getting-started
- https://developer.spotify.com/documentation/android/tutorials/getting-started

## Permission and configuration impact

| Capability | Current | Potential integrated provider change |
|---|---|---|
| Camera | Runtime request only for optional pairing QR | No provider reason to broaden it. |
| Notifications | Local lesson reminders; remote disabled | Playback must not silently enable push. |
| Secure storage | Chunked Supabase session | Provider tokens need separate keys/lifecycle and deletion. |
| URL schemes/links | App scheme and family universal link | Provider auth callback scheme/queries and app registration. |
| Media permission | None | MusicKit usage description and runtime authorization. |
| Background audio | None declared | Add only for an approved provider and demonstrated behavior. |
| Android services/queries | Current Expo modules only | Provider app discovery/remote service may require a config plugin. |
| Server credentials | Supabase anon client only | Apple developer-token signer or other confidential provider exchange. |

Every native/config change requires a fresh development build; Expo Go is insufficient.

## Required feasibility spike before provider selection

1. Owner fixes the audience/marketing and business model in writing.
2. Qualified review covers child/family usage, commercial terms, metadata/artwork attribution,
   educational synchronization, privacy, and app-store disclosures.
3. Provider confirms the intended use if terms are ambiguous; retain written approval.
4. Build an isolated native spike with no production curriculum data and no shipped credentials.
5. Verify iOS and Android: authorization, app/subscription absent, exact recording resolution,
   progress truth, interruption, background/foreground, region availability, token expiry,
   disconnect, deletion, and provider-account switch.
6. Document capabilities actually observed. Unsupported controls remain absent/disabled.
7. Owner approves one provider or explicitly accepts external-only release.

## Decision

No production provider is selected in Phase 0. Apple Music is the leading technical candidate but
still needs terms, monetization, token-service, native, and family-policy approval. Spotify integrated
playback is blocked by the current child-targeting policy conflict. External handoff remains safe and
functional; hosted/local audio and offline downloads remain out of scope.

## Phase 8 decision — closed 2026-11-30

The owner explicitly accepted an external-only release rather than pursuing an embedded SDK: "the
player's play button should be an external hyperlink to the user's preferred streaming platform."
Audience/marketing posture stays the plan's default (caregiver-led family education; listener access
stays assignment-only). The business model is **Free** — no subscription, no in-app purchase, no ads,
no paid tier gating any feature.

This resolves Phase 8 through the plan's own built-in exit clause ("If no provider is approved, record
the block and retain external handoff") rather than through an isolated native spike: no Apple
MusicKit, Spotify App Remote, or other native playback SDK is approved or implemented. External
handoff — the same allowlisted-search `Linking`/`window.open` mechanism already in production since
before this redesign — remains the only playback path, permanently, not as a placeholder pending a
later decision.

One small feature was added to make "the user's preferred streaming platform" concrete: `Settings`
gained an optional `preferredProvider` (one of the family's already-turned-on services, or null to
keep asking each time). `ProviderSearchSheet` now opens that service directly with one "Continue to
{service}" action when a preference is set, with a "Use a different service" fallback revealing the
full picker — collapsing the choice to one tap without removing the mandatory preview/caregiver-note
warning shown before every launch, and without changing `isAllowedUrl`/`isAllowedExactDestination` or
any other safety boundary. Turning off a service in Music Services clears it as the preferred choice
rather than silently keeping a stale preference.

No native build, config plugin, developer credential, background-audio capability, or permission was
added. The "Permission and configuration impact" and candidate matrix above remain accurate references
if a future owner revisits embedded playback; this decision does not foreclose that, it simply isn't
what's being built now.
