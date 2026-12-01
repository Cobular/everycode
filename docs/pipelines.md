# Pipelines

Everycode ships through four workflows, modelled on streetCryptid's. Every job that needs a
secret is off, or skips, until that secret and its signing exist, so nothing fails while the
store accounts are pending.

| Workflow                                              | When                    | What                                                                          |
| ----------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------- |
| `ci.yml`                                              | every PR and push       | lint, format, types, tests, web export, workflow lint, web image smoke test    |
| `pr-development-builds.yml` (+ `pr-build-platform.yml`) | every PR from this repo | installable iOS and Android builds, links in the PR's Discord thread          |
| `release-web.yml`                                     | CI green on main        | web image + Helm chart to GHCR; Buttercup's Flux deploys it                   |
| `release.yml` (+ `release-platform.yml`)              | CI green on main        | version bump + tag, TestFlight, Play internal track, GitHub release           |

## PR builds

`eas build --local` with the `production-internal-ios` / `production-internal-android`
profiles on GitHub-hosted runners (`xcode-27` for iOS). The archive goes to the app-distribution
server on Buttercup over an ephemeral Tailscale node, and the install links go only to the PR's
thread in the Discord build forum. The PR itself gets a status comment with no links. EAS output
is never printed: it can contain signing credentials.

Secrets (environment `development-builds`): `EXPO_TOKEN`, `DISTRIBUTOR_BASE_URL`,
`DISTRIBUTOR_TOKEN`, `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET`, `TS_TAILNET`,
`DISCORD_WEBHOOK_URL`.

Each platform is switched on by a repository variable once its signing exists in EAS:

1. **Android:** run `eas credentials -p android`, pick the `production-internal-android` profile
   and let EAS generate a keystore. Then set `ANDROID_PR_BUILDS=true`.
2. **iOS:** register the bundle ID `com.crypt-o-graphic.everycode` (with the Hotspot
   Configuration capability, which Join for Wi-Fi needs), add the test iPhones to the team's
   devices (`eas device:create`), then run `eas credentials -p ios` for the
   `production-internal-ios` profile so EAS makes an ad hoc provisioning profile. Then set
   `IOS_PR_BUILDS=true`. Re-run `eas credentials` after adding a device.

Variables live under Settings > Secrets and variables > Actions > Variables.

## Web

`release-web.yml` exports the app, builds `web/Dockerfile` (Caddy with the export baked in, the
cross-origin isolation headers expo-sqlite needs, immutable caching for hashed files), runs
`web/smoke.sh` against it, then pushes `ghcr.io/cobular/everycode-web:0.1.<run>` and the chart
`oci://ghcr.io/cobular/charts/everycode` at the same version. Buttercup's
`apps/everycode/helmrelease.yaml` follows the chart by semver range, so publishing is deploying.

Locally: `just web-image` builds the image and smoke-tests it on <http://localhost:8080>.

One-time setup:

- Make both GHCR packages (`everycode-web` and `charts/everycode`) public after the first
  publish, so Buttercup can pull them.
- Point `everycode.cobular.com` at Buttercup's jumpbox with an A record (4.155.111.147). Today
  the name only matches the `*.cobular.com` wildcard.
- Merge the Buttercup PR that adds `apps/everycode`, its chart source and the jumpbox's Caddy
  block (merging there deploys, so its owner merges it).

## Store releases

`release.yml` picks the next version from the Conventional Commits since the last `v*` tag
(`scripts/ci/next-version.sh`: `feat` is minor, `!` or `BREAKING CHANGE` is major, other
non-housekeeping commits are patches, and docs/chore/ci/test/style/build/refactor alone release
nothing). It commits `chore(release): vX.Y.Z`, tags it, builds both store archives with the
`production` profile (EAS assigns build numbers) and submits them with `eas submit`. The store
credentials stay in EAS, not in GitHub.

It runs on its own only when the repository variable `STORE_RELEASES=true`. Before setting it:

- App Store Connect: create the app, put its Apple ID in `eas.json` as
  `submit.production.ios.ascAppId`, and set up an App Store Connect API key in EAS
  (`eas credentials -p ios`).
- Google Play: create the app, upload the first build by hand, and assign a Google service
  account to the app's submissions in EAS (`eas credentials -p android`).
- Create the `production-release` environment with `EXPO_TOKEN`.

A manual run (Actions > Release > Run workflow) works with the variable off, to cut one release.
