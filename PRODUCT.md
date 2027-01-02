# Product

> Locked 1 December 2026. Visual reference: the Everycode design canvas
> (claude.ai artifact `WntRvMbSm9jAHkHuHA7VLE`, private to the owner). This file and
> [DESIGN.md](DESIGN.md) are the source of truth; change them before changing the app.

## What it is

Everycode scans and creates nearly every barcode symbology there is, shows exactly what
is inside each one, and keeps everything in a private library on the device.

It is a clean, modern rebuild of the idea behind Aeiou's Android app _Barcode Generator_
(`com.blogspot.aeioulabs.barcode`): read and write almost any code, no ads, dead simple,
and a list of everything you have scanned. Everycode is its own product with its own
name, look and code. It does not copy that app's name, art or layout.

Platforms: iOS first, then Android and an installable web app (PWA), all from one
React Native / Expo codebase.

## Who it's for

People who want to know what a code actually says, and who keep codes they reuse:
loyalty and membership cards, tickets, Wi-Fi passwords, product numbers, shipping
labels. Also the curious: anyone who has wondered what a boarding pass, a GS1 label or
a postal barcode really contains.

## Principles

1. **Every code.** About 94 symbologies can be created and about 59 can be scanned. The
   format list never hides a format; it marks which ones can be scanned.
2. **Show what's really there.** Parsed fields come first, but the raw text, the bytes
   (hex, Base64, binary) and the decoder's metadata are always one scroll away. Nothing
   is guessed silently: an inferred value is labelled as inferred.
3. **Private by default.** Everything stays on the device. No account, no analytics, no
   network calls in v1.
4. **Native and quiet.** Platform conventions first: native controls everywhere,
   iOS 26 and Liquid Glass on iPhone, Material 3 Expressive on Android, the iOS look on
   web. Each platform's own type scale. One accent colour used as a tint, no ads, no
   upsells, minimal copy.
5. **Codes are sacred.** A code is always drawn dark on light, on a white tile, in
   every theme. Theming never inverts or recolours a code.

## v1 scope

- **Scan** live with the camera (single and batch), from a photo, or by pasting or
  dropping an image (web). Every code in frame is detected; when there are several the
  user picks one, or saves all of them in batch mode.
- **Library** of everything scanned and created: auto-saved, searchable, filterable
  (scanned, created, starred, by type), starred codes, notes, and a name for every code.
- **Detail** for every code:
  - a clean re-render of the code
  - parsed fields for known content types
  - the raw text with fields highlighted and hidden characters made visible
  - the bytes
  - the decoder's symbol metadata
  - your own scan history of that code
- **Create** from a data type (text, link, Wi-Fi, contact, event, email, phone,
  message, location, product number, GS1 data, raw bytes) or by starting from a format.
  Live preview, symbol options, and export to PNG, SVG or PDF, or print.
- **Edit**: created codes can be saved in place or saved as a copy. Scanned codes are
  never changed; editing one saves a new created code.
- **Show code**: full screen at maximum brightness, screen kept awake, swipe between
  starred codes. For use at a checkout or a gate.
- **Settings**:
  - scanning behaviour
  - quiet zone default
  - theme (system, light or dark)
  - Face ID lock for the library
  - export, import and delete-all for the library
  - version, licences and the AGPL source link
- **Light and dark mode**, phone and wide (iPad and web) layouts.

## Later

Tracked as issues labelled [`later`](https://github.com/crypt-o-graphic/everycode/issues?q=is%3Aissue+label%3Alater).

- Accounts and sync across devices.
- Add to Apple Wallet, through the owner's own pass-signing service once it is public.
- Our own reader for 4-state postal codes (USPS Intelligent Mail, Royal Mail,
  KIX, Australia Post, Japan Post).
- DotCode and Han Xin readers, written from their specifications.

## Not doing

- Ads, tracking, analytics, or any network call in v1 (no product look-ups).
- Accounts in v1.
- Gamification, streaks or nagging.

## Decisions

| Topic | Decision |
| --- | --- |
| Name | Everycode |
| iOS bundle ID | `com.crypt-o-graphic.everycode` |
| Android application ID | `com.crypt_o_graphic.everycode` (Android IDs cannot contain hyphens) |
| Repository | `github.com/crypt-o-graphic/everycode`, AGPL-3.0-or-later |
| EAS project ID | `aa961eec-977d-4d7d-87a8-fc10be489289` |
| Publisher | crypt-o-graphic, once its D-U-N-S number arrives |
| Web app | an `everycode.cobular.com` subdomain, served from the Buttercup cluster |
| Reading engine | zxing-cpp everywhere: zxing-wasm on web, a small native module on iOS and Android |
| Writing engine | bwip-js (pure JavaScript, runs in Hermes), rendered as SVG |
| Storage | Local only (expo-sqlite) |
| Scans | Every scan auto-saves; rescanning a code adds to its scan history instead of creating a new entry |
| Accent | iOS system blue (`#007AFF`, `#0A84FF` in dark mode) on iOS and web; Material You dynamic colour on Android |
| Icon | Direction D, "Four kinds" |
| Toolchain | Same shape as streetCryptid: Expo, bun, `eas build --local`, PR builds to the app-distribution server with a Discord thread per PR, conventional-commit releases |
