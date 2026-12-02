# Listening Required — native iOS showcase

This directory contains a standalone SwiftUI implementation of the streaming redesign. It is kept
outside Expo's generated `ios/` directory so the existing Expo application and Continuous Native
Generation workflow remain untouched.

## Open and run

1. Open `ListeningRequired.xcodeproj` in Xcode 26 or newer.
2. Select the shared **ListeningRequired** scheme and an iPhone running iOS 17 or newer.
3. Run the app. No third-party packages, credentials, or network access are required.

The visible shell has three primary destinations — **Home**, **Browse**, and **My Crate** — with
Grown-up Settings available from Home and My Crate. Collection, Artist, Playback Options, and the
complete five-stage Listen & Learn flow retain native navigation and full-screen presentations.
Catalog fixtures are derived from currently approved repository content.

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

Core catalog, lane, learning-stage, and playback-state tests are platform-independent:

```bash
swift test
```

On Linux, the checked-in package currently asks SwiftPM to compile the separate SwiftUI app product
alongside the core test target; stock Linux Swift lacks `Combine`/`SwiftUI`, so the literal command
fails before test execution. The same core sources and tests can be copied into a core-only temporary
package as a Linux fallback. The iOS app itself is verified with xtool or Xcode as shown below. This
manifest limitation predates the visual redesign and remains open.

The same sources can be built and signed as an IPA from Linux with `xtool`:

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
