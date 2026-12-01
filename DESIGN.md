# Design

> Locked 1 December 2026. Visual reference: the Everycode design canvas
> (claude.ai artifact `WntRvMbSm9jAHkHuHA7VLE`). Every code drawn on the canvas is real
> and scannable. Where this file and the canvas disagree, this file wins.

## Layout and navigation

- **Phone:** three tabs in a floating glass tab bar (iOS 26 style): **Scan**,
  **Library**, **Create**. Scan is the launch tab.
- **Wide** (iPad landscape, browsers 1024 px and wider): three panes. A sidebar with
  Scan, Library, Create, filters with counts and Settings; then the library list; then
  the detail of the selected code. Narrower windows use the phone layout.
- **Settings** opens as a sheet from a gear button at the top left of Library (the
  sidebar on wide layouts).
- **Show code** is a full-screen modal over everything.

## Visual system

**Type.** The system font (SF Pro on Apple platforms, Roboto on Android, the system
stack on web). Raw text, bytes and identifiers use the system monospace (SF Mono).

| Use | Size / weight |
| --- | --- |
| Large title | 34 / bold |
| Detail title (editable name) | 28 / bold |
| Row title | 16 / medium |
| Body, row value | 16 / regular |
| Secondary line | 13 / regular |
| Section header | 13, uppercase, regular, letter-spacing 0.3 |
| Tab label | 10 / semibold |
| Monospace blocks | 12.5–13.5 |

**Colour, light.** Background `#F2F2F7`; cards `#FFFFFF`; primary text `#000000`;
secondary text `#6C6C70`; values `#3A3A3F`; separators `#E0E0E5`; control fill
`#EEEFF3`; search field `#E3E3E8`. Accent `#2F5BEA`, accent tint = accent at 12% alpha.
Success green `#1F7A3A` (switches use `#34C759`). Destructive `#D70015`.

**Colour, dark.** Background `#000000`; cards `#1C1C1E`; raised fill `#2C2C2E`; selected
segment `#636366`; primary text `#FFFFFF`; secondary `#98989F`; values `#C7C7CC`;
separators `#38383A`. Accent text and icons use **glow**, the accent mixed 38% toward
white, so they stay readable on dark. Filled accent buttons keep the plain accent with
white text. Destructive `#FF6961`.

**Shape.** Grouped cards 20 radius, hero cards 24, the result sheet 30, code thumbnails
10, tiles 20. Buttons are capsules. Screen margin 16; section header inset 32.

**Glass.** The tab bar is a floating capsule, 300 × 62, 24 above the bottom edge.
Top-bar buttons are 36 pt glass circles or capsules. On the camera, controls are dark
glass (`rgba(40,40,44,0.55)` with blur).

**Icons.** SF Symbols on iOS; a matching outline set on Android and web.

**Copy.** Minimal. No explanatory footnotes; a label should explain itself. A code's
secondary line is always `<format> · <type>`, for example `QR Code · Wi-Fi` or
`Code 128 · Text · created`.

## Dark mode

- Follows the system setting, with an override in Settings (System, Light, Dark).
- Codes always sit on a white tile, because scanners need dark bars on a light
  background. A code is never inverted or recoloured by the theme.
- Show code stays white in dark mode for the same reason.
- Scan looks the same in both modes; it is already dark.

## Screens

### Scan

- The camera fills the screen. Every code in frame gets a rounded outline with a small
  `<format> · <type>` chip above it.
- **Top bar:** torch on the left; an "All formats" filter in the middle; scan from a
  photo on the right.
- **Above the result card:** a Batch toggle on the left; zoom (.5 / 1× / 2) on the
  right.
- **Result card** (single mode):
  - an icon tile, the code's name and `<format> · <type>`
  - up to three actions; the first is filled with the accent and depends on the type
    (Join for Wi-Fi, Open for links, Add for contacts)
  - then "Details"
  - a footer line "Saved to Library · Add label".
- **Batch mode:** the card becomes a running tray ("Batch · 4 codes") listing each code
  with its format and a repeat counter (×3), plus Done.
- **Several codes in frame** (single mode): each code gets a numbered outline, and the
  card lists them all. Tap a code in the frame or in the list to select it, then Open
  it or Save all. Batch mode skips this step and saves them all.
- **Camera permission:** before asking, the screen explains in one line that codes are
  read on the phone and nothing is uploaded, with "Allow camera" and "Scan a photo
  instead". If the camera was denied: "Camera access is off" with "Open Settings".
- Haptic tick on each new code. Sound off by default.

### Library

- Large title, gear (Settings), Select, and a menu for sort and export.
- A search field covering text, names and notes, then filter chips: All, Scanned,
  Created, Starred, Wi-Fi, Links, Products.
- Rows are grouped by Today, Yesterday, This week, then month. Each row has:
  - a white thumbnail tile with the code
  - the name, and `<format> · <type>` underneath
  - the time, plus a star or a repeat counter when set.
- Swipe left to delete, right to star. Long-press for Show code.
- **Empty state:** the icon in grey, "No codes yet", "Codes you scan or create land
  here.", then Scan a code, Create one, and Import a backup.

### Detail

Top bar: back, then **Edit** (pencil), **Star**, **Share**. Then, in order:

1. **Hero card:**
   - a clean re-render of the code on white; tapping it does the same as Show code
   - pills for format, version and size, and error correction
   - Show code (filled) and Share image.
2. **Name** (editable in place, see Naming) and the type, for example "Wi-Fi network".
3. **Parsed fields** for the content type, with copy buttons and the type's main action
   (Join this network, Open link, Add to Contacts, Add to Calendar…). Secrets such as
   Wi-Fi passwords are masked until revealed.
4. **Text · N characters:** the raw text in monospace, with the parser's fields
   highlighted (keys in accent bold, values plain, punctuation secondary) and hidden
   characters made visible (`↵` for newlines, the GS character for GS1 separators).
   Copy text.
5. **Bytes · N:** a Hex / Base64 / Binary switch.
   - Hex rows show an offset, the bytes, then the ASCII text.
   - 16 bytes per row when the whole row fits, otherwise 8. Only scroll if even 8 does
     not fit.
   - The gap between the bytes and the ASCII stretches, and the ASCII is a fixed-width
     column against the right edge, so a short last row stays aligned.
6. **Symbol:** format, version and size, error correction, mask pattern, symbology
   identifier, content type, ECI, text encoding, structured append, mirrored and
   inverted. Values come from the decoder. Anything the decoder inferred says
   "(inferred)", for example "UTF-8 (inferred)".
7. **Scan history:** one row per time you scanned this exact code on this device, with
   the source (Camera, From a photo, Pasted).
8. **Notes.**
9. **Copy everything as JSON**, then **Delete**.

### Show code

- White, full screen. A close button, Rotate, and a menu.
- Name and `<format> · <data>` above a large render. 1D codes are drawn full width.
- Page dots: swipe between starred codes.
- Brightness goes to maximum and the screen stays awake while it is open. No on-screen
  note about it.
- "Add to Wallet" is designed but hidden until the pass service exists.

### Create

- **Start with a data type:** a 3-column grid of tiles. Text, Link, Wi-Fi, Contact,
  Event, Email, Phone, Message, Location, Product no., GS1 data, Raw bytes.
- **Start with a format:** a horizontal strip of common formats with real thumbnails,
  then "Browse all formats" with the count.
- **Made recently**, with a Duplicate action.

### Editor

- Top bar: Cancel, a title, and Save.
- The title is the type ("Wi-Fi network") for a new code, "Edit code" otherwise.
- **Live preview card:** the code plus pills for format, version and size, and error
  correction.
- **Name:** empty by default, with the automatic name shown as the placeholder.
- **Type fields.** For Wi-Fi: Name, Password with a reveal button, Security (WPA/2/3 ·
  WEP · None), Hidden network.
- **Symbol:**
  - Format (opens the format picker, filtered to formats that can carry this data)
  - Error correction (L / M / Q / H, with its recovery percentage)
  - Size (Auto, or a version)
  - Colors
  - Quiet zone
- **Payload:** the exact text that will be encoded, editable. Editing it updates the
  fields above.
- Share, PNG · SVG · PDF, Print.
- **Modes:**
  - New code: Save.
  - Editing a created code: Save, plus Save as copy.
  - Editing a scanned code: only Save as copy, with a one-line note that the original
    stays as scanned.

### Format picker

- Large title "Formats" with the count, a search field, and a switch: All, Scan &
  create, Create only.
- **Common** formats first, with thumbnails and a one-line use (QR Code: "Links,
  Wi-Fi, contacts, up to ~3 KB").
- Then every format grouped: 2D, Stacked, Retail & books, GS1, Industrial, Postal,
  Pharma & health.
- Each row carries SCAN and/or CREATE pills.

### Settings (sheet)

- **Scanning:**
  - Save every scan
  - Merge repeat scans
  - Haptic tick on scan
  - Sound on scan (off)
  - Open links straight away (off)
  - Start in batch mode (off)
  - Formats to look for
- **Creating:** Add quiet zone. There is no default format: each data type starts in
  its natural format (Wi-Fi and links as QR, product numbers as EAN-13), then
  remembers the last format picked for that type.
- **Appearance:** Theme (System / Light / Dark).
- **Privacy:** Lock library with Face ID, with the footer "Everything stays on this
  device. No account, no analytics, no network calls."
- **Library:** Export library…, Import…, Delete all codes… (destructive).
- **About:** Version, Supported formats, Open-source licences, Source code
  (AGPL-3.0).

### Wide layout extras (web and iPad)

- Drop or paste an image anywhere to scan every code in it.
- ⌘F searches; arrow keys move through the list.
- Scan in the sidebar opens the camera (webcam on web) in the detail pane.
- The detail pane shows the code card next to the parsed fields, and the text and bytes
  next to the symbol table.

## Behaviour rules

- **Auto-save.** Every scan saves to the library (a setting can turn this off).
- **Merge repeats.** Rescanning a code that is already in the library adds a row to its
  scan history and bumps its counter instead of creating a new entry. "Same code" means
  the same format and the same bytes.
- **Naming.**
  - Every code has a Name. It starts as an automatic name derived from the content:
    the Wi-Fi network name, the contact name, the event title, a boarding pass's route
    and seat, a link's host and path, a GTIN or ISBN, or otherwise the text itself.
  - Tap the name on Detail to rename it. Renaming works on scanned codes too, because
    the name is the user's label and does not change the code.
  - The editor has a Name field. Clearing the name returns to the automatic name.
- **Editing.** Scanned codes are immutable: editing one saves a new created code.
  Created codes can be saved in place or as a copy. Names, notes and stars can always
  be changed in place.
- **Several codes.** Single mode asks which code to open; batch mode saves every code
  it sees.

## Data model (v1, local)

- **Code**
  - `id`
  - `kind`: `scanned` or `created`
  - `format`: the canonical format id, mapping to both the zxing and the bwip-js names
  - `bytes`: the raw payload
  - `text`: the decoded text
  - `contentType`: `text`, `binary`, `gs1`, `iso15434` or `mixed`
  - `eci`: nullable
  - `symbol`: decoder metadata as JSON (version, ecLevel, mask, symbologyIdentifier,
    sequence, mirrored, inverted, extra)
  - `parsedType`: `wifi`, `url`, `vcard`, `mecard`, `vevent`, `gs1`, `bcbp`, `aamva`,
    `isbn`, `geo`, `tel`, `sms`, `email`, `otpauth`, `epc`, `swissqr` or `text`
  - `name`: nullable; null means use the automatic name
  - `notes`
  - `starred`
  - `renderOptions` for created codes (scale, error correction, version, colours,
    quiet zone, human-readable text)
  - `copiedFromId`: nullable; set when a scanned code was saved as a copy
  - `createdAt`, `updatedAt`
- **Scan**
  - `id`, `codeId`, `at`
  - `source`: `camera`, `photo`, `paste` or `share`
  - `quad`: the detected position

## Engines

- **Reading:** zxing-cpp on every platform, so all three show identical fields.
  - **Web:** `zxing-wasm`, with camera frames from `getUserMedia` and images from file,
    paste or drop.
  - **iOS and Android:** a local Expo module wrapping zxing-cpp's official iOS and
    Android libraries. It is fed by VisionCamera frame processors for live scanning
    and called directly for photos. This module and a small Wi-Fi join module
    (`modules/wifi`) are the app's only native code.
  - A spike on 30 Nov 2026 confirmed the fields: version, ecLevel, mask (via `extra`),
    symbology identifier, content type, bytes and ECI.
- **Writing:** `bwip-js` `toSVG`, rendered with react-native-svg on native and inline
  on web. It is pure JavaScript, so it runs in Hermes. About 94 symbologies, including
  postal, pharma, HIBC, GS1 composite, DotCode, Han Xin and Ultracode.
- **Parsers:** one pure TypeScript module per content type. Each returns fields plus
  the character spans used for highlighting the raw text.
- **Storage:** `expo-sqlite`. On web it uses OPFS, which needs COOP/COEP headers from
  the web server.

## App icon

Direction D, "Four kinds": a QR finder pattern, 1D bars, DotCode dots and stacked
(PDF417-style) rows, one per quarter. It is a white mark on an accent tile.

- **Sizes:** the full drawing is used down to 44 px. At 40 px and below it switches to
  a simpler drawing (four bars, four large dots, three stacked rows) so it stays crisp.
- **The bars quarter** has five bars with even, wider gaps so it doesn't blur when
  zoomed.
- **Appearances:**
  - iOS: Default (accent tile), Dark (near-black tile with a glow mark), Clear (glass)
    and Tinted (the mark takes the user's tint).
  - Android: adaptive (circle and squircle masks) and themed monochrome.
  - Web: a PWA install icon and favicons at 32 and 16 px, using the simple drawing.
