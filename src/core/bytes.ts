/**
 * Byte utilities for the Detail screen's Text and Bytes sections (DESIGN.md, Detail 4–5):
 * UTF-8 and Latin-1 conversion, hex rows, Base64, binary rows, and hidden-character display.
 * Pure TypeScript: no Buffer, btoa or TextDecoder, so it runs the same in Hermes, browsers
 * and Node.
 */

// ---------------------------------------------------------------------------------------------
// Text encodings

/** Encodes a string as UTF-8. Lone surrogates become U+FFFD. */
export function utf8Encode(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let cp = text.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < text.length) {
      const lo = text.charCodeAt(i + 1);
      if (lo >= 0xdc00 && lo <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00);
        i++;
      } else {
        cp = 0xfffd;
      }
    } else if (cp >= 0xd800 && cp <= 0xdfff) {
      cp = 0xfffd;
    }
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else
      out.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 63),
        0x80 | ((cp >> 6) & 63),
        0x80 | (cp & 63)
      );
  }
  return Uint8Array.from(out);
}

/** Decodes UTF-8, replacing each invalid sequence with U+FFFD. */
export function utf8Decode(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i];
    let cp = -1;
    let need = 0;
    if (b < 0x80) {
      cp = b;
    } else if (b >= 0xc2 && b <= 0xdf) {
      cp = b & 0x1f;
      need = 1;
    } else if (b >= 0xe0 && b <= 0xef) {
      cp = b & 0x0f;
      need = 2;
    } else if (b >= 0xf0 && b <= 0xf4) {
      cp = b & 0x07;
      need = 3;
    }
    if (cp < 0) {
      out += '�';
      i++;
      continue;
    }
    let j = 1;
    for (; j <= need; j++) {
      const c = bytes[i + j];
      if (c === undefined || (c & 0xc0) !== 0x80) break;
      cp = (cp << 6) | (c & 0x3f);
    }
    const overlong = (need === 2 && cp < 0x800) || (need === 3 && (cp < 0x10000 || cp > 0x10ffff));
    if (j <= need || overlong || (cp >= 0xd800 && cp <= 0xdfff)) {
      out += '�';
      i += j <= need ? j : need + 1;
      continue;
    }
    out += String.fromCodePoint(cp);
    i += need + 1;
  }
  return out;
}

/** True when the bytes are well-formed UTF-8. */
export function isValidUtf8(bytes: Uint8Array): boolean {
  return bytesEqual(utf8Encode(utf8Decode(bytes)), bytes);
}

/** Decodes ISO-8859-1: every byte maps to the code point of the same value. */
export function latin1Decode(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += String.fromCharCode(b);
  return out;
}

/** Encodes ISO-8859-1. Characters above U+00FF become '?'. */
export function latin1Encode(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    out[i] = c > 0xff ? 0x3f : c;
  }
  return out;
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

// ---------------------------------------------------------------------------------------------
// Hex

function hex2(b: number): string {
  return (b < 16 ? '0' : '') + b.toString(16).toUpperCase();
}

/** Uppercase hex, bytes separated by `separator` (default a space). */
export function toHex(bytes: Uint8Array, separator = ' '): string {
  return Array.from(bytes, hex2).join(separator);
}

/** Parses hex, ignoring whitespace, colons and dashes. Throws on odd length or bad digits. */
export function fromHex(hex: string): Uint8Array {
  const clean = hex.replace(/[\s:-]/g, '');
  if (clean.length % 2 !== 0 || /[^0-9a-f]/i.test(clean)) throw new Error('Invalid hex');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export interface HexRow {
  /** Offset of the row's first byte, as hex (at least 4 digits). */
  offset: string;
  /** The row's bytes as hex pairs, padded with spaces to a full row so columns align. */
  hex: string;
  /** The row's bytes as ASCII, non-printables as '·'. Not padded: the UI right-aligns it. */
  ascii: string;
}

export type BytesPerRow = 8 | 16;

/** Printable ASCII for the hex dump's text column. */
export function asciiColumn(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '·';
  return out;
}

/** Offset digits for a dump of `length` bytes: 4, or more for payloads over 64 KiB. */
function offsetWidth(length: number): number {
  return Math.max(4, Math.max(length - 1, 0).toString(16).length);
}

/** Hex dump rows: offset, padded hex, ASCII. */
export function hexRows(bytes: Uint8Array, perRow: BytesPerRow = 16): HexRow[] {
  const rows: HexRow[] = [];
  const width = offsetWidth(bytes.length);
  const hexWidth = perRow * 3 - 1;
  for (let i = 0; i < bytes.length; i += perRow) {
    const chunk = bytes.subarray(i, i + perRow);
    rows.push({
      offset: i.toString(16).toUpperCase().padStart(width, '0'),
      hex: toHex(chunk).padEnd(hexWidth, ' '),
      ascii: asciiColumn(chunk),
    });
  }
  return rows;
}

/** Characters between the offset and the bytes, and the minimum between bytes and ASCII. */
export const HEX_GAP = 2;

/** Monospace characters one hex row needs: offset, gap, hex, minimum gap, ASCII column. */
export function hexRowWidth(perRow: BytesPerRow, length = 0): number {
  return offsetWidth(length) + HEX_GAP + (perRow * 3 - 1) + HEX_GAP + perRow;
}

export interface HexLayout {
  perRow: BytesPerRow;
  /** True when even 8 bytes per row does not fit, so the block scrolls sideways. */
  scroll: boolean;
}

/**
 * 16 bytes per row when the whole row fits in `availableChars` monospace characters,
 * otherwise 8; scroll only if even 8 does not fit (DESIGN.md, Detail 5).
 */
export function hexLayout(availableChars: number, length = 0): HexLayout {
  if (availableChars >= hexRowWidth(16, length)) return { perRow: 16, scroll: false };
  return { perRow: 8, scroll: availableChars < hexRowWidth(8, length) };
}

// ---------------------------------------------------------------------------------------------
// Base64

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Standard Base64 with padding. */
export function toBase64(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += B64[n >> 18] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = bytes[i] << 16;
    out += B64[n >> 18] + B64[(n >> 12) & 63] + '==';
  } else if (rest === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    out += B64[n >> 18] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + '=';
  }
  return out;
}

/** Decodes standard or URL-safe Base64, with or without padding. Throws on bad input. */
export function fromBase64(text: string): Uint8Array {
  const clean = text.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (/[^A-Za-z0-9+/]/.test(clean) || clean.length % 4 === 1) throw new Error('Invalid Base64');
  const out: number[] = [];
  let buf = 0;
  let bits = 0;
  for (const ch of clean) {
    buf = (buf << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buf >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

// ---------------------------------------------------------------------------------------------
// Binary

export interface BinaryRow {
  offset: string;
  /** Each byte as eight bits, separated by spaces. */
  bits: string;
}

export function binaryRows(bytes: Uint8Array, perRow = 4): BinaryRow[] {
  const rows: BinaryRow[] = [];
  const width = offsetWidth(bytes.length);
  for (let i = 0; i < bytes.length; i += perRow) {
    rows.push({
      offset: i.toString(16).toUpperCase().padStart(width, '0'),
      bits: Array.from(bytes.subarray(i, i + perRow), (b) => b.toString(2).padStart(8, '0')).join(
        ' '
      ),
    });
  }
  return rows;
}

/** Bytes per binary row that fit `availableChars` (at least 1). */
export function binaryBytesPerRow(availableChars: number, length = 0): number {
  const room = availableChars - offsetWidth(length) - HEX_GAP + 1;
  return Math.max(1, Math.floor(room / 9));
}

// ---------------------------------------------------------------------------------------------
// Hidden characters

/** Shown for a line feed; the line break itself is kept after it. */
export const NEWLINE_GLYPH = '↵';

/**
 * The visible stand-in for an invisible character, or null if it is shown as itself.
 * C0 controls map to the Control Pictures block (GS 0x1D → ␝), DEL to ␡; LF is ↵.
 */
export function controlGlyph(ch: string): string | null {
  const c = ch.charCodeAt(0);
  if (ch === '\n') return NEWLINE_GLYPH;
  if (c < 0x20) return String.fromCharCode(0x2400 + c);
  if (c === 0x7f) return '␡';
  if (c === 0x80 || (c > 0x80 && c < 0xa0)) return '·';
  if (c === 0xa0) return '⍽';
  if (c === 0x200b || c === 0x200c || c === 0x200d || c === 0x2060 || c === 0xfeff) return '·';
  return null;
}

/**
 * The text with hidden characters made visible: ↵ for newlines (the line break is kept), GS
 * as ␝, other controls as their Control Pictures glyphs.
 */
export function visibleText(text: string): string {
  let out = '';
  for (const ch of text) {
    const g = controlGlyph(ch);
    if (g === null) out += ch;
    else out += ch === '\n' ? g + '\n' : g;
  }
  return out;
}

export type SpanRole = 'key' | 'value' | 'punct';

export interface Span {
  /** UTF-16 offsets into the original text, end exclusive. */
  start: number;
  end: number;
  role: SpanRole;
  /** The span holds a secret (a password or OTP seed) the UI masks until revealed. */
  secret?: boolean;
}

export interface TextSegment {
  /** Display text, hidden characters already made visible. */
  text: string;
  role: SpanRole | 'plain';
  /** The segment is a stand-in glyph for a hidden character. */
  control: boolean;
  secret: boolean;
}

/**
 * Splits text into display segments for the highlighted raw-text view: each carries the role
 * of the span it falls in (or 'plain'), and hidden characters become their own `control`
 * segments with a visible glyph. Spans may be unsorted; overlaps resolve to the later span.
 */
export function highlightSegments(text: string, spans: readonly Span[] = []): TextSegment[] {
  const roles: (Span | undefined)[] = new Array(text.length);
  for (const s of spans) {
    for (let i = Math.max(0, s.start); i < Math.min(text.length, s.end); i++) roles[i] = s;
  }
  const out: TextSegment[] = [];
  const push = (t: string, role: TextSegment['role'], control: boolean, secret: boolean) => {
    const last = out[out.length - 1];
    if (last && !control && !last.control && last.role === role && last.secret === secret) {
      last.text += t;
    } else {
      out.push({ text: t, role, control, secret });
    }
  };
  for (let i = 0; i < text.length; i++) {
    let ch = text[i];
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      ch = text.slice(i, i + 2);
    }
    const span = roles[i];
    const role = span ? span.role : 'plain';
    const secret = span?.secret ?? false;
    const g = controlGlyph(ch);
    if (g === null) push(ch, role, false, secret);
    else {
      push(g, role, true, secret);
      if (ch === '\n') push('\n', role, false, secret);
    }
    i += ch.length - 1;
  }
  return out;
}
