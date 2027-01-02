#!/usr/bin/env bash

# Decide the next release version from the Conventional Commits since the last `v*` tag.
#
#   `!` after the type, or a `BREAKING CHANGE:` footer  -> major
#   `feat:`                                             -> minor
#   anything else that is not housekeeping              -> patch
#   only docs/chore/ci/test/style/build/refactor        -> no release
#
# The last tag is the record of the released version. app.json (mirrored in package.json) only says
# what the first release is: releases don't push to main, so it isn't kept up to date. Build numbers
# come from the stores, so this never touches them. Adapted from crypt-o-graphic/streetCryptid's scripts/next-version.sh.
#
# Usage: scripts/ci/next-version.sh [--force auto|patch|minor|major]
#
# Prints `key=value` lines on stdout:
#   release=true|false     whether a release should happen at all
#   bump=<reason>          major | minor | patch | initial | forced-<level> | none
#   version=<x.y.z>        the version to release (app.json's when bump=initial)
#   previous_version       the last tag's version, or app.json's before the first release
#   previous_tag           the tag the commit range started from (empty on the first release)
#   tag=v<x.y.z>
#
# Needs the full history and tags (actions/checkout with fetch-depth: 0).

set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# shellcheck source=scripts/ci/lib/conventional-commits.sh
source "$repo_root/scripts/ci/lib/conventional-commits.sh"
force='auto'

while (($#)); do
  case "$1" in
    --force)
      shift
      force="${1:-}"
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 2
      ;;
  esac
  shift
done

case "$force" in
  auto | patch | minor | major) ;;
  '') force='auto' ;;
  *)
    echo "--force expects auto, patch, minor, or major." >&2
    exit 2
    ;;
esac

current="$(jq -er '.expo.version | strings' "$repo_root/app.json")"
if [[ ! "$current" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "app.json expo.version must be a plain MAJOR.MINOR.PATCH version, found: $current" >&2
  exit 1
fi

package_version="$(jq -er '.version | strings' "$repo_root/package.json")"
if [[ "$package_version" != "$current" ]]; then
  echo "package.json version ($package_version) and app.json expo.version ($current) disagree." >&2
  exit 1
fi

previous_tag="$(git -C "$repo_root" describe --tags --abbrev=0 --match 'v[0-9]*.[0-9]*.[0-9]*' 2>/dev/null || true)"
if [[ -n "$previous_tag" ]]; then
  current="${previous_tag#v}"
  if [[ ! "$current" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    echo "The last release tag is not vMAJOR.MINOR.PATCH: $previous_tag" >&2
    exit 1
  fi
fi

emit() {
  printf 'release=%s\n' "$1"
  printf 'bump=%s\n' "$2"
  printf 'version=%s\n' "$3"
  printf 'previous_version=%s\n' "$current"
  printf 'previous_tag=%s\n' "$previous_tag"
  printf 'tag=v%s\n' "$3"
}

if [[ "$force" != 'auto' ]]; then
  emit true "forced-$force" "$(bump_version "$current" "$force")"
  exit 0
fi

# No release tag yet: ship whatever app.json already declares rather than replaying the whole
# history through the Conventional Commit rules.
if [[ -z "$previous_tag" ]]; then
  emit true initial "$current"
  exit 0
fi

# A commit confined to what never ships in the app does not cut a store release: CI and release
# workflows, docs, the web image's own files (deployed by release-web.yml) and repository config.
app_commits=()
while IFS= read -r commit; do
  app_commits+=("$commit")
done < <(release_commits "$repo_root" "$previous_tag" . \
  ':!.github' ':!docs' ':!web' ':!scripts/ci' ':!justfile' ':!mise.toml' \
  ':!*.md' ':!.gitignore' ':!.prettierignore')

level="$(bump_level "$repo_root" ${app_commits[@]+"${app_commits[@]}"})"

if [[ "$level" == 'none' ]]; then
  emit false none "$current"
  exit 0
fi

emit true "$level" "$(bump_version "$current" "$level")"
