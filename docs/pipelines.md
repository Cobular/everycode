# Pipelines

Everycode builds and ships without EAS. `bunx expo prebuild` generates the native projects,
fastlane (`fastlane/Fastfile`) builds, signs and uploads them, and GitHub Actions runs it all on
hosted runners. This is meant as the template for moving streetCryptid off EAS as well.

Every job that needs a credential is off, or skips, until that credential exists, so nothing
fails while signing and store accounts are pending.

| Workflow                                                | When                    | What                                                                                        |
| ------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------- |
| `ci.yml`                                                | every PR and push       | lint, format, types, tests, web export, workflow and script lint, log isolation, web image |
| `pr-development-builds.yml` (+ `pr-build-platform.yml`) | every PR                | required gate; builds for same-repo PRs with app changes                                    |
| `cache-warm.yml`                                        | native changes on main  | unsigned Release builds that fill the caches every PR reads                                 |
| `release-web.yml`                                       | CI green on main        | web image + Helm chart to GHCR; Buttercup's Flux deploys it                                 |
| `release.yml` (+ `release-platform.yml`)                | CI green on main        | version bump + tag, TestFlight, Play internal track, GitHub release                         |

## Lanes

```
bundle exec fastlane ios build type:adhoc|appstore output:<ipa> [build_number:<n>|testflight]
bundle exec fastlane ios upload ipa:<ipa> [changelog:<text>]
bundle exec fastlane ios certs            # by hand only: writes crypt-o-graphic/signing
bundle exec fastlane android build type:apk|aab output:<file> [version_code:<n>|play]
bundle exec fastlane android upload aab:<aab>
bundle exec fastlane ios warm / android warm   # unsigned Release, for the caches
```

Run `bunx expo prebuild --platform <ios|android> --clean` first. Locally, `bundle install` once
(Ruby from `.ruby-version`).

## Keeping credentials out of the logs

This repository is public, and so are its Actions logs and job summaries. fastlane prints its
parameter tables, and its tools print signing identities, so in CI every lane runs through
`scripts/ci/fastlane-ci.sh` (rules in `scripts/ci/ci-common.sh`, ported from streetCryptid's
EAS wrapper):

- Credentials are decoded into a mode-600 directory under `RUNNER_TEMP`, everything they decode
  to is masked, and fastlane only ever sees file paths. The iOS job never gets the Android
  secrets and the reverse.
- fastlane's output goes to a file. On failure only a redacted excerpt is printed: key material,
  long base64 runs, query strings, `password=`-style values and every known secret value are
  replaced, and lines with binary bytes are dropped.
- The decoded files, the temporary keychain, the build log and the archive are deleted on every
  exit.
- `scripts/ci/test-log-isolation.sh` runs the wrapper against a stub that prints every secret
  it can reach, and fails if anything leaks or survives. CI runs it on every pull request, and
  every build job runs it again before it touches a credential.

The job summary shows the build's shape instead: build time, cache hits, ccache statistics and,
when Xcode prints it, its per-phase timing table, each line shape-checked before it is printed
(`scripts/ci/build-report.sh`). Xcode 27.2 printed no timing table for an archive in a local
test, so that section may stay empty.

## Caching

Ported from streetCryptid (`.github/actions/native-build-setup` and `native-build-save-caches`):

- **Bun** downloads and **Ruby gems** (setup-ruby, keyed on `Gemfile.lock`).
- **CocoaPods** and **Gradle** downloads, keyed on the dependency set.
- **Gradle build cache** (`org.gradle.caching`), a new entry every run so it never freezes.
- **ccache** for every C, C++ and Objective-C compile: on iOS through React Native's wrappers
  (`expo-build-properties` `ios.ccacheEnabled`, pinned by `scripts/ci/pin-ccache-wrappers.sh`
  because Xcode 27 drops `CCACHE_BINARY`), on Android as the CMake compiler launcher through
  `scripts/ci/compile-slot.sh`, which also caps concurrent compilers so the runner does not run
  out of memory.
- **Metro transforms**, saving exactly the entries the bundle used.

Saves run even when the build fails. `cache-warm.yml` fills the entries on main, which every PR
can read; each PR keeps only its newest two compiler-cache generations.

## React Native from source on iOS

iOS builds React Native from source (`ios.buildReactNativeFromSource` in `app.json`), because
`patches/react-native@0.88.1.patch` changes its C++ and the prebuilt framework would leave the
change out. It also means every Expo module is compiled. Android keeps the prebuilt library.

The patch is [react/react-native#59614](https://github.com/react/react-native/pull/59614). On
iOS 27 a closed search field can make a text measurement wait for the main thread; React Native
held a lock meanwhile, and if the main thread then measured text too, the app froze for good.

Once a React Native release includes the fix, remove the patch and `buildReactNativeFromSource`
together. On an upgrade before that, move the patch to the new version: bun silently skips a patch
whose version doesn't match, so `patches/react-native.test.ts` checks that the fix is installed.

## Signing

### iOS: fastlane match

The distribution certificate and the provisioning profiles live encrypted (with `MATCH_PASSWORD`)
in the private repository [crypt-o-graphic/signing](https://github.com/crypt-o-graphic/signing),
one branch per Apple team (`team-<TEAM_ID>`), over HTTPS. CI never writes to it and has no
standing credential for it: each iOS job mints a one-hour token from the org's signing GitHub App
that can only read that one repository (deploy keys are switched off in the org). By hand, git's
own credentials apply (`gh auth setup-git`). For now the team is June's individual team; it moves to crypt-o-graphic's once the org
is enrolled.

One-time setup, on a Mac, by someone on the team:

1. Register the App Group `group.com.crypt-o-graphic.everycode`, which the share extension hands
   shared items to the app through, and two explicit App IDs in it:
   - `com.crypt-o-graphic.everycode`, with **Hotspot**
     (`com.apple.developer.networking.HotspotConfiguration`, for Join for Wi-Fi) and **App Groups**.
   - `com.crypt-o-graphic.everycode.share`, the share extension, with **App Groups**.
2. Make sure the test iPhones are registered devices on the team.
3. Import the team's existing Apple Distribution certificate (the one streetCryptid uses) so no
   new certificate is made: export it with its private key as a `.p12` (Keychain Access, or
   download it from EAS), then
   `APPLE_TEAM_ID=<team> bundle exec fastlane match import --type appstore`.
   match asks for the `.cer`/`.p12` paths and `MATCH_PASSWORD`. The App Store and ad hoc profiles
   share that one certificate.
4. `APPLE_TEAM_ID=<team> bundle exec fastlane ios certs` creates the App Store and ad hoc
   profiles for both App IDs in the signing repo. Run it again whenever a device is added or a
   capability changes.

The signing GitHub App, made once in the crypt-o-graphic org (Settings > Developer settings >
GitHub Apps): no webhook, one repository permission (Contents: read-only), installable only on
this account, installed on `crypt-o-graphic/signing` alone. Its client ID is the
`SIGNING_APP_CLIENT_ID` variable and a generated private key is the `SIGNING_APP_PRIVATE_KEY`
secret in both environments. streetCryptid can use the same app.

### Android: upload key

A keystore made once with `keytool` and kept in the team's password manager. Play App Signing
holds the real app signing key; this is only the upload key, and PR builds are signed with it
too.

## PR builds

Ad hoc `.ipa` (iOS, on `xcode-27`) and arm64 `.apk` (Android), numbered with the workflow's run
number. The archive goes to the app-distribution server on Buttercup over an ephemeral Tailscale
node, and the install links go only to the PR's thread in the Discord build forum. The PR itself
gets a status comment with no links. That server is the builds storefront: after the uploads the
notify job tells it which PR and commit each one belongs to (`scripts/ci/register-storefront-build.sh`),
so builds are listed per PR there. Install links ask for sign-in.

Environment `development-builds`:

| Secret                                                                                      | For                    |
| ------------------------------------------------------------------------------------------- | ---------------------- |
| `MATCH_PASSWORD`, `SIGNING_APP_PRIVATE_KEY` (the signing GitHub App's key)                    | iOS signing            |
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | Android signing        |
| `DISTRIBUTOR_BASE_URL`, `DISTRIBUTOR_TOKEN`, `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET`, `TS_TAILNET` | upload over Tailscale  |
| `DISCORD_WEBHOOK_URL`                                                                       | install links          |

Repository variables (Settings > Secrets and variables > Actions > Variables): `APPLE_TEAM_ID`,
`SIGNING_APP_CLIENT_ID`, and `IOS_PR_BUILDS=true` / `ANDROID_PR_BUILDS=true` to switch each platform on.

### Required check

The `main` ruleset requires `Mobile builds`, a job that always runs and fails only when an iOS or
Android build ran and did not succeed. It passes with the builds skipped: a fork, a platform
switched off, or a PR that touches only `**.md`, `docs/**`, `web/**`, `ci.yml` or
`release-web.yml` (the `changes` job decides that; a workflow-level `paths-ignore` would leave the
check unreported). Require it, not `iOS / Build and upload`: a skipped caller reports as plain
`iOS`, so that context never appears and the PR would wait on it forever. To unblock merges while
a platform is broken, set its `IOS_PR_BUILDS` / `ANDROID_PR_BUILDS` variable to anything but `true`
and push again.

## Store releases

`release.yml` picks the next version from the Conventional Commits since the last `v*` tag
(`scripts/ci/next-version.sh`: `feat` is minor, `!` or `BREAKING CHANGE` is major, other
non-housekeeping commits are patches, and docs/chore/ci/test/style/build/refactor alone release
nothing). It commits `chore(release): vX.Y.Z` and tags it. Then fastlane builds an App Store
`.ipa` with the next TestFlight build number and uploads it with the commit subjects as "What to
Test", and builds a Play `.aab` with the next version code and uploads it to the internal track.
Last, it publishes the GitHub release.

Until Google has published the app for the first time, Play calls it a draft and refuses finished
releases. The upload then falls back to a draft release on the internal track, which someone rolls
out in the Play Console. After that first publish it rolls out to internal testers by itself.

It runs on its own only when the repository variable `STORE_RELEASES=true`. Before setting it,
create the App Store Connect app and the Play Console app (the first Play upload is by hand), and
give the `production-release` environment:

| Secret                                                         | For                                            |
| -------------------------------------------------------------- | ---------------------------------------------- |
| `MATCH_PASSWORD`, `SIGNING_APP_PRIVATE_KEY`                    | iOS signing                                    |
| `ASC_API_KEY_ID`, `ASC_API_ISSUER_ID`, `ASC_API_KEY_P8_BASE64` | TestFlight upload and build numbers (App Manager role) |
| `ANDROID_KEYSTORE_*`, `ANDROID_KEY_*`                          | Android signing                                |
| `PLAY_SERVICE_ACCOUNT_JSON_BASE64`                             | Play upload and version codes                  |
| `RELEASE_DEPLOY_KEY`                                           | pushing the version bump to main (see below)   |

A manual run (Actions > Release > Run workflow) works with the variable off, to cut one release.

### The `main` ruleset

`main` needs a pull request and green `Checks`, `Web image` and `Workflows and scripts`, and
cannot be force-pushed or deleted. The only bypass is deploy keys, so the release job can push
its `chore(release)` commit and tag: `RELEASE_DEPLOY_KEY` is the private half of a deploy key
with write access on this repository, and nothing else holds it.

## Web

`release-web.yml` exports the app, builds `web/Dockerfile` (Caddy with the export baked in, the
cross-origin isolation headers expo-sqlite needs, immutable caching for hashed files), runs
`web/smoke.sh` against it, then pushes `ghcr.io/cobular/everycode-web:0.1.<run>` and the chart
`oci://ghcr.io/cobular/charts/everycode` at the same version. Buttercup's
`apps/everycode/helmrelease.yaml` follows the chart by semver range, so publishing is deploying.

Locally: `just web-image` builds the image and smoke-tests it on <http://localhost:8080>.

`bun run export:web` also generates `dist/sw.js` from the exported files: the shell, bundles
(including SQLite's worker), WASM, fonts and icons are cached before the worker activates.
Its cache revision includes file contents and worker logic, so each changed export installs
afresh. A failed precache leaves the previous worker active. Online navigations remain
network-first, and cached responses retain Caddy's cross-origin isolation headers.

The Web image CI job runs a fresh-profile Chromium regression against that image. Locally,
with the image running on port 8080, run `bunx playwright install chromium` then
`bun run test:web`. It uses `everycode.localhost` to exercise production registration (bare
`localhost` skips the worker for Expo development), clears the HTTP cache, then opens `/`
and `/library` offline and checks that SQLite starts. `PWA_BASE_URL` overrides the test origin.

Still to do: an A record for `everycode.cobular.com` → 4.155.111.147 (Buttercup's jumpbox), and
merging unrealJune/buttercup#69 (its owner merges; merging there deploys).
