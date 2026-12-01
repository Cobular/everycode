#!/usr/bin/env bash

# Render a native build's cache and timing facts as Markdown for the job summary.
#
# Usage: build-report.sh <ios|android>    (stdout; the caller appends it to GITHUB_STEP_SUMMARY)
#
# The job summary is as public as the log, and the build itself ran with its output withheld, so
# this script is one of the few places a build's shape is visible. It trusts nothing it reads:
# cache facts arrive as booleans and are checked as booleans, durations as integers, and the only
# thing read from the build's own files is Xcode's timing summary, whose lines must match that
# table's fixed shape (a phase name, a task count, a duration) to be printed. A line carrying
# anything else is dropped. It never fails the job.
#
# Environment (all optional): BUILD_SECONDS, CACHE_JS_HIT, CACHE_NATIVE_HIT, CACHE_METRO_HIT,
# CACHE_CCACHE_HIT, GYM_BUILDLOG_PATH, EXPO_METRO_CACHE_RESTORE_DIR, EXPO_METRO_CACHE_OUTPUT_DIR,
# RUNNER_TEMP.

set -uo pipefail

platform="${1:-}"
case "$platform" in
  ios | android) ;;
  *) exit 0 ;;
esac

bool() {
  case "${1:-}" in
    true) printf 'hit' ;;
    false | '') printf 'miss' ;;
    *) printf 'unknown' ;;
  esac
}

printf '### %s build\n\n' "$platform"
if [[ "${BUILD_SECONDS:-}" =~ ^[0-9]{1,9}$ ]]; then
  printf 'fastlane took **%dm %02ds**.\n\n' "$((BUILD_SECONDS / 60))" "$((BUILD_SECONDS % 60))"
fi

printf '| Cache | Restore |\n| --- | --- |\n'
printf '| Bun downloads | %s |\n' "$(bool "${CACHE_JS_HIT:-}")"
if [[ "$platform" == ios ]]; then
  printf '| CocoaPods downloads | %s |\n' "$(bool "${CACHE_NATIVE_HIT:-}")"
else
  printf '| Gradle downloads | %s |\n' "$(bool "${CACHE_NATIVE_HIT:-}")"
fi
printf '| Metro transforms | %s |\n' "$(bool "${CACHE_METRO_HIT:-}")"
printf '| ccache (per-run key, so never exact) | %s |\n\n' "$(bool "${CACHE_CCACHE_HIT:-}")"

# ccache's stats name nothing but its own counters and its cache directory.
if command -v ccache > /dev/null 2>&1; then
  printf '#### ccache\n\n```\n'
  ccache --show-stats 2>&1 | grep -E '^(Cacheable calls|  Hits|  Misses|Uncacheable calls|Local storage|  Cache size)' | head -12
  if [[ -n "${RUNNER_TEMP:-}" && -f "$RUNNER_TEMP/ccache-wiring.txt" ]]; then
    grep -E '^[a-z_]+=[a-z-]+$' "$RUNNER_TEMP/ccache-wiring.txt"
  fi
  calls="${RUNNER_TEMP:-/nonexistent}/ccache-wrapper-calls"
  if [[ -f "$calls" ]]; then
    printf 'wrapper_calls=%s (CCACHE_BINARY set: %s, unset: %s)\n' \
      "$(wc -c < "$calls" | tr -d ' ')" \
      "$(tr -cd b < "$calls" | wc -c | tr -d ' ')" \
      "$(tr -cd n < "$calls" | wc -c | tr -d ' ')"
  fi
  printf '```\n\n'
fi

# Metro: entries in and out. After a JS-only change, an output nearly as large as the restored
# directory is a cache that was read.
for dir in "${EXPO_METRO_CACHE_RESTORE_DIR:-}" "${EXPO_METRO_CACHE_OUTPUT_DIR:-}"; do
  [[ -n "$dir" && -d "$dir" ]] || continue
  printf -- '- Metro %s: %s files\n' "$(basename "$dir")" "$(find "$dir" -type f | wc -l | tr -d ' ')"
done
printf '\n'

# Xcode's own per-phase timing table (-showBuildTimingSummary), shape-checked line by line.
if [[ "$platform" == ios && -n "${GYM_BUILDLOG_PATH:-}" && -d "$GYM_BUILDLOG_PATH" ]]; then
  rows="$(cat "$GYM_BUILDLOG_PATH"/*.log 2> /dev/null |
    LC_ALL=C grep -aE '^[A-Za-z][A-Za-z ]{1,40} \([0-9]{1,6} tasks?\) \| [0-9]{1,6}\.[0-9]{1,3} seconds$' |
    sort -t'|' -k2 -rn | head -12)"
  if [[ -n "$rows" ]]; then
    printf '#### Xcode build timing\n\n%s\n%s\n%s\n' '```' "$rows" '```'
  fi
fi
exit 0
