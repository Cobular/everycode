# Build plan

How Everycode goes from the locked design ([PRODUCT.md](../PRODUCT.md),
[DESIGN.md](../DESIGN.md)) to TestFlight, Play and the web. Each phase ends in a PR on
`main`. Phases that share no files can run in parallel.

## Phase 0: Repo and toolchain

- Expo (same SDK line as streetCryptid, currently 58), expo-router, TypeScript, bun.
- Copy streetCryptid's toolchain, minus the Rust and Cargo parts:
  - eslint, prettier, jest (jest-expo)
  - a `justfile`
  - the `ci.yml` workflow
- App identity in `app.json`:
  - iOS `com.crypt-o-graphic.everycode`
  - Android `com.crypt_o_graphic.everycode`
  - EAS project ID `aa961eec-977d-4d7d-87a8-fc10be489289`
  - the `eas.json` profiles: development, preview, production, and the
    production-internal profiles.
- Web output configured as a static PWA (manifest, service worker, icons).
- Done when `bun run lint`, `typecheck`, `test` and `expo export --platform web` pass in
  CI.

## Phase 1: Core library (pure TypeScript, no UI)

- **Format registry:** every format's canonical id, display name, category, the bwip-js
  `bcid`, the zxing format name, whether it can be scanned, a short use, and input rules.
- **Parsers:** one module per content type. Each returns fields plus the character
  spans used for highlighting. Covers:
  - Wi-Fi, URL, vCard, MECARD, vEvent
  - GS1 element strings (AI table), IATA BCBP, AAMVA
  - ISBN, ISSN and ISMN; geo, tel, sms, mailto, otpauth
  - EPC/SEPA, Swiss QR bill
- **Bytes utilities:** hex rows (8 or 16 per row), Base64, binary, and hidden-character
  display.
- **Naming:** the automatic name for each parsed type.
- **Store:** the expo-sqlite schema for Code and Scan, migrations, merging repeat
  scans, and export/import as a JSON backup.
- Done when every module has unit tests, including round-trips of real payloads.

## Phase 2: Writing codes

- bwip-js `toSVG` → react-native-svg (native) and inline SVG (web).
- The editor state model: data-type fields ⇄ payload text, symbol options, and the
  last format used per type.
- Export to PNG, SVG and PDF; print.

## Phase 3: Reading on web

- zxing-wasm reader: frames from `getUserMedia`, images from file, paste and drop.
- Results become the shared `ScanResult` type that native will also produce.

## Phase 4: Reading on iOS and Android (the native module)

- A local Expo module under `modules/zxing`, wrapping zxing-cpp's official iOS and
  Android libraries:
  - a VisionCamera frame-processor plugin for live scanning
  - a function that decodes a still image
- Same `ScanResult` shape as web, including bytes, ECI, symbol metadata, position and
  `extra`.
- Done when a test sheet of every scannable format reads on a real iPhone and Android
  device.

## Phase 5: Screens

- Build every screen in DESIGN.md: phone and wide layouts, light and dark mode.
- Native tabs, the sheets, Show code (brightness and keep-awake), and Face ID lock.
- Haptics.

## Phase 6: Pipelines and hosting

Built; see [pipelines.md](pipelines.md) for how they run and what each needs switched on.

- **PR builds**, as in streetCryptid's `pr-development-builds.yml`:
  - `eas build --local` on GitHub-hosted runners
  - upload to the Buttercup app-distribution server over Tailscale
  - install links posted to a per-PR thread in a Discord forum channel.
- **Releases:** `release.yml` with conventional-commit versioning, TestFlight and the
  Play internal track. Waits on crypt-o-graphic's D-U-N-S number and store accounts.
- **Web:** a Caddy image published to GHCR, plus a Flux app in Buttercup serving
  `everycode.cobular.com`. The COOP/COEP headers that expo-sqlite needs on web are set
  in Caddy.

## Can run in parallel

- **Phases 1 and 4** share no files: TypeScript library versus native module.
- **Phase 6's PR-build pipeline** can start as soon as Phase 0 lands.
- **Phase 3** needs Phase 1's `ScanResult` type.
- **Phase 5** needs Phases 1–4.

Run at most two background agents at a time (Pro plan usage limits).

## Setup only the owner can do

1. **GitHub:** OK to create `github.com/crypt-o-graphic/everycode`? Public is the natural fit
   for AGPL, but say if it should start private.
2. **Expo:** the project exists (ID above). Add a robot-user `EXPO_TOKEN` to the repo's
   `development-builds` environment once the repo exists.
3. **Apple signing before the D-U-N-S number:**
   - Which Apple team signs ad hoc PR builds in the meantime?
   - Register `com.crypt-o-graphic.everycode` there.
   - The test iPhones must already be in that team's device list.
4. **Discord:** create a forum channel for Everycode builds and a webhook for it.
5. **GitHub environment secrets.** Copy the same values streetCryptid uses:
   - `DISTRIBUTOR_BASE_URL`, `DISTRIBUTOR_TOKEN`
   - `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET`, `TS_TAILNET`
   - the new `DISCORD_WEBHOOK_URL`.

   The distribution server already accepts any app, so it needs no change.
6. **DNS:** an `everycode` record under `cobular.com` pointing at the jumpbox.
7. **After the D-U-N-S number:**
   - an App Store Connect app record, and the ASC API key secrets
   - a Play Console app with its first upload done by hand
   - a service account for the Play Console app.
