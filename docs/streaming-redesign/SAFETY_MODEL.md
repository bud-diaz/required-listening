# Safety, Permissions, and Trust Model

## Product posture

Listening Required is caregiver-led family education. Music availability does not convert a child
listener identity into an unrestricted streaming account. Local account-free learning remains
complete; no ads, public profiles, messages, public feed, behavioral targeting, or engagement streaks
are introduced.

## Actors and authority

| Actor | Authority |
|---|---|
| Local family user | Uses caregiver-selected lane/providers and all approved local content; no cloud account required. |
| Connected owner | Caregiver powers plus invite/remove/transfer/delete family. |
| Connected caregiver | Equal daily authority over each child: lane/providers, approvals, queue, release, devices, child data. |
| Connected listener | One bound child's active/completed assignments and Crate only. No catalog/pack/settings/provider control. |
| App client | UX checks and caches; never server authorization. |
| Supabase | Membership/RLS/RPC authority for connected data. |
| Music provider | Authority for account, subscription, exact recording availability, and observable playback. |

## Eligibility checkpoints

The same structured decision is applied at browse result, deep link, profile, save, queue insertion,
resolution, play, and automatic advance:

- seeded/installed and editorially approved;
- current lane and content context allow it;
- current role/profile/child may access it;
- core briefing or assignment state permits the educational route;
- exact TrackVersion/destination is known where playback requires it;
- unverified result stops for fresh caregiver preview;
- connected membership, pinned content version, provider, market, app version, and feature flags are
  current.

Unknown is blocked with an explanation. An unavailable track does not make the lesson unavailable.

## Provider and recording safety

- Current local flow opens changing provider search results and repeats the preview warning every
  time. It never stores approval or claims the chosen result was clean.
- Connected listeners receive either an exact caregiver-approved destination or listen-together.
- A future adapter resolves and verifies the exact TrackVersion before audio. Clean, explicit,
  instrumental, live, remaster, video, and cover versions remain distinct.
- Automatic advance halts on preview-required, unavailable, unauthorized, or mismatched versions.
- External handoff cannot be stopped by the app after launch; explain that limitation and do not
  fabricate transport state.

## Threats and mitigations

| Threat | Required mitigation/test |
|---|---|
| Listener deep-links into unrestricted catalog/player | Root guard plus destination eligibility; server child-scoped RLS; direct-link tests. |
| Stale queue continues after lane/role/revocation/pack change | Revalidate and cancel resolution; stop controlled audio; clear unauthorized queue; sync/foreground tests. |
| Wrong recording matched by title | Stable TrackVersion and provider reference; collision fixtures; no fuzzy substitution at play time. |
| Prior preview treated as permanent | No saved preview approval for changing search results; warning on every handoff; block auto-advance. |
| Fabricated progress/history | Provider events only; handoff launch is not a listen; educational explored remains manual. |
| Cross-family/sibling reads or writes | Dedicated RLS/grants/RPCs and adversarial SQL tests for every new shared table. |
| Replay/race creates duplicate history/queue mutations | Client mutation IDs, receipts, row locks/revisions, one session owner. |
| Tokens leak into SQLite/logs | Provider-approved secure storage; categorical logs; sign-out/revoke deletion tests. |
| Artwork/metadata exceeds rights | Owned abstract assets/monograms until provider/licensor terms, attribution and caching rules are implemented. |
| Child-targeted provider policy violation | Provider feasibility and written approval before integration; Spotify currently blocked. |
| Offline revoked device continues | Last authorized cache is clearly stale; next sync revokes and clears access; explain non-instant offline limitation. |

## Data minimization

- Keep nickname/avatar; no exact birth date or child email.
- Provider identity and tokens are not copied to family profiles unless strictly required and
  disclosed. Never expose caregiver provider credentials to listener devices.
- Listening history is off until purpose, observation threshold, visibility, retention, export,
  deletion, and provider-term compatibility are approved.
- Operational logs use categorical outcomes, not child names, track/search text, reflections, Crate
  text, destination URLs, pairing codes, or tokens.

## Permission inventory

| Permission/capability | Current trigger | Rule |
|---|---|---|
| Camera | Listener explicitly chooses Scan QR | Manual code remains available; no background capture. |
| Notifications | After first explored lesson for local reminders | Local only, separately toggleable; remote disabled. |
| SecureStore | Supabase auth session on native | Credentials only; bounded chunks; clear all chunks on sign-out/revoke. |
| Network | Supabase, pack catalog/download, provider handoff | Local learning works offline; failures honest/retryable. |
| Universal/custom links | Pairing and app navigation | Reauthorize destination; payload is not authority. |
| Media/background audio | Not currently requested | Add only with approved provider, specific copy/config, and physical tests. |

## Safety invariants for the redesign

1. Education remains available without audio, network, or provider subscription.
2. No UI label says Played/Completed from an external handoff.
3. No unrestricted listener autoplay or catalog access by default.
4. Every queue/profile/search path enforces the same role, lane, review, and version policy.
5. Crate, reflection, progress, assignment, export, deletion, and family isolation semantics survive.
6. Provider/API kill switch can remove integration without breaking learning or external fallback.
7. Production infrastructure, policy disclosures, and native permissions match actual shipped behavior.

## Release review gates

Qualified privacy/store and provider terms review; rights/byline/seller decisions; physical iOS and
Android testing; VoiceOver/TalkBack and Dynamic Type; provider account/subscription/expiry/region
cases; offline revocation and deletion; cross-family SQL; and existing Connected Families pilot/
backup/link-association gates all remain mandatory.
