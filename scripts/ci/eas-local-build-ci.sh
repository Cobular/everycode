#!/usr/bin/env bash

# Build an app archive on the CI runner with `eas build --local` (no EAS cloud build credits). The
# finished .ipa/.apk/.aab is left at <artifact>; shipping it is a separate step
# (scripts/ci/upload-build.sh for pull requests, scripts/ci/submit-store.sh for a release).
#
# Usage: eas-local-build-ci.sh <ios|android> <profile> <artifact> [environment]
#
# `environment` only names the GitHub environment that holds EXPO_TOKEN, so a missing token points
# at the right settings page. Adapted from crypt-o-graphic/streetCryptid.

set -euo pipefail
umask 077

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ci/eas-ci-common.sh
source "$script_dir/eas-ci-common.sh"

platform="${1:-}"
profile="${2:-}"
artifact="${3:-}"
environment="${4:-development-builds}"

eas_ci_require_platform "$platform"
if [[ -z "$profile" || -z "$artifact" ]]; then
  echo "Usage: eas-local-build-ci.sh <ios|android> <profile> <artifact> [environment]" >&2
  exit 2
fi
eas_ci_require_token "$environment"
eas_ci_require_temp_artifact "$artifact"
eas_ci_verify_access

build_start="$(date +%s)"
build_status=0
run_eas_privately build \
  --local \
  --platform "$platform" \
  --profile "$profile" \
  --output "$artifact" \
  --non-interactive \
  --freeze-credentials \
  >/dev/null 2>&1 || build_status=$?
build_seconds="$(($(date +%s) - build_start))"

# A plain integer, and the only thing this script hands forward.
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  printf 'build_seconds=%s\n' "$build_seconds" >> "$GITHUB_OUTPUT"
fi

if ((build_status != 0)); then
  echo "EAS local $platform build failed after ${build_seconds}s. Expo output was withheld because it can contain signing credentials. Reproduce it locally with: eas build --local --platform $platform --profile $profile" >&2
  exit 1
fi
if [[ ! -f "$artifact" ]]; then
  echo "EAS local $platform build did not produce the expected app archive. Expo output was withheld." >&2
  exit 1
fi

echo "Local $platform build complete in ${build_seconds}s."
