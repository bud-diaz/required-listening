# Native iOS redesign implementation report

Date: 2026-12-01
Branch: `feat/native-ios-streaming-redesign`
Starting commit: `3f8d84597f20928d05136b881a47151b7fefff89`
Remote comparison at start: `HEAD...origin/feat/native-ios-streaming-redesign = 0 0`

## Scope

The standalone app in `native/ListeningRequired/` was rebuilt against
`docs/listening-required-native-design-spec.md` and the supplied six-screen reference. The Expo
application, generated native directories, Supabase, curriculum sources, provider contracts, bundle
identifier, and signing configuration were not changed.

The reference was copied to `docs/design/listening-required-reference.png` for comparison evidence
and is not an app resource.

## Screenshot evidence status

No native before or after screenshots could be captured in this environment. Before implementation,
the registered Mac at `10.0.0.141` returned `No route to host`; after implementation it returned the
same error. `xtool devices` found no connected iPhone in either capture attempt. Linux xtool can
compile and sign an iPhoneOS app but cannot run an iOS Simulator or render SwiftUI views.

No mock, generated, browser, or composited image was substituted for native evidence. Visual
acceptance therefore remains open even though the implementation and iOS builds are complete. When
a Mac or iPhone is available, capture ordinary app/simulator output at these paths:

- `before/home-390x844.png` (requires the starting commit or the preserved prior IPA)
- `after/home-390x844.png`
- `after/browse-390x844.png`
- `after/collection-390x844.png`
- `after/session-listen-390x844.png`
- `after/session-notice-390x844.png`
- `after/my-crate-390x844.png`

Also capture 320, 375, and 430 pt widths; iPad; largest Dynamic Type; dark system appearance;
Reduce Motion; warning, unavailable, and empty states; Profile; and Release/Debug Playback Options.

## Per-screen implementation assessment

| Surface | Implemented fidelity work | Native visual sign-off |
|---|---|---|
| Home | Yellow masthead, flush stacked wordmark, asphalt canvas, real featured lesson, right-weighted City sleeve art, yellow CTA, real five-stage continuation, dark row, horizontal collection sleeves | Pending capture |
| Browse | Yellow editorial header, cream rounded body, honest All/Collections/Artists filters, compact search, adaptive two-column cover-first cards, live titles, real counts | Pending capture |
| Collection | Compact yellow back header, full-width stable sleeve banner, asphalt title block, cream ordered rows, honest mapped-lesson CTA | Pending capture |
| Session / Listen | Sleeve-and-vinyl composition, dark editorial hierarchy, real lesson/track copy, visible caregiver warning, Playback Options and explicit acknowledgment actions | Pending capture |
| Focused learning | Five-node dark stepper, yellow active state, cream activity panel, real Read/Notice/Talk copy, honest Add to Crate acknowledgment, safe bottom actions | Pending capture |
| My Crate | Yellow masthead, cream library surface, actual counts, semantic sections for saved music/learning/custom/shared collections, flat rows, outline browse CTA | Pending capture |
| Artist | Compact header, abstract banner, large cream title, immediately visible cultural context, mapped session, real track rows and saved state | Pending capture |
| Playback Options | Dark record-sleeve surface, explicit provider/caregiver status, Release without fabricated transport, Debug-only no-audio transport | Pending capture |
| Grown-up Settings | Yellow/cream shell, preserved lane control, honest local-family/provider capability labels, settings and data route | Pending capture |

## Deliberate deviations from the illustrative reference

- The app preserves five stages — Read, Listen, Notice, Talk, Add to Crate — rather than the
  reference's four.
- Runtime content remains the approved native Al Green/Chief Keef fixture. The reference's Roots of
  Hip-Hop, Soul Foundations, Southern Hip-Hop, Golden Era, R&B Evolution, durations, ages, and
  session counts were not fabricated.
- Notice renders the real prose prompt. It does not display unsupported answer chips, radio answers,
  correctness, grading, or unsaved response state.
- No Apple Music button appears because the native model has no approved provider URL. The UI says
  Playback Options and explains the unavailable exact destination. Release contains no pretend
  transport; Debug labels its deterministic transport `DEBUG PREVIEW — NO AUDIO`.
- Crate rows and filter counts derive from actual liked tracks, saved artists, current learning state,
  custom collections, and the existing family-shared fixture. Fake completed/in-progress history is
  absent.
- The display face uses the licensed system font with compressed width because no licensed Anton
  asset was supplied. It intentionally avoids the old rounded type.
- Artwork uses owned Canvas geometry and subtle stable-seeded grain. The Soul silhouette is generic
  and abstract; no artist portrait or provider artwork is used.
- Standard SwiftUI `TabView` supplies system-safe navigation behavior. Its exact bar metrics can vary
  by iOS version and must be judged in the pending native capture.

## Functional and safety audit

- `AppStore.activeLesson` no longer falls back to the first lesson for an unmatched track.
- Learning entry rechecks lane eligibility and requires a real track-to-lesson mapping.
- All three visible tabs share the existing single `AppStore`; Profile remains reachable from Home
  and My Crate.
- The five-stage order, completion action, likes, saved artists, custom collections, lane control,
  caregiver preview, Release handoff, Debug transport, mini-player, and current presentations remain.
- Search remains lane-filtered. Collection order follows `trackIDs`. Saved/shared state does not grant
  new playback authorization.
- All custom controls use native `Button`/`NavigationLink`, 44 pt minimum targets, explicit labels,
  scalable display type, and decorative-art accessibility hiding.

## Verification

- `git diff --check`: pass.
- Programmatic WCAG contrast checks: deep ink/signal yellow 13.39:1; light ink/asphalt 17.12:1;
  secondary ink/warm paper 7.41:1; inverse muted/asphalt 10.35:1; warning ink/selected tint 7.87:1.
- `APPIMAGE_EXTRACT_AND_RUN=1 xtool dev build --configuration debug --sign --ipa`: pass; signed IPA
  written to ignored `native/ListeningRequired/xtool/ListeningRequired.ipa`.
- `APPIMAGE_EXTRACT_AND_RUN=1 xtool dev build --configuration release --sign --ipa`: pass.
- Exact core sources/tests in a temporary core-only Swift package: 6 tests pass, including the new
  unmatched-track regression.
- Literal repository `swift test`: fails before tests on Linux because the existing package also
  compiles the SwiftUI app target and Linux has no `Combine`. This was reproduced before and after.
- Xcode iOS Simulator build: not run; the Mac is unreachable.
- Native screenshots, VoiceOver, Dynamic Type, Reduce Motion, small/large-device visual comparison,
  and physical provider transition: not run; no simulator or device is reachable.

## Acceptance status

The implementation matches the specified information hierarchy, tokens, components, art direction,
and safety/data rules in source and passes Debug/Release iPhoneOS compilation. It is **not yet
visually accepted** because the required native screenshot matrix and accessibility/device review
could not be executed. Do not treat successful compilation as visual approval.
