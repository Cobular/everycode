/**
 * The Detail screen's pure pieces (DESIGN.md, "Detail"): the Symbol table, the hex dump's
 * layout for a given width, scan-history and render-option rows, and "Copy everything as
 * JSON". Anything the decoder did not report but we worked out says "(inferred)".
 */
import {
  type BytesPerRow,
  hexLayout,
  type HexRow,
  hexRows,
  isValidUtf8,
  latin1Decode,
  toBase64,
  toHex,
} from './bytes';
import { formatName, getFormat } from './formats';
import { type Code, displayName, parseCode, type Scan, type ScanSource } from './model';
import { TYPE_NAMES } from './parsers/types';
import { parseUrl } from './parsers/url';
import { typeName } from './secondary-line';

export interface DetailRow {
  label: string;
  value: string;
}

/** Display only: automatic link names omit the scheme; custom names need not be links. */
export function wrapDetailName(name: string, automaticLink: boolean): string {
  if (!automaticLink) {
    // A user can also name a code with just the host and path, e.g. "docs.expo.dev/router".
    const url = /^[^./:?#\s]+\.[^/:?#\s]+[/:?#]/.test(name) ? `https://${name}` : name;
    if (!parseUrl(url)) return name;
  }
  // Keep runs such as "://" together, with an optional line break after the last delimiter.
  return name.replace(/[/.?&_-](?=[^/.?&_-])/g, '$&\u200b');
}

// ---------------------------------------------------------------------------------------------
// Symbol table

/** Character sets by ECI designator (AIM ECI assignments zxing-cpp knows). */
export const ECI_CHARSETS: Readonly<Record<number, string>> = {
  0: 'CP437',
  1: 'ISO-8859-1',
  2: 'CP437',
  3: 'ISO-8859-1',
  4: 'ISO-8859-2',
  5: 'ISO-8859-3',
  6: 'ISO-8859-4',
  7: 'ISO-8859-5',
  8: 'ISO-8859-6',
  9: 'ISO-8859-7',
  10: 'ISO-8859-8',
  11: 'ISO-8859-9',
  12: 'ISO-8859-10',
  13: 'ISO-8859-11',
  15: 'ISO-8859-13',
  16: 'ISO-8859-14',
  17: 'ISO-8859-15',
  18: 'ISO-8859-16',
  20: 'Shift JIS',
  21: 'Windows-1250',
  22: 'Windows-1251',
  23: 'Windows-1252',
  24: 'Windows-1256',
  25: 'UTF-16BE',
  26: 'UTF-8',
  27: 'US-ASCII',
  28: 'Big5',
  29: 'GB18030',
  30: 'EUC-KR',
  899: 'Binary',
};

const QR_RECOVERY: Readonly<Record<string, string>> = {
  L: '~7%',
  M: '~15%',
  Q: '~25%',
  H: '~30%',
};

const CONTENT_TYPE_NAMES: Readonly<Record<Code['contentType'], string>> = {
  text: 'Text',
  binary: 'Binary',
  gs1: 'GS1',
  iso15434: 'ISO 15434',
  mixed: 'Mixed',
};

/** What a render reports about the drawn symbol (for created codes). */
export interface RenderedSymbol {
  version?: string;
  modules?: { columns: number; rows: number };
  eclevel?: string;
}

function isQrFamily(code: Pick<Code, 'format' | 'symbol'>): 'qr' | 'microqr' | null {
  const z = code.symbol.zxingFormat ?? getFormat(code.format)?.zxing ?? '';
  if (z === 'QRCode' || code.format === 'qr' || code.format === 'gs1-qr') return 'qr';
  if (z === 'MicroQRCode' || code.format === 'microqr') return 'microqr';
  return null;
}

/** "4 · 33 × 33 modules" for QR and Micro QR versions; other formats as reported. */
export function versionLabel(
  code: Pick<Code, 'format' | 'symbol'>,
  version: string,
  modules?: { columns: number; rows: number }
): string {
  const v = version.trim();
  if (modules) return `${v ? `${v} · ` : ''}${modules.columns} × ${modules.rows} modules`;
  const family = isQrFamily(code);
  if (family === 'qr' && /^\d{1,2}$/.test(v)) {
    const n = 17 + 4 * Number(v);
    return `${v} · ${n} × ${n} modules`;
  }
  if (family === 'microqr' && /^M?[1-4]$/i.test(v)) {
    const n = 9 + 2 * Number(v.replace(/\D/g, ''));
    return `${v.toUpperCase().startsWith('M') ? v.toUpperCase() : `M${v}`} · ${n} × ${n} modules`;
  }
  // Data Matrix and the like report their size ("20x20"); rMQR names its version by it.
  const grid = /^(R?)(\d+)x(\d+)$/i.exec(v);
  if (grid) return `${grid[1] ? `${v} · ` : ''}${grid[2]} × ${grid[3]} modules`;
  return v;
}

/** "M · ~15% recoverable" for QR levels; other formats' levels as reported. */
export function errorCorrectionLabel(code: Pick<Code, 'format' | 'symbol'>, level: string): string {
  const l = level.trim();
  if (isQrFamily(code) && QR_RECOVERY[l.toUpperCase()]) {
    return `${l.toUpperCase()} · ${QR_RECOVERY[l.toUpperCase()]} recoverable`;
  }
  return l;
}

/**
 * The text encoding: the ECI's character set when there is one (the decoder's word), else
 * worked out from the bytes and marked "(inferred)".
 */
export function textEncodingLabel(
  code: Pick<Code, 'kind' | 'bytes' | 'text' | 'contentType' | 'eci'>
): string {
  if (code.eci !== null) return ECI_CHARSETS[code.eci] ?? `ECI ${code.eci}`;
  if (code.contentType === 'binary') return 'None (binary)';
  const inferred = (name: string) => (code.kind === 'created' ? name : `${name} (inferred)`);
  if (code.contentType === 'gs1' || code.contentType === 'iso15434') return inferred('ASCII');
  if (isValidUtf8(code.bytes)) return inferred('UTF-8');
  if (latin1Decode(code.bytes) === code.text) return inferred('ISO-8859-1');
  return 'Unknown';
}

const yesNo = (b: boolean | undefined) => (b ? 'Yes' : 'No');

/**
 * The Symbol table (DESIGN.md, Detail 6), in order: format, version and size, error
 * correction, mask pattern, symbology identifier, content type, ECI, text encoding,
 * structured append, mirrored, inverted. Scanned codes take values from the decoder; created
 * codes from the render. Rows that do not apply to the symbol (a mask on a 1D code) are left
 * out rather than shown empty.
 */
export function symbolRows(code: Code, rendered?: RenderedSymbol): DetailRow[] {
  const rows: DetailRow[] = [{ label: 'Format', value: formatName(code.format) }];
  const s = code.symbol;
  const scanned = code.kind === 'scanned';

  const version = scanned ? (s.version ?? '') : (rendered?.version ?? '');
  const modules = scanned ? undefined : rendered?.modules;
  if (version || modules) {
    rows.push({ label: 'Version & size', value: versionLabel(code, version, modules) });
  }

  const ec = scanned ? (s.ecLevel ?? '') : (code.renderOptions?.eclevel ?? rendered?.eclevel ?? '');
  if (ec) rows.push({ label: 'Error correction', value: errorCorrectionLabel(code, ec) });

  if (scanned && typeof s.mask === 'number') {
    rows.push({ label: 'Mask pattern', value: String(s.mask) });
  }
  if (scanned && s.symbologyIdentifier) {
    rows.push({ label: 'Symbology identifier', value: s.symbologyIdentifier });
  }
  rows.push({ label: 'Content type', value: CONTENT_TYPE_NAMES[code.contentType] ?? 'Text' });
  rows.push({
    label: 'ECI',
    value:
      code.eci === null
        ? 'None'
        : `${code.eci}${ECI_CHARSETS[code.eci] ? ` · ${ECI_CHARSETS[code.eci]}` : ''}`,
  });
  rows.push({ label: 'Text encoding', value: textEncodingLabel(code) });
  if (scanned) {
    const seq = s.sequence;
    rows.push({
      label: 'Structured append',
      value:
        seq && seq.size > 0
          ? `${seq.index + 1} of ${seq.size}${seq.id ? ` · id ${seq.id}` : ''}`
          : 'No',
    });
    rows.push({ label: 'Mirrored', value: yesNo(s.mirrored) });
    rows.push({ label: 'Inverted', value: yesNo(s.inverted) });
  }
  return rows;
}

// ---------------------------------------------------------------------------------------------
// Created codes: their render options

/** A created code's render options, as rows (Detail, "Created codes show their options"). */
export function renderOptionRows(options: Code['renderOptions']): DetailRow[] {
  const o = options ?? {};
  const rows: DetailRow[] = [];
  if (o.eclevel) rows.push({ label: 'Error correction', value: o.eclevel });
  rows.push({ label: 'Size', value: o.version ? o.version : 'Auto' });
  const bar = (o.barcolor ?? '000000').toUpperCase();
  const bg = (o.backgroundcolor ?? 'FFFFFF').toUpperCase();
  rows.push({ label: 'Colors', value: `#${bar} on #${bg}` });
  rows.push({ label: 'Quiet zone', value: o.quietZone === false ? 'No' : 'Yes' });
  if (o.includetext !== undefined) {
    rows.push({ label: 'Human-readable text', value: o.includetext ? 'Yes' : 'No' });
  }
  if (o.scale !== undefined) rows.push({ label: 'Scale', value: String(o.scale) });
  for (const [k, v] of Object.entries(o.extra ?? {})) {
    rows.push({ label: k, value: String(v) });
  }
  return rows;
}

// ---------------------------------------------------------------------------------------------
// Times

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function daysAgo(at: number, now: Date): number {
  return Math.round((startOfDay(now) - startOfDay(new Date(at))) / 86_400_000);
}

/** "9:41", "20:04": 24-hour clock, local time. */
export function clockTime(at: number): string {
  const d = new Date(at);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function dayMonth(at: number, now: Date): string {
  const d = new Date(at);
  const base = `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear() ? base : `${base} ${d.getFullYear()}`;
}

/**
 * A Library row's time, matching its date group: the clock time today and yesterday, the
 * weekday this week, then the date ("27 Nov", or "27 Nov 2025" in another year).
 */
export function rowTimeLabel(at: number, now: Date): string {
  const n = daysAgo(at, now);
  if (n <= 1) return clockTime(at);
  if (n < 7) return WEEKDAYS_SHORT[new Date(at).getDay()];
  return dayMonth(at, now);
}

/** A scan-history row's time: "Today, 9:41", "Yesterday, 20:04", "27 Nov, 18:02". */
export function scanTimeLabel(at: number, now: Date): string {
  const n = daysAgo(at, now);
  const day = n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : dayMonth(at, now);
  return `${day}, ${clockTime(at)}`;
}

export const SCAN_SOURCE_LABELS: Readonly<Record<ScanSource, string>> = {
  camera: 'Camera',
  photo: 'From a photo',
  paste: 'Pasted',
  share: 'Shared',
};

// ---------------------------------------------------------------------------------------------
// Hex dump layout

export interface HexDump {
  perRow: BytesPerRow;
  /** True when even 8 bytes a row does not fit the width, so the block scrolls sideways. */
  scroll: boolean;
  rows: HexRow[];
}

/**
 * The hex dump for a block `widthPx` wide in a monospace font whose characters are
 * `charWidthPx` wide: 16 bytes a row when the whole row fits, else 8, scrolling only if even
 * 8 does not fit (DESIGN.md, Detail 5).
 */
export function hexDump(bytes: Uint8Array, widthPx: number, charWidthPx: number): HexDump {
  const chars = charWidthPx > 0 ? Math.floor(widthPx / charWidthPx + 1e-6) : 0;
  const layout = hexLayout(chars, bytes.length);
  return { ...layout, rows: hexRows(bytes, layout.perRow) };
}

// ---------------------------------------------------------------------------------------------
// "Copy everything as JSON"

/** Everything Detail shows about a code, as pretty-printed JSON. */
export function codeJson(code: Code, scans: readonly Scan[], now = new Date()): string {
  const parsed = parseCode(code, now);
  const iso = (ms: number) => new Date(ms).toISOString();
  const doc = {
    name: displayName(code),
    autoName: code.autoName,
    kind: code.kind,
    format: { id: code.format, name: formatName(code.format) },
    type: { id: code.parsedType, name: TYPE_NAMES[code.parsedType], label: parsed.label },
    fields: parsed.fields.map((f) => ({
      key: f.key,
      label: f.label,
      value: f.value,
      ...(f.note ? { note: f.note } : {}),
      ...(f.zone ? { zone: f.zone } : {}),
    })),
    text: code.text,
    bytes: { length: code.bytes.length, hex: toHex(code.bytes), base64: toBase64(code.bytes) },
    contentType: code.contentType,
    eci: code.eci,
    textEncoding: textEncodingLabel(code),
    symbol: code.symbol,
    ...(code.renderOptions ? { renderOptions: code.renderOptions } : {}),
    notes: code.notes,
    starred: code.starred,
    scans: scans.map((s) => ({ at: iso(s.at), source: s.source })),
    createdAt: iso(code.createdAt),
    updatedAt: iso(code.updatedAt),
  };
  return JSON.stringify(doc, null, 2);
}

// ---------------------------------------------------------------------------------------------
// Show code

/**
 * Show code's line under the name: `<format> · <data>`. Plain text and book numbers show the
 * data itself (one line, hidden characters dropped); structured content, which may hold a
 * secret such as a Wi-Fi password, shows its type instead.
 */
export function showCodeLine(code: Pick<Code, 'format' | 'parsedType' | 'text'>, max = 40): string {
  let data = typeName(code.parsedType, code.text);
  if (code.parsedType === 'text' || code.parsedType === 'isbn') {
    const flat = code.text.replace(/[\x00-\x1f\x7f]+/g, ' ').trim();
    data = flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
  }
  return [formatName(code.format), data].filter(Boolean).join(' · ');
}
