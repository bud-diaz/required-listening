# Connected Families link association deployment

The native app accepts pairing links at:

`https://paperweighthq.com/connect/join?code=XXXXXX`

`app.json` declares the matching iOS Associated Domain and Android verified App Link. The website
must deploy both association files before these links are release-ready:

- `https://paperweighthq.com/.well-known/apple-app-site-association` with app ID
  `6PA43G2WVX.com.requiredlistening.app` and `/connect/join*` in its allowed components/paths.
- `https://paperweighthq.com/.well-known/assetlinks.json` with Android package
  `com.requiredlistening.app` and the SHA-256 fingerprints for the Expo/Play signing certificates.

The website route must remain a useful install/help fallback when the app is absent. Manual pairing
code entry remains available even if either operating system does not hand the HTTPS link to the app.
After deployment, verify both files over HTTPS with their required content types, install a fresh
native build, and test iOS caregiver → Android listener and Android caregiver → iOS listener.

