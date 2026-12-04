# Listening Required — native iOS showcase

This directory contains a standalone SwiftUI implementation of the streaming redesign. It is kept
outside Expo's generated `ios/` directory so the existing Expo application and Continuous Native
Generation workflow remain untouched.

## Open and run

1. Copy `ListeningRequired/Core/Networking/Secrets.swift.example` to `Secrets.swift` (gitignored)
   and fill in the Supabase URL/anon key from the repo root `.env` — see that file's header
   comment. The app won't build without it.
2. If `ListeningRequired/Resources/catalog.v1.json` is missing or stale after editing
   `src/content/**`, regenerate it from the repo root: `npm run export:native-catalog`.
3. Open `ListeningRequired.xcodeproj` in Xcode 26 or newer.
4. Select the shared **ListeningRequired** scheme and an iPhone running iOS 17 or newer.
5. Run the app.

The visible shell has four primary destinations — **Home**, **Browse**, **My Crate**, and
**Units** — with Grown-up Settings available from Home and My Crate. Collection, Artist, and
Playback Options retain native navigation and full-screen presentations. The Units tab hosts the
10-unit curriculum (pre-unit acknowledgement gate → lesson flow with mark-explored/next-lesson
gating → per-unit optional final project), seeded from `catalog.v1.json` into SwiftData on first
launch. Grown-up Settings also hosts real account flows: caregiver email-OTP sign-in, device
pairing by code, and a minimal family-team screen — these talk to the same Supabase backend
(`connected_families` schema) the Expo app uses; a paired listener device syncs but has no
curriculum screen, matching Expo. Non-curriculum browsing (Listen/Browse/Crate) also sources from
the same seeded content via `CatalogMapper`, not a separate fixture.

The visual system follows `docs/listening-required-native-design-spec.md`: full yellow mastheads,
cream liner-note surfaces, asphalt playback surfaces, compressed editorial type, and deterministic
record-sleeve artwork drawn with SwiftUI Canvas. Artwork identity uses a stable ID-derived seed, so
the same item keeps the same motif across grid, row, detail, and player contexts. The supplied
reference PNG is comparison evidence only and is not bundled in the app.

## Playback honesty

This target does not host or stream copyrighted audio. Release builds show an external handoff state
and never fabricate transport or listening progress. Debug builds can enter a clearly labeled,
deterministic preview state so the persistent mini-player and transport UI can be exercised.

## Verification

Core catalog, lane, and playback-state tests, plus the curriculum gating logic
(`Core/Curriculum/Progress.swift`), are platform-independent:

```bash
swift test
```

**This currently fails on Linux for a different reason than before the account/sync/curriculum
port landed.** The manifest-level issue (SwiftPM trying to compile the SwiftUI app product
alongside the core test target; stock Linux Swift lacks `Combine`/`SwiftUI`) still applies. On top
of that, `Core/Persistence/*.swift` now uses SwiftData's `@Model`/`@Attribute` macros, and as of
this writing xtool's Linux cross-compilation SDK (via the `OpenAppleMacros` project) only
reimplements `FoundationModelsMacros`/`PreviewsMacros`/`SwiftUIMacros` for Linux hosts —
**`SwiftDataMacros` has no Linux-hosted build yet** (only a macOS `.dylib`), so any file that uses
`@Model` fails to compile here with "plugin for module 'SwiftDataMacros' not found," and that
cascades into every file that touches those model types (`AccountStore`, `SyncEngine`,
`CatalogSeeder`, `CatalogMapper`, the `Screens/Curriculum/*` and `Screens/Account/*` views, etc.).
Track `xtool-org/OpenAppleMacros` for SwiftData support landing.

Until then, verification on Linux is split:
- **Pure logic** (`Core/Models.swift`, `Core/Curriculum/Progress.swift`, and their tests) has zero
  SwiftData dependency and can be copied into a scratch core-only SwiftPM package (per the
  pre-existing Linux fallback below) to actually build *and run* `swift test` — this is the
  reliable signal for the gating rules (pre-unit acknowledgement, mark-explored/next-lesson,
  per-unit final-project unlock).
- **Everything else** (networking, SwiftData models, auth/sync/pairing services, the SwiftUI
  screens) can only be type-checked up to the `SwiftDataMacros` wall on Linux; `xtool dev build`
  still reports real compiler errors for non-SwiftData issues (filter out lines containing
  `SwiftDataMacros`, `could not be found for macro`, `does not conform to protocol
  'PersistentModel'`, `generic parameter ... could not be inferred`, and `cannot infer key path
  type` to see genuine diagnostics). A full, real build — and running the app at all — requires
  Xcode/macOS (or a future xtool release with SwiftData support).

The same sources can be built (modulo the above) and signed as an IPA from Linux with `xtool`:

```bash
APPIMAGE_EXTRACT_AND_RUN=1 xtool dev build --configuration debug --sign --ipa
APPIMAGE_EXTRACT_AND_RUN=1 xtool dev build --configuration release --sign --ipa
```

The `xtool.yml` bundle identifier is `com.requiredlistening.app`, so installing this IPA replaces an
existing development build of Listening Required on the device rather than creating a second icon.

On macOS, validate the iOS target without signing:

```bash
xcodebuild -project ListeningRequired.xcodeproj \
  -scheme ListeningRequired \
  -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO build
```
