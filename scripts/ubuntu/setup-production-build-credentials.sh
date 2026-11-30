#!/bin/bash
# One-time interactive setup for App Store ("production" profile) build
# credentials. EAS refuses to validate/generate a Distribution Certificate
# and App Store provisioning profile non-interactively, which is why the
# release-app-store.yml GitHub Action fails on a fresh project until this
# has been run once here. After this completes, the credential is stored on
# the Expo account server-side, and the GitHub Action should succeed from
# then on without needing this again (unless the certificate is revoked).
set -euo pipefail

cd /home/bud/required-listening

echo "Setting up production (App Store) iOS build credentials for required-listening."
echo "This will prompt you to confirm generating/reusing a Distribution Certificate"
echo "and provisioning profile for com.requiredlistening.app. Answer the prompts as they appear."
echo

npx eas-cli build --platform ios --profile production

echo
echo "If that succeeded, the GitHub Action (Release to App Store) should now work"
echo "non-interactively. Re-run it with: gh workflow run release-app-store.yml --repo bud-diaz/required-listening"
echo
echo "Press Enter to close."
read -r
