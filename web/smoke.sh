#!/usr/bin/env bash

# Smoke-test a running web image: the status, type and headers every part of the app depends on.
# CI runs it against the image it just built; point it at production to check a deploy.
#
#   bash web/smoke.sh http://localhost:8080 dist
#   bash web/smoke.sh https://everycode.cobular.com dist
#
# The second argument is the export the image was built from, used to find the hashed file names.

set -euo pipefail

base="${1:?usage: smoke.sh <base-url> <export-dir>}"
export_dir="${2:?usage: smoke.sh <base-url> <export-dir>}"
failed=0

fail() {
  printf 'FAIL %s\n' "$*" >&2
  failed=1
}

# check <path> <status> <content-type prefix> [<header>: <value>]...
check() {
  local path="$1" want_status="$2" want_type="$3"
  shift 3
  local headers status type
  headers="$(curl --globoff -sS -o /dev/null -D - "${base}${path}" | tr -d '\r')"
  status="$(awk 'NR == 1 { print $2 }' <<<"$headers")"
  type="$(awk -F': ' 'tolower($1) == "content-type" { print $2 }' <<<"$headers")"
  if [[ "$status" != "$want_status" || "$type" != "$want_type"* ]]; then
    fail "$path: want $want_status $want_type, got $status $type"
    return
  fi
  local want
  for want in "$@"; do
    if ! grep -qiF -- "$want" <<<"$headers"; then
      fail "$path: missing header '$want'"
      return
    fi
  done
  printf 'ok   %s %s %s\n' "$path" "$status" "$type"
}

isolated=('Cross-Origin-Opener-Policy: same-origin' 'Cross-Origin-Embedder-Policy: credentialless')

# The shell, at the root and at any app route (the router takes it from there).
check / 200 text/html "${isolated[@]}" 'Cache-Control: no-cache' 'camera=(self)' 'geolocation=(self)'
check /library 200 text/html "${isolated[@]}" 'Cache-Control: no-cache'
check /code/42 200 text/html "${isolated[@]}" 'Cache-Control: no-cache'

# The pages the store listings link to: their own HTML, not the shell.
for page in privacy support; do
  check "/$page" 200 text/html 'Cache-Control: no-cache'
  curl -sS "$base/$page" | grep -qF '<h1>Everycode' || fail "/$page: got the app shell"
done

# PWA plumbing.
check /sw.js 200 text/javascript 'Cache-Control: no-cache'
check /manifest.webmanifest 200 application/manifest+json
check /icon-192.png 200 image/png

# The WebAssembly modules: the two barcode readers and SQLite. Must be application/wasm, or
# instantiateStreaming refuses them.
found_wasm=0
while IFS= read -r file; do
  found_wasm=1
  check "/${file#"$export_dir"/}" 200 application/wasm 'immutable' "${isolated[@]}"
done < <(find "$export_dir/assets" -name '*.wasm' | sort)
((found_wasm)) || fail "no .wasm files in $export_dir/assets"

# One hashed bundle, cached forever.
bundle="$(find "$export_dir/_expo/static/js/web" -name '*.js' | head -1)"
if [[ -n "$bundle" ]]; then
  check "/${bundle#"$export_dir"/}" 200 text/javascript 'immutable'
else
  fail "no web bundle in $export_dir/_expo/static/js/web"
fi

# A missing bundle is a 404, not the app shell.
check /_expo/static/js/web/missing-0000.js 404 ''
check /assets/missing.wasm 404 ''

exit "$failed"
