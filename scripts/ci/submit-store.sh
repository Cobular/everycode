#!/usr/bin/env bash

# Submit a store build with `eas submit`: an .ipa to TestFlight, an .aab to the Play internal
# track (eas.json `submit.production`). The store credentials live in the EAS project (an App
# Store Connect API key and a Google service account assigned to this app's submissions), so no
# store key ever passes through GitHub. Set them up once with `eas credentials`.
#
# Usage: submit-store.sh <ios|android> <artifact>
#
# Output is withheld for the same reason as the build's: EAS can print credential material.

set -euo pipefail
umask 077

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ci/eas-ci-common.sh
source "$script_dir/eas-ci-common.sh"

platform="${1:-}"
artifact="${2:-}"

eas_ci_require_platform "$platform"
eas_ci_require_token production-release
eas_ci_require_temp_artifact "$artifact"
if [[ ! -f "$artifact" ]]; then
  echo "No $platform store build to submit." >&2
  exit 1
fi

if ! run_eas_privately submit \
  --platform "$platform" \
  --profile production \
  --path "$artifact" \
  --non-interactive \
  --wait \
  >/dev/null 2>&1; then
  echo "eas submit failed for $platform. Expo output was withheld. Check the submission on expo.dev, or rerun locally: eas submit --platform $platform --profile production --path <archive>" >&2
  exit 1
fi

echo "Submitted the $platform build."
