# Everycode: common developer tasks.
# Run `just` (or `just --list`) to see every recipe. Package manager: bun.

# Show the list of available recipes.
default:
    @just --list

# --- Setup -------------------------------------------------------------------

# Install dependencies from the lockfile.
install:
    bun install

# Nuke node_modules and reinstall from scratch.
reset:
    rm -rf node_modules && bun install

# --- Dev servers -------------------------------------------------------------

# Start the Metro dev server (then press a=Android, i=iOS, w=web).
start:
    bun run start

# Start the dev server with the Metro cache cleared.
start-clear:
    bunx expo start --clear

# Open the app in a web browser.
web:
    bun run web

# Compile and run a native iOS debug build (macOS only).
ios:
    bun run ios

# Compile and run a native Android debug build (needs the Android SDK and a JDK).
android:
    bun run android

# Generate the native android/ and ios/ projects (gitignored; Continuous Native Generation).
prebuild:
    bunx expo prebuild --clean

# --- Quality -----------------------------------------------------------------

# Lint with ESLint (eslint-config-expo).
lint:
    bun run lint

# Lint and auto-fix what can be fixed.
lint-fix:
    bun run lint:fix

# Format every file with Prettier.
format:
    bun run format

# Verify formatting without writing changes.
format-check:
    bun run format:check

# Generate Expo's route and env types (.expo/types, expo-env.d.ts), then type-check.
typecheck:
    bunx expo customize tsconfig.json
    bun run typecheck

# Run the jest test suite.
test:
    bun run test

# Every check CI runs.
check: lint format-check typecheck test export-web

# --- Build -------------------------------------------------------------------

# Export the static web app (PWA) to dist/.
export-web:
    bun run export:web

# Build the web image (Caddy + the export) and smoke-test it on http://localhost:8080.
web-image: export-web
    docker build --build-context site=dist --tag everycode-web:local web
    docker rm --force everycode-web > /dev/null 2>&1 || true
    docker run --detach --rm --name everycode-web --read-only --tmpfs /data --tmpfs /config --publish 8080:8080 everycode-web:local
    sleep 2
    bash web/smoke.sh http://localhost:8080 dist

# Run a fastlane lane, e.g. `just fastlane android build type:apk output:build/everycode.apk`.
# Prebuild the platform first (`just prebuild android`). Uses the newest Xcode in /Applications:
# an older `xcode-select` choice cannot link against the current macOS SDK.
fastlane *args:
    DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}" LANG=en_US.UTF-8 FASTLANE_SKIP_UPDATE_CHECK=1 FASTLANE_OPT_OUT_USAGE=1 bundle exec fastlane {{args}}

# Generate the native project for one platform (ios or android) from app.json.
prebuild platform:
    bunx expo prebuild --platform {{platform}} --clean

# Regenerate every app, splash and web icon from assets/brand/*.svg.
icons:
    bun run icons
