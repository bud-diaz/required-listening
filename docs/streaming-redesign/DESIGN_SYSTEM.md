# Sound Traffic System 2.0 Audit

The visual reference is `docs/Listening Required App Showcase.png`: six phone screens for Listen,
Explore, Now Playing, Artist, Crate, and Listen & Learn. It establishes art direction, not approved
content, artwork rights, route authority, or provider capability. The written education-first plan
overrides the mockup where its Home emphasizes listening before learning or its lesson omits Read.

## Existing foundation

`src/ui/theme.ts` already defines:

| Token | Current value | Current use |
|---|---:|---|
| Yellow / cream | `#FFD43B` | Brand, briefing, selected controls |
| Ink | `#171717` | Text, borders, dark actions |
| Paper | `#FAFAF5` | Cards and content surfaces |
| Blue | `#285DA8` | Listen stage |
| Orange | `#F59E38` | Notice stage |
| Green | `#26734D` | Talk stage |
| Red | `#C73E38` | Crate stage |
| Asphalt / muted | `#666761` | Secondary text (not yet a dark player canvas) |
| Rule | `#C9C6B8` | Dividers |

Spacing is 4/8/16/24/32/48; geometry uses 2–3 point borders, 4–8 point radii, a 640-point
content maximum, and 48-point minimum touch targets. Typography already supplies uppercase kicker,
display, H1/H2, body, and small styles with system font weights.

Reusable components already include `StageScreen`, `SignHeading`, `SignPanel`, `SignButton`,
`RoadDivider`, `RouteBadge`, `LessonPlacard`, `RecordSign`, `ContextStopSign`, `ApprovalStamp`, and
`CollapsibleSection`, plus keyboard-aware `Screen`, buttons, chips, cards, blocks, notes, and banners.

## Token evolution for Phase 1

Keep existing exported names so current screens do not churn. Add semantic aliases rather than
renaming current colors:

| New semantic token | Initial mapping | Validation |
|---|---|---|
| `surface.brand` | existing yellow | Ink text; AA already recorded in prior handoff. |
| `surface.paper` | existing paper | Ink text. |
| `surface.player` | proposed `#141414` | Paper/yellow text and icon contrast must be tested. |
| `surface.playerRaised` | proposed `#222222` | Test small metadata and disabled controls. |
| `surface.inactive` | rule/concrete family | Never the only disabled cue. |
| `action.primary` | yellow or ink by context | Maintain explicit text/icon label. |
| `status.info/warning/danger` | blue/orange/red family | Safety meaning always includes words/icons. |

The proposed redesign hex values are not automatic replacements. Existing stage colors have known
contrast pairings and should remain until programmatic and native-rendered checks approve a change.
No new font is added without a license, bundled asset, performance review, and Dynamic Type plan.

## Geometry and type

- Base mobile padding 16, section spacing 24, card gap 12, radii 8–12, sign borders 2–3.
- Minimum interactive target remains 48 by 48, exceeding the plan's 44-point floor.
- Square track/release artwork and roughly 2.4:1 editorial banners are allowed only when the source
  asset is licensed. Abstract in-app artwork is the safe default.
- Screen titles target 28–32 points; hero display may use 40+ only when it wraps at 320 points and
  largest supported text size without clipping.
- Never use fixed-height text cards or `numberOfLines` for essential lesson, safety, error, or
  restricted-state copy.

## Component inventory and Phase 1 action

| Existing component | Reuse/extension |
|---|---|
| `StageScreen` | Reuse for all five lesson environments; retain safe areas and status-bar contrast. |
| `SignPanel` | Add semantic loading/error/empty/offline/restricted variants without changing current tones. |
| `SignButton` | Retain API; remove unconditional pressed scale or honor Reduced Motion. |
| `LessonPlacard` | Retain four colored action stages; Read/Briefing remains separately explicit. |
| `RecordSign` / `TrackRow` | Generalize presentation through new music UI wrappers; do not erase version/preview metadata. |
| `ContextStopSign` | Reuse for caregiver context, not for generic errors. |
| `RouteBadge` | Reuse for educational routes; do not use route numbering as catalog identity. |
| `Screen` | Reuse for forms; verify keyboard clearance and safe-area behavior under the new tab shell. |

Create `src/ui/music/` only in Phase 1 with presentational components and a development-only gallery.
The gallery uses fixtures, cannot ship mock playback as real, and must demonstrate:

- default, pressed, focused, selected, disabled, loading, error, empty, offline, and restricted;
- short/long titles, missing artwork, preview-required, explicit, unavailable, and no-provider states;
- 320-point and large-phone widths, largest supported text, RTL-safe layout where practical;
- VoiceOver/TalkBack labels and state, keyboard focus, and Reduce Motion.

## Screen hierarchy from the mockup

1. Listen: Continue Learning/active assignment precedes Continue Listening. Editorial cards follow.
2. Explore: Curriculum/guided listening precedes search, era, genre, and catalog discovery.
3. Now Playing: dark, capability-driven, honest observed state; Listen & Learn stays prominent.
4. Artist: Cultural Context and Required Listening/progress appear before broad catalog depth.
5. Crate: existing educational Crate remains explicit; liked/history/collections are additive.
6. Listen & Learn: Read/Briefing + Listen + Notice + Talk + Crate; preserve all current copy/handlers.

## Artwork and rights

- Current artist monograms are the approved fallback.
- The showcase's portraits, cover art, thumbnails, and collection graphics are not source assets.
- Phase 1 may use checked-in abstract shapes/patterns created for the app, not scraped artist or
  release images.
- Provider artwork may appear only after provider terms, attribution, link-back, caching, and
  lifecycle requirements are implemented and reviewed.

## Accessibility gates

- WCAG AA contrast: 4.5:1 normal text, 3:1 large text and meaningful control boundaries.
- No color-only stage, restriction, explicitness, playback, or progress state.
- Correct heading, button, tab, checkbox, alert, expanded, selected, disabled, and busy semantics.
- Reading/focus order follows the education-first hierarchy; mini-player does not steal focus on
  every state update.
- Reduced Motion removes scale/rotation/animated layout that conveys no essential information.
- Safe areas cover status bar, camera island, home indicator, tab bar, mini-player, and keyboard.
- Test iOS and Android native rendering; web snapshots alone are not release evidence.
