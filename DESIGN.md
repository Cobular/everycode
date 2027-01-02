# Design

> Locked 1 December 2026; revised 1 December 2026 for native controls, 13 December 2026
> for native lists, buttons and Material 3 Expressive shape on Android (see "Native
> first"), and 1 January 2027 for Scan's split view and the side safe areas. Visual
> reference: the Everycode design canvas (claude.ai artifact
> `WntRvMbSm9jAHkHuHA7VLE`). Every code drawn on the canvas is real and scannable. Where
> this file and the canvas disagree, this file wins. The canvas draws iOS in HTML, so its
> top bars, buttons, menus and controls are illustrations only: build them as described
> here, with native components.

## Native first

The app should feel like it was built for the platform it runs on. Four rules:

1. **Chrome is native.** Headers, toolbar buttons, search fields, menus, segmented
   controls, switches, sheets and tab bars are the platform's own components, never
   drawn by hand. On iOS 26 they get Liquid Glass for free; on Android they follow
   Material 3 Expressive. This file names chrome by component, not by pixel size.
2. **Type follows each platform's standard scale**, including the user's text size
   (Dynamic Type on iOS, font scale on Android). Web uses the iOS scale.
3. **Controls and lists are native too.** Buttons are the platform's own (SwiftUI on iOS,
   in Liquid Glass on iOS 26; Material 3 on Android). Screens that are only a
   grouped list of standard rows (Settings and its sub-screens) are built from the
   platform's list itself: a SwiftUI Form on iOS, a Material 3 Expressive list on Android.
   Screens that mix a list with their own content (Detail, the Editor) follow the same
   list shape per platform. Web draws the iOS look.
4. **Quiet by default.** One filled button per screen at most. The accent tints
   interactive text and icons; it is not a background for chips, tiles or badges. Plain
   secondary text beats a pill.

Pixel specs in this file apply to content only: code tiles, the hex view, Show code.
The wide layout (iPad landscape and web) keeps its own pane bars, since panes have no
native header.

## Layout and navigation

- **Phone:** three tabs in the native tab bar (Liquid Glass on iOS 26, a Material
  navigation bar on Android): **Scan**, **Library**, **Create**. Scan is the launch tab.
  On iOS 26 the tab bar minimises as a list scrolls down and returns on the way back up.
- **Headers:** Library and Create have a native large-title header that collapses on
  scroll. Detail, the Editor, the Format picker and Settings use the native header with
  toolbar buttons. Scan and Show code have no header.
- **Wide** (iPad and Android tablets in landscape, browsers 1024 px and wider): three panes. A sidebar with
  Scan, Library, Create, filters with counts and Settings; then the library list; then
  the detail of the selected code. Scan puts the camera and its results in place of the
  last two (see Scan › Split view). Narrower windows use the phone layout.
- **Unfolded phone** (iPhone Duo and Android foldables): the phone layout, with Scan and the
  Editor split in two halves that meet at the fold. An iPhone splits in landscape, from 840
  wide. Many Android foldables open nearly square, so there it is from 720 wide, unless the
  window is clearly taller than wide. Folding or turning it keeps what is open and typed.
- **Side safe areas:** content, and what a row swipes open, stays clear of the left and right
  safe areas. An iPhone Duo keeps the clock, the toolbar buttons and the tab bar in a rail
  down its right side. A sheet goes by its own safe area: folded, it reaches under the
  rail; unfolded, it is clear of it. Scan's result sheet covers the rail, so upright it uses its
  full width.
- **Settings** opens from a gear button in Library's toolbar (the sidebar on wide
  layouts): a sheet on iOS and web, a full screen with a back arrow on Android.
- **Show code** is a full-screen modal over everything.

## Visual system

**Type.** The system font (SF Pro on Apple platforms, Roboto on Android, the system
stack on web). Raw text, bytes and identifiers use the system monospace (SF Mono).
Screens use semantic text styles, which map to each platform's own scale:

| Style | iOS and web (Apple text style) | Android (Material 3 type scale) |
| --- | --- | --- |
| Large title | Large Title 34 | Headline Large 32 |
| Title 1 (Detail's name) | Title 1 28, bold | Headline Medium 28 |
| Title 2 | Title 2 22 | Headline Small 24 |
| Title 3 | Title 3 20 | Title Large 22 |
| Headline (row titles, the filled button) | Headline 17 semibold | Title Medium 16 medium |
| Body (rows, values, buttons) | Body 17 | Body Large 16 |
| Callout | Callout 16 | Body Large 16 |
| Subheadline | Subheadline 15 | Body Medium 14 |
| Footnote (secondary lines, footers) | Footnote 13 | Body Small 12 |
| Caption 1 | Caption 1 12 | Body Small 12 |
| Caption 2 | Caption 2 11 | Label Small 11 |

Each style carries its platform line height and tracking. Text scales with the user's
text size: on iOS each style follows its Dynamic Type ramp. Emphasis is semibold on iOS
and medium on Android, used sparingly. Monospace blocks use the Footnote size in the
system monospace; the hex view keeps its fixed size so 16 bytes fit a row.

**Section headers** follow each platform's grouped lists. iOS 26 and web: title case
("Scan History"), Headline in the secondary colour, lined up with the row text, as in the
system Settings app. Android: Material's sentence-case label (Subheadline, medium) in the
primary colour. Copy is written in sentence case and converted for Apple platforms.

**Colour, light (iOS and web).** Background `#F2F2F7`; cards `#FFFFFF`; primary text
`#000000`; secondary text `#6C6C70`; values `#3A3A3F`; separators `#E0E0E5`; control fill
`#EEEFF3`; search field `#E3E3E8`. Accent: iOS system blue `#007AFF`, accent tint = accent
at 12% alpha.
Success green `#1F7A3A` (switches use `#34C759`). Destructive `#D70015`.

**Colour, dark (iOS and web).** Background `#000000`; cards `#1C1C1E`; raised fill
`#2C2C2E`; selected segment `#636366`; primary text `#FFFFFF`; secondary `#98989F`;
values `#C7C7CC`; separators `#38383A`. Accent: system blue's dark variant `#0A84FF`, for
tint and filled buttons alike, accent tint at 16% alpha. Destructive `#FF6961`.

**Colour, Android.** Material 3 colour roles from the user's wallpaper (Material You)
on Android 12 and later, seeded from the accent on older versions: background and cards
from the surface roles, the accent from `primary`, tints from `primaryContainer`.

**Accent use.** Tint for interactive text and icons (links, row actions, copy buttons,
the selected tab). At most one filled accent button per screen, for the main action.
Everything else is a plain or tinted button. No accent-filled chips, tiles or badges.

**Shape.** Custom lists take their measurements from the platform's own list, so they
sit beside native ones (Settings) without a seam. iOS and web: grouped and hero cards 26
radius, cards 16 from the screen edge, rows 52 tall with text 20 in, and hairlines inset
20 at both ends. Android is Material 3 Expressive's segmented list: each row is its own
surface, 2 apart, with 4 inner corners and 20 on the list's outer corners (Material's
spec says 16; 20 matches the native list Settings uses), no hairlines, a ripple on press,
rows 56 tall with text 16 in, cards 16 from the screen edge, hero cards 28. A row that opens
something has no chevron, and the whole of a switch's row is the switch. Code
thumbnails 10, tiles 20. Buttons are capsules on iOS and web, Material shapes on Android.
Section headers and footers line up with the row text. Native components keep their own
shapes.

**Glass.** On iOS 26 every control is Liquid Glass: the native chrome, every button and
the scan result sheet. Before iOS 26, camera controls are a
dark blur (`rgba(40,40,44,0.55)`) and buttons are the system's bordered styles.

**Choices, Android.** Everything to touch is at least 48.

- A few short options: segmented buttons. Where a label doesn't fit its segment beside the
  check mark (a long one, or large text), filter chips, which wrap.
- Up to 10 options: a menu at the end of the row, tapped anywhere.
- More (QR sizes): a dialog of radio buttons, open at the current one.
- Questions and errors: Material's alert dialog, never React Native's Alert.
- Icons keep their size in large text.

**Icons.** SF Symbols on iOS, Material Symbols on Android, and a matching outline set
drawn in the style of SF Symbols on web.

**Copy.** Minimal. No explanatory footnotes; a label should explain itself. A code's
secondary line is always `<format> · <type>`, for example `QR Code · Wi-Fi` or
`Code 128 · Text · created`.

## Speed

- A screen opens with its content in its first frame. Detail shows the code its list
  already loaded; it never pushes blank and fills in.
- A code is drawn once, however many places and sizes show it. List thumbnails draw
  after their row appears, one at a time, so scrolling and transitions keep their frames.
- Screen transitions are the platform's own (the iOS push; Android's system transition).

## Dark mode

- Follows the system setting, with an override in Settings (System, Light, Dark). The override
  covers what the system draws for the app too, such as Android's dialogs.
- Codes always sit on a white tile, because scanners need dark bars on a light
  background. A code is never inverted or recoloured by the theme.
- Show code stays white in dark mode for the same reason.
- Scan looks the same in both modes; it is already dark.

## Screens

### Scan

- The camera fills the screen. Every code in frame gets a rounded outline with a small
  `<format> · <type>` chip above it. An outline fades in when its code is first read
  and glides to each new reading, so it follows the code instead of jumping.
- **Top bar:** torch on the left; an "All formats" filter in the middle; scan from a
  photo on the right.
- **Above the result card:** a Batch toggle on the left (Android: it fills, with a check,
  while on); zoom on the right.
- **Zoom:** as in the phone's camera app. Pinch the frame, and zoom follows the fingers
  from where it is, up to 10×. One button for each lens the phone has (.5 / 1× / 5), plus
  2× where no lens is near it; Android does not name its lenses, so there it is the
  widest, 1×, 2 and 5. The active button shows the live value ("2.4×"). A tap glides to
  that lens, and its button and value change at once. Hold the buttons, or drag along them, for a fine scale: on iOS the scale
  slides under a fixed mark, on Android the mark follows the finger. A light tick at each
  lens. To VoiceOver and TalkBack it is one adjustable control. Under Reduce Motion a tap
  jumps instead of gliding.
- **Focus:** tap the frame to focus there: a yellow square on iOS, a white circle on
  Android, edged dark so it shows on white paper. A tap on a code that is waiting to be
  picked, or whose sheet is down, goes to the code instead.
- **Result sheet** (single mode): rises over the camera when a code is read and sizes to
  its content. The camera keeps scanning, and the frame and the controls stay usable. On
  iOS it is a native SwiftUI sheet, in Liquid Glass on iOS 26, following the theme (opaque
  white before iOS 26). On Android it is a card docked above the navigation
  bar: Material's bottom sheet is modal and would block the camera and the Batch and zoom
  controls. It shows:
  - the type's icon, the code's name and `<format> · <type>`
  - the type's actions, which change with the content: the main one is the screen's
    one filled button (Join for Wi-Fi, Open for links, Add for contacts), then up to
    two plain ones (Copy password, Copy link…) and Details
  - a footer line "Saved to Library · Add label".
  Swipe it down and it stays down, as a pill above the tab bar naming the code; tap the
  pill (or a code in the frame) to bring it back. Codes read meanwhile wait behind the
  pill instead of raising the sheet. The Batch toggle and zoom ride just above it.
- **Batch mode:** the sheet becomes a running tray ("Batch · 4 codes") listing each code
  with its format and a repeat counter (×3), plus Done.
- **Several codes in frame** (single mode): each code gets a numbered outline, and the
  sheet lists them all. Tap a code in the frame or in the list to select it, then Open
  it or Save all. Batch mode skips this step and saves them all.
- **From a photo:** the photo takes the camera's place, whole, between the top bar and the
  sheet, and its codes get the same outlines. A spinner holds the sheet while it is read,
  then the card, list or tray as usual, or "No code found". The sheet is opaque here: the black
  around the photo would turn light glass grey. Close (in the torch's place) or
  swiping the sheet away goes back to the camera. A pasted or dropped image opens the same
  way.
- **Split view** (an unfolded phone, and the wide layout): the camera on one side
  and its results on the other, in place of the result sheet, so neither covers the other. On an
  unfolded phone each takes half, and the camera ends at the fold; folding it brings the sheet
  back with the same result. In the wide layout the results take the right 38%, between 360 and
  440. The camera side keeps the top bar, Batch and zoom. The results side follows the theme and
  scrolls. An unfolded Android phone has its status bar over both halves, so there the camera
  starts below it. The results side shows:
  - one code: its icon, name and `<format> · <type>`; the main action and Copy; a card with the
    parsed fields (secrets masked), ending in Details; then "Saved to Library · Add label". An
    unfolded phone shows the first three fields; the wide layout shows them all, and the text.
  - several codes: "2 codes in view", the numbered list, then Open and Save all
  - batch: "Batch · 5 codes" with Done, and each code with its thumbnail and repeat counter
  - **Recent** under all but a running batch: the codes used last, as rows that open Detail. It
    is all there is until a code is read, and it is hidden while the library is locked. With an
    empty library it says "No codes yet".
- **Camera permission:** before asking, the screen explains in one line that codes are
  read on the phone and nothing is uploaded, with "Allow camera" and "Scan a photo
  instead". If the camera was denied: "Camera access is off" with "Open Settings".
- Haptic tick on each new code. Sound off by default.

### Library

- Native large-title header. Toolbar: gear (Settings) on the left; Select and a filter
  menu on the right.
- The header's native search field covers text, names and notes.
- The filter menu holds the filters (All, Scanned, Created, Starred, Wi-Fi, Links,
  Products), the sort order, and Export library. Its icon fills in while a filter other
  than All is on.
- Rows are grouped by Today, Yesterday, This week, then month. Each row has:
  - a white thumbnail tile with the code
  - the name, and `<format> · <type>` underneath
  - the time, plus a star or a plain repeat counter (×3) when set. At the accessibility text
    sizes these go under the secondary line, and the lines wrap to two.
- Swipe left to delete, right to star. Long-press for Show code.
- **Empty state:** the icon in grey, "No codes yet", "Codes you scan or create land
  here.", then Scan a code, Create one, and Import a backup.

### Detail

Native header: back, then toolbar buttons **Edit** (pencil), **Star**, **Share**. Then,
in order:

1. **Hero card:**
   - a clean re-render of the code on white; tapping it does the same as Show code
   - one secondary line with the format, version and size, and error correction, for
     example `QR Code · v6 · 41×41 · EC M`
   - Show code (filled) and Share image (plain).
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

- Native large-title header.
- **Start with a data type:** a 3-column grid of tiles, each an icon in the accent and
  a plain label (no tinted icon backgrounds). Text, Link, Wi-Fi, Contact, Event, Email,
  Phone, Message, Location, Product no., GS1 data, Raw bytes. This screen's layout is
  still being explored.
- **Start with a format:** a horizontal strip of common formats with real thumbnails,
  then "Browse all formats" with the count.
- **Made recently**, with a Duplicate action.

### Editor

- Native header: Cancel, a title, and Save (the platform's confirm button). Closing with
  unsaved changes (Cancel, a swipe down, Android's Back) asks first: an action sheet on iOS,
  a dialog on Android and web.
- The title is the type ("Wi-Fi network") for a new code, "Edit code" otherwise.
- **A page or a sheet:** on iPad and iPhone Duo the Editor is a page of its own, however the
  device is held or folded. On other iPhones it is a sheet. Android and web: a page.
- Order: preview, the type's fields, Name, Symbol, Payload, actions. What the code says comes
  before what it is called.
- **Side by side** (an unfolded phone, and the wide layout): the preview takes the left half, and
  the rest, in the same order, scrolls in the right half. The code is as large as its half allows,
  up to 420 (520 wide for a linear one), and centred. While the keyboard is up it moves and
  shrinks to stay in view above it.
- **Live preview card:** the code plus one secondary line with the format, version and
  size, and error correction. Until there is a code to draw, the type's icon holds its place.
- **Type fields.** For Wi-Fi: Name, Password with a reveal button, Security (WPA/2/3 ·
  WEP · None), Hidden network.
- **Field rows:**
  - The whole row belongs to its field: a tap on the label or the padding focuses it.
  - iOS and web: label, then the value, both leading, with the values in one column. Large
    text and multiline fields put the label above. Android: the label above the value, in
    the primary colour while focused, as in Material's text fields.
  - A type with one field (Text, Link, Phone, Product no., Raw bytes) drops the row label:
    the section header is the label.
  - A new code opens with its first field focused.
  - Return goes to the next field and is Done on the last. iOS keypads have no Return, so
    they get a Next or Done button above the keyboard.
  - Each field gets its own keyboard, capitals and autofill. Names, passwords and serials
    are never autocorrected. A product number follows its format (an ISBN takes dashes
    and X).
- **Problems** show under the type's fields, never in an alert: secondary while a value is
  only too short and still being typed, destructive otherwise. Save stays off until the code
  can be drawn.
- **Picker row** (Choose a contact, Choose an event, Use current location): one row that
  fills the fields instead of typing them.
  - The first row of the type's fields card, above the first field, in the same list shape.
    A leading icon and a label, both in the accent; no chevron and no fill. iOS: an SF Symbol
    and Body, 52 tall. Android: a Material list item with a 24 icon, 56 tall, with a ripple.
  - Idle: `person.crop.circle` "Choose a contact" (Contact, Phone, Message, Email),
    `calendar` "Choose an event", `location` "Use current location".
  - Working: the platform's spinner takes the icon's place, the label stays, and the row
    ignores taps. The fields stay editable.
  - Access denied: "Contacts access is off", "Calendar access is off" or "Location access is
    off" in secondary, with "Open Settings" trailing in the accent. The whole row opens
    Settings, and goes back to idle when the app returns with access. A new Editor opens this
    way only if the system won't ask again (on Android it asks a second time after a first
    "Don't allow", and each time after "Only this time"). Web can't open the browser's
    settings, so it shows the label alone.
  - Nothing found: a notice at the foot of the screen ("Can’t find your location").
  - Use current location fills Latitude and Longitude to 6 decimals and leaves Place alone. The
    position is the OS's, precise or approximate as the person allowed.
  - Choose a contact:
    - Contact: replaces every field with the picked contact. The photo and the note stay out.
    - Phone: one number. Message and Email: one number or address, added to To.
    - iOS and Android 17 use the system's picker and ask for nothing. Android 16 and older ask
      for Contacts access once a contact is picked, to read that contact alone; a single number
      or address needs no access.
    - Contact file: a second row, "Choose a contact file" with the same icon, picks a .vcf file.
      It is under "Contacts access is off" on Android, and is the only row for Contact in
      browsers without a contact picker (all but Chrome on Android), where a .vcf file can also
      be dropped on the page.
    - Can't be done: the notices "Can’t open Contacts" and "Can’t read that file".
  - Choose an event opens a sheet, "Events", with search. A segmented switch shows Upcoming (from
    today to a year ahead, and what is still on) or Past (30 days, the latest day first); search
    looks through both. Rows are grouped by day (Today, Tomorrow, then dates): the calendar's
    colour as a dot, the title, and in secondary the time and place. Tapping one fills Title,
    Starts, Ends, All-day, Location and Notes, and closes the sheet. A repeating event fills the
    time that was tapped and does not repeat. The people in it stay out.
  - "Choose an .ics file" is the way in without calendar access: the sheet's first row, and a
    second picker row while access is off. On the web "Choose an event" opens a file itself. A
    file with several events lists them in the same sheet; one with none says "No events in that
    file" in a notice.
  - No picker on this platform: no row.
  - Large text: the label wraps and the row grows; "Open Settings" moves under the label.
  - A button to screen readers, read before the first field. Working is announced as busy.
    It is not part of the Return order. Tapping it puts the keyboard away, and nothing is
    focused after it fills the fields, so the result can be seen.
- **Dates** (an event's start and end, a GS1 expiry date) use the system's date picker:
  the compact picker in the row on iOS, Material's date and time dialogs on Android
  (typed, where the screen is too short for the calendar and the clock). An
  empty date shows "Add", and a tap anywhere in its row adds one. Web keeps a text field.
- **Event times** read the same in the Editor and on Detail.
  - A time that is not in the device's time names its zone by city, "London time", in Footnote,
    secondary, on its own line under the date. A time that is already right for the device
    shows nothing extra.
  - What counts is the clock on the event's own day, daylight saving included, not the zone's
    name. When only one of Starts and Ends is elsewhere (a flight), both name their zone.
  - Times written in UTC show in the device's time, with no label. Floating times (no zone)
    and all-day events never have one. All-day events end on their last day, not on the day
    after it that the code holds.
  - Dates follow the device's language, region and 12 or 24-hour clock, in automatic names,
    the Library and the scan history too.
- Choices with a few options (Security, Error correction) are native segmented
  controls; longer lists (Size) are native menus.
- **Name:** empty by default, with the automatic name shown as the placeholder.
- **Symbol:**
  - Format (opens the format picker, filtered to formats that can carry this data)
  - Error correction (L / M / Q / H, with its recovery percentage)
  - Size (Auto, or a version)
  - Colors
  - Quiet zone
- **Payload:** the exact text that will be encoded, editable, with its byte count below.
  Editing it updates the fields above. Every type has it, in the same place.
- **Actions**, all the platform's own tonal buttons: Share and Print, then Export with PNG,
  SVG and PDF.
- **Modes:**
  - New code: Save.
  - Editing a created code: Save, plus Save as copy.
  - Editing a scanned code: only Save as copy, with a one-line note that the original
    stays as scanned.

### Format picker

- Native header titled "Formats" with the count, the header's native search field, and
  a native segmented control (chips on Android): All, Scan & create, Create only.
- **Common** formats first, with thumbnails and a one-line use (QR Code: "Links,
  Wi-Fi, contacts, up to ~3 KB").
- Then every format grouped: 2D, Stacked, Retail & books, GS1, Industrial, Postal,
  Pharma & health.
- Each row says "Scan & create" or "Create only" in its secondary text.

### Settings

- Native header over the platform's own grouped list (a SwiftUI Form on iOS, a Material 3
  Expressive list on Android) with native switches and pickers. On iOS the sheet closes with the
  standard ✕ on the left, since changes apply as they are made; web has Done. The iOS header has
  no background of its own, so the list blurs under it, and in dark mode every page of the sheet
  uses the system's elevated greys (background `#1C1C1E`, cards `#2C2C2E`). On Android the list takes the app's own colours, so it matches the other lists.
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
- **Appearance:** Theme (System / Light / Dark), a native menu picker.
- **Privacy:** Lock library with Face ID ("with screen lock" on Android), with the footer "Everything stays on this
  device. No account, no analytics, no network calls."
- **Library:** Export library…, Import…, Delete all codes… (destructive).
- **About:** Version, Supported formats, Open-source licences, Privacy policy, Source code
  (AGPL-3.0).

### Wide layout extras (web and iPad)

- Drop or paste an image anywhere to scan every code in it. On Scan a single image opens like a
  photo.
- ⌘F searches; arrow keys move through the list.
- Scan in the sidebar opens the camera (webcam on web) with its results beside it, in place of
  the library list and the detail. Details, or a code in Recent, goes back to Library with that
  code open.
- The detail pane shows the code card next to the parsed fields, and the text and bytes
  next to the symbol table.

## Behaviour rules

- **Shared into Everycode.** Text, links, contacts (.vcf) and events (.ics) that another app
  shares, or a file opened with Everycode, become a new code.
  - The Editor opens filled in, over whatever was open, with no field focused. Nothing is saved
    until Save. Cancel goes back there, and an Editor with unsaved changes is as it was left.
    The library lock doesn't ask first.
  - Save opens the code on Detail. Over another Editor it goes back to that Editor instead, with
    the notice "Saved".
  - Several events: the Events sheet lists them, and the Editor opens with the one tapped.
    Several contacts: the first, with the notice "First of 3 contacts".
  - Nothing to open is a notice over the current screen, or over Scan when the share started the
    app: "Nothing to open", "Can’t read that file", "No events in that file", "Too long for a
    code". A file that takes a moment to come says "Opening…".
  - **Images** are scanned instead, as from a photo and with the source `share`, on a screen of
    their own over whatever was open. Close, Done or swiping the sheet away goes back there.
    Over a sheet (Settings, and the Editor where it is one) that screen is a sheet too, and so is
    Detail opened from it, with Close where Back would be.
    Several images are a batch: each shows as it is read, counted at the top ("2 of 5"), then the
    tray lists every code; "No code in 2 of 5" says how many had none.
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
  [Jackalope](packages/jackalope/README.md), our own library, adds DotCode, Han Xin and the
  4-state postal codes, with the same fields.
  - **Web:** `zxing-wasm`, with camera frames from `getUserMedia` and images from file,
    paste or drop.
  - **iOS and Android:** a local Expo module wrapping zxing-cpp's official iOS and
    Android libraries. It is fed by VisionCamera frame processors for live scanning
    and called directly for photos. This module, a small Wi-Fi join module
    (`modules/wifi`) and the system contact picker (`modules/contact-picker`) are the app's
    only native code.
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
  - iOS: Default (accent tile), Dark (near-black tile with a `#0A84FF` mark), Clear (glass)
    and Tinted (the mark takes the user's tint).
  - Android: adaptive (circle and squircle masks) and themed monochrome.
  - Web: a PWA install icon and favicons at 32 and 16 px, using the simple drawing.
