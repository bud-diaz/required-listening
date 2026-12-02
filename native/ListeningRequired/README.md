# Listening Required — native iOS showcase

This directory contains a standalone SwiftUI implementation of the streaming redesign. It is kept
outside Expo's generated `ios/` directory so the existing Expo application and Continuous Native
Generation workflow remain untouched.

## Open and run

1. Open `ListeningRequired.xcodeproj` in Xcode 26 or newer.
2. Select the shared **ListeningRequired** scheme and an iPhone running iOS 17 or newer.
3. Run the app. No third-party packages, credentials, or network access are required.

The UI includes Listen, Explore, Now Playing, Artist, Crate, Profile, collections, and the complete
five-stage Listen & Learn flow. Catalog fixtures are derived from currently approved repository
content. Artwork is generated from SwiftUI shapes and SF Symbols.

## Playback honesty

This target does not host or stream copyrighted audio. Release builds show an external handoff state
and never fabricate transport or listening progress. Debug builds can enter a clearly labeled,
deterministic preview state so the persistent mini-player and transport UI can be exercised.

## Verification

Core catalog, lane, learning-stage, and playback-state tests are platform-independent:

```bash
swift test
```

The same sources can be built and signed as an IPA from Linux with `xtool`:

```bash
APPIMAGE_EXTRACT_AND_RUN=1 xtool dev build --configuration debug --sign --ipa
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
