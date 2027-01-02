# Working on Everycode

Read [PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md) before changing anything. The
design is locked: build what they say. If something there is wrong or impossible, say so
in the PR description instead of quietly diverging.

**Pending work lives in [GitHub issues](https://github.com/Cobular/everycode/issues).**
Pick one up there, say so on the issue, and close it from the PR (`Fixes #n`). File new
work as an issue rather than a list in a doc. Labels: `area: app`, `area: pipelines`,
`area: web`, `design`, `polish`, `testing`, `needs owner` (needs Julie or June: accounts,
decisions or hardware) and `later` (after v1).

## Conventions

- **Package manager:** bun (`bun install`, `bun run <script>`). Commit `bun.lock`.
- **Stack:** Expo (SDK 58 line, matching `../streetCryptid`), expo-router, TypeScript
  strict, Hermes. React Native for every screen; the only native code is the zxing
  module (`modules/zxing`), our own barcode library (`packages/jackalope`), the Wi-Fi join
  module (`modules/wifi`), the contact picker (`modules/contact-picker`), what
  `plugins/withSharedIntents.js` adds to MainActivity, and expo-sharing's iOS share
  extension, with fixes in `patches/`.
- **Layout:**
  - `src/app/`: expo-router routes
  - `src/core/`: pure TypeScript library, with no React and no Expo imports
  - `src/ui/`: shared components and theme
  - `modules/`: local Expo modules
  - `packages/jackalope/`: Jackalope, our C++ reader for the codes zxing-cpp can't read. After
    changing it, run `bun run build:jackalope` and `bun run bench:jackalope`
  - `assets/brand/`: the icon mark SVGs (full drawing, and a simple drawing for 40 px
    and below).
- **Commits:** Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `ci:`,
  `test:`, `refactor:`). The release pipeline derives versions from them. End commit
  messages with the `Co-Authored-By` trailer your harness gives you.
- **Tests:** every `src/core` module has jest tests. Use real payloads (actual Wi-Fi
  strings, GS1 strings, boarding passes), not toy strings.
- **Checks before a PR:** `bun run lint`, `bun run format:check`, `bun run typecheck`,
  `bun run test`, and the web export.
- **Privacy:** no network calls, analytics or telemetry. Everything stays on the
  device. So not expo-sharing's `useIncomingShare`, which fetches shared links.
- **Codes are sacred:** always render a code dark on light, on a white tile, in every
  theme. Never invert or recolour a code to match the theme.
- **Copy:** minimal. No explanatory footnotes. A code's secondary line is
  `<format> · <type>`.
- **Builds:** no EAS. `bunx expo prebuild` generates the native projects and fastlane
  (`fastlane/Fastfile`, Ruby from `.ruby-version`, `bundle exec fastlane ...`) builds, signs and
  ships them. See [docs/pipelines.md](docs/pipelines.md).
- **Secrets:** signing material lives in `crypt-o-graphic/signing` (fastlane match, encrypted)
  and in GitHub environment secrets. Never print, log or commit a credential, and never run a
  credential-handling tool in CI except through `scripts/ci/fastlane-ci.sh`.
- **License:** AGPL-3.0-or-later. Record third-party licences (zxing-cpp Apache-2.0,
  zint BSD-3, bwip-js MIT/OFL fonts) in `THIRD_PARTY_NOTICES.md` when you add them.
