/**
 * Drawing codes (DESIGN.md, "Engines", Writing): bwip-js `toSVG` from the generic build, which
 * is plain JavaScript with no canvas, zlib or Node imports, so the same code runs in Hermes, on
 * the web and in Jest. Codes are sacred: they are always drawn dark on light, and colours that
 * would invert or wash out a code fall back to black on white.
 */
import { toSVG } from 'bwip-js/generic';

import { isValidUtf8, latin1Decode } from './bytes';
import { mod43CheckChar } from './checksums';
import {
  bwipEncoding,
  checkInput,
  code39Basic,
  expandUpce,
  getFormat,
  type FormatEntry,
  type InputProblem,
} from './formats';
import type { Code, RenderOptions } from './model';
import { parseGs1Raw, toGs1Hri } from './parsers/gs1';

export const DEFAULT_BAR_COLOR = '000000';
export const DEFAULT_BACKGROUND_COLOR = 'FFFFFF';
/** bwip-js points per unit of `scale`; SVG sizes are in these units. */
export const DEFAULT_SCALE = 2;
/** The least contrast (WCAG ratio) a code's colours may have: AA for body text. */
export const MIN_CODE_CONTRAST = 4.5;

export type RenderProblem = InputProblem | 'unknown-format' | 'render';

export interface RenderedCode {
  ok: true;
  /** A standalone SVG document with a `viewBox` and a background rect. */
  svg: string;
  /** Intrinsic size of the SVG in its own units (bwip-js pixels at `scale`). */
  width: number;
  height: number;
  /** The bwip-js options it was drawn with (including the version Auto picked). */
  bwipOptions: Record<string, unknown>;
  /** Symbol size in modules, for 2D formats whose size is a grid. */
  modules?: { columns: number; rows: number };
  /** The version or size as bwip-js names it ("4", "M2", "R7x59", "24x24"), when known. */
  version?: string;
  /** Short label for the preview pill: "v4 · 33×33", "24×24", "R7×59". */
  sizeLabel?: string;
}

export interface RenderFailure {
  ok: false;
  problem: RenderProblem;
  message: string;
}

export type RenderResult = RenderedCode | RenderFailure;

export interface RenderInput {
  /** Registry format id. */
  format: string;
  /** The payload as the editor holds it (GS1 element strings in "(01)…" form). */
  text: string;
  /** Raw bytes for binary payloads; when present and not UTF-8, these are drawn instead. */
  bytes?: Uint8Array | null;
  options?: RenderOptions | null;
  /** Redraws a scan: draw the data even where it breaks the format's own rules (GS1's). */
  scanned?: boolean;
}

// ---------------------------------------------------------------------------------------------
// Colours

/** "#2f5bea", "2F5BEA" → "2F5BEA"; anything else → null. */
export function normalizeColor(color: string | undefined | null): string | null {
  if (!color) return null;
  const hex = color.trim().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(hex)) return hex.toUpperCase();
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    return hex
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase();
  }
  return null;
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

/** WCAG contrast ratio between two RRGGBB colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Whether these colours keep the code dark on light: valid hex, bars darker than the
 * background, and at least MIN_CODE_CONTRAST apart.
 */
export function checkColors(bar: string, background: string): boolean {
  const b = normalizeColor(bar);
  const bg = normalizeColor(background);
  if (!b || !bg) return false;
  return luminance(b) < luminance(bg) && contrastRatio(b, bg) >= MIN_CODE_CONTRAST;
}

/** The colours to draw with: the requested ones if they pass `checkColors`, else black on white. */
export function codeColors(options?: RenderOptions | null): { bar: string; background: string } {
  const bar = normalizeColor(options?.barcolor) ?? DEFAULT_BAR_COLOR;
  const background = normalizeColor(options?.backgroundcolor) ?? DEFAULT_BACKGROUND_COLOR;
  return checkColors(bar, background)
    ? { bar, background }
    : { bar: DEFAULT_BAR_COLOR, background: DEFAULT_BACKGROUND_COLOR };
}

/** Dark-on-light colour pairs for the Editor's Colors row. All pass `checkColors`. */
export const CODE_COLOR_PRESETS: readonly { id: string; bar: string; background: string }[] = [
  { id: 'black', bar: '000000', background: 'FFFFFF' },
  { id: 'navy', bar: '1B2A4A', background: 'FFFFFF' },
  { id: 'accent', bar: '2F5BEA', background: 'FFFFFF' },
  { id: 'green', bar: '1F5A2E', background: 'FFFFFF' },
  { id: 'maroon', bar: '7A1F2B', background: 'FFFFFF' },
  { id: 'cream', bar: '2B2118', background: 'FFF8E7' },
];

// ---------------------------------------------------------------------------------------------
// Quiet zones

/** The format's quiet zone in bwip-js points (before `scale`), per side. */
export function quietZone(entry: FormatEntry): { x: number; y: number } {
  const bcid = entry.bcid ?? '';
  switch (entry.shape) {
    case 'matrix': {
      // One module is 2 points.
      if (/^(gs1|hibc|swiss)?qrcode$/.test(bcid)) return { x: 8, y: 8 };
      if (bcid === 'hanxin' || bcid.endsWith('dotcode')) return { x: 6, y: 6 };
      return { x: 4, y: 4 };
    }
    case 'stacked':
      // PDF417 needs 2 modules (1 point each); Codablock F, Code 16K and Code 49 need 10.
      return /pdf417/.test(bcid) ? { x: 2, y: 2 } : { x: 10, y: 2 };
    case 'postal':
      return { x: 6, y: 2 };
    default:
      return { x: 10, y: 2 };
  }
}

// ---------------------------------------------------------------------------------------------
// Options

const RESERVED = new Set([
  'bcid',
  'text',
  'barcolor',
  'backgroundcolor',
  'textcolor',
  'bordercolor',
  'rotate',
  'binarytext',
]);

/**
 * The bwip-js options for a payload (without a fitted version): the format's defaults, the
 * code's render options, its colours and its quiet zone.
 */
export function bwipOptionsFor(
  entry: FormatEntry,
  text: string,
  options?: RenderOptions | null,
  binary = false
): Record<string, unknown> | null {
  const encoding = binary
    ? entry.bcid
      ? { bcid: entry.bcid, text }
      : null
    : bwipEncoding(entry, text);
  if (!encoding) return null;
  const { bar, background } = codeColors(options);
  const extra = Object.fromEntries(
    Object.entries(options?.extra ?? {}).filter(([k]) => !RESERVED.has(k))
  );
  const out: Record<string, unknown> = { ...entry.bwipOptions, ...extra, ...encoding };
  out.scale = options?.scale && options.scale > 0 ? options.scale : DEFAULT_SCALE;
  if (options?.includetext !== undefined) out.includetext = options.includetext;
  const ec = options?.eclevel;
  if (ec && entry.errorCorrection?.some((l) => l.value === ec)) out.eclevel = ec;
  if (options?.version) out.version = options.version;
  if (binary) out.binarytext = true;
  out.barcolor = bar;
  out.textcolor = bar;
  out.backgroundcolor = background;
  if (options?.quietZone !== false) {
    const qz = quietZone(entry);
    out.paddingwidth = qz.x;
    out.paddingheight = qz.y;
  } else {
    out.paddingwidth = 0;
    out.paddingheight = 0;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Sizes

function symbolSize(
  entry: FormatEntry,
  width: number,
  height: number,
  options: Record<string, unknown>
): Pick<RenderedCode, 'modules' | 'version' | 'sizeLabel'> {
  const bcid = String(options.bcid);
  if (entry.shape !== 'matrix' || /maxicode|dotcode|codeone|ultracode|aztecrune/.test(bcid)) {
    return {};
  }
  const scale = Number(options.scale);
  const columns = Math.round((width / scale - 2 * Number(options.paddingwidth)) / 2);
  const rows = Math.round((height / scale - 2 * Number(options.paddingheight)) / 2);
  const modules = { columns, rows };
  if (/qrcode$/.test(bcid) && !/micro/.test(bcid)) {
    const v = (columns - 17) / 4;
    return { modules, version: String(v), sizeLabel: `v${v} · ${columns}×${rows}` };
  }
  if (bcid === 'microqrcode') {
    const v = `M${(columns - 9) / 2}`;
    return { modules, version: v, sizeLabel: `${v} · ${columns}×${rows}` };
  }
  if (bcid === 'rectangularmicroqrcode') {
    return { modules, version: `R${rows}x${columns}`, sizeLabel: `R${rows}×${columns}` };
  }
  if (bcid === 'hanxin') {
    const v = (columns - 21) / 2;
    return { modules, version: String(v), sizeLabel: `v${v} · ${columns}×${rows}` };
  }
  if (/datamatrix/.test(bcid)) {
    return { modules, version: `${rows}x${columns}`, sizeLabel: `${rows}×${columns}` };
  }
  return { modules, sizeLabel: `${columns}×${rows}` };
}

// ---------------------------------------------------------------------------------------------
// Rendering

const VIEWBOX = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/;

/** bwip-js errors read "bwipp.qrcodeNoValidSymbol: Maximum length exceeded…"; keep the sentence. */
function cleanError(e: unknown): string {
  const message = e instanceof Error ? e.message : String(e);
  const text = message.replace(/^bwip(p|-js)\.\w+:\s*/, '').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Cannot draw this code';
}

function drawSvg(options: Record<string, unknown>): string {
  return toSVG(options as unknown as Parameters<typeof toSVG>[0]);
}

function checkBytes(entry: FormatEntry, bytes: Uint8Array): RenderFailure | null {
  const ok =
    entry.creatable &&
    entry.input.charset === 'any' &&
    !entry.input.syntax &&
    entry.input.capacity !== undefined;
  if (!ok) {
    return { ok: false, problem: 'characters', message: `${entry.name} cannot carry raw bytes` };
  }
  if (bytes.length === 0) return { ok: false, problem: 'empty', message: 'Enter some data' };
  if (bytes.length > entry.input.capacity!.bytes) {
    return { ok: false, problem: 'capacity', message: `Too much data for ${entry.name}` };
  }
  return null;
}

/** The retail formats that can carry a 2- or 5-digit add-on beside the main symbol. */
const ADD_ON_FORMATS = new Set(['ean13', 'upca', 'upce', 'isbn', 'ismn', 'issn']);

/** `text` without its EAN add-on, for the formats that can carry one. */
function withoutAddOn(entry: FormatEntry, text: string): string {
  if (!ADD_ON_FORMATS.has(entry.id)) return text;
  return /^(.*\S) (?:\d{2}|\d{5})$/.exec(text)?.[1] ?? text;
}

/**
 * Draws a code as SVG. Bad input returns `checkInput`'s problem and message; a payload that
 * passes the rules but that bwip-js still refuses (too much data for a fixed size) returns
 * 'render' with bwip-js's reason.
 */
export function renderCode(input: RenderInput): RenderResult {
  const entry = getFormat(input.format);
  if (!entry) return { ok: false, problem: 'unknown-format', message: 'Unknown format' };
  const binary = input.bytes != null && !isValidUtf8(input.bytes);
  let text = input.text;
  if (binary) {
    const bad = checkBytes(entry, input.bytes!);
    if (bad) return bad;
    text = latin1Decode(input.bytes!);
  } else {
    // A scanned add-on ("9780062936066 13208") is drawn after the main symbol; the format's
    // rules are for the main number.
    const check = checkInput(entry, withoutAddOn(entry, text));
    // A scanned code is drawn as it was, whatever its data breaks.
    if (!check.ok && !(input.scanned && check.problem === 'syntax')) {
      return { ok: false, problem: check.problem, message: check.message };
    }
  }
  const base = bwipOptionsFor(entry, text, input.options, binary);
  if (!base) {
    return { ok: false, problem: 'not-creatable', message: `${entry.name} cannot be created` };
  }
  if (input.scanned && entry.input.syntax === 'gs1') base.dontlint = true;
  const candidates =
    entry.versions && !input.options?.version
      ? entry.versions.map((version) => ({ ...base, version }))
      : [base];
  let error: unknown = null;
  for (const options of candidates) {
    let svg: string;
    try {
      svg = drawSvg(options);
    } catch (e) {
      error ??= e;
      continue;
    }
    const m = VIEWBOX.exec(svg);
    const width = m ? Number(m[1]) : 0;
    const height = m ? Number(m[2]) : 0;
    return {
      ok: true,
      svg,
      width,
      height,
      bwipOptions: options,
      ...symbolSize(entry, width, height, options),
    };
  }
  return { ok: false, problem: 'render', message: cleanError(error) };
}

/**
 * The payload to edit or redraw for text a reader decoded: the inverse of `encodedText`.
 * GS1 data goes back to "(01)…" element strings; HIBC, LOGMARS, PZN and Code 32 lose the
 * characters bwip-js adds; UPC-A read as EAN-13 loses its leading zero.
 */
export function editableText(entry: FormatEntry, decoded: string): string {
  if (entry.input.syntax === 'gs1') {
    if (decoded.startsWith('(')) return decoded;
    const data = parseGs1Raw(decoded.replace(/^\]C1|^\]d2|^\]Q3|^\]e0|^\]J1/, ''));
    return data ? toGs1Hri(data.elements) : decoded;
  }
  if (entry.id.startsWith('hibc-')) {
    const basic = entry.id === 'hibc-code39' ? code39Basic(decoded) : decoded;
    if (basic.startsWith('+') && mod43CheckChar(basic.slice(0, -1)) === basic.slice(-1)) {
      return basic.slice(1, -1);
    }
    return basic.replace(/^\+/, '');
  }
  if (entry.id === 'logmars' && decoded.length > 1) {
    return mod43CheckChar(decoded.slice(0, -1)) === decoded.slice(-1)
      ? decoded.slice(0, -1)
      : decoded;
  }
  if (entry.id === 'pzn') return decoded.replace(/^-/, '');
  if (entry.id === 'code32') return decoded.replace(/^A/, '');
  if (entry.id === 'upca' && /^0\d{12}$/.test(decoded)) return decoded.slice(1);
  if (entry.id === 'upce' && /^0?\d{12}$/.test(decoded))
    return compressUpca(decoded.slice(-12)) ?? decoded;
  if (entry.id === 'issn' && /^977\d{10}$/.test(decoded)) return issnFromEan(decoded);
  return decoded;
}

/** The 8-digit UPC-E for a 12-digit UPC-A, when it has one (the inverse of `expandUpce`). */
export function compressUpca(upca: string): string | null {
  if (!/^[01]\d{11}$/.test(upca)) return null;
  const a = upca;
  const bodies = [
    a[1] + a[2] + a[8] + a[9] + a[10] + a[3],
    `${a[1]}${a[2]}${a[3]}${a[9]}${a[10]}3`,
    `${a[1]}${a[2]}${a[3]}${a[4]}${a[10]}4`,
    a[1] + a[2] + a[3] + a[4] + a[5] + a[10],
  ];
  for (const body of bodies) {
    const upce = a[0] + body + a[11];
    if (expandUpce(upce) === upca) return upce;
  }
  return null;
}

/** "9770317847001" → "0317-8471 00": the ISSN, its check digit and the sequence variant. */
export function issnFromEan(ean: string): string {
  const seven = ean.slice(3, 10);
  const sum = seven.split('').reduce((s, d, i) => s + Number(d) * (8 - i), 0);
  const check = (11 - (sum % 11)) % 11;
  return `${seven.slice(0, 4)}-${seven.slice(4)}${check === 10 ? 'X' : check} ${ean.slice(10, 12)}`;
}

/**
 * What to draw for a stored code: created codes with their own payload and render options;
 * scanned codes from the decoded text (or the bytes, for binary content) with default options.
 */
export function storedRenderInput(
  code: Pick<Code, 'kind' | 'format' | 'text' | 'bytes' | 'contentType' | 'renderOptions'>,
  overrides?: RenderOptions | null
): RenderInput {
  const entry = getFormat(code.format);
  const options = { ...(code.renderOptions ?? {}), ...(overrides ?? {}) };
  if (!entry) return { format: code.format, text: code.text, options };
  if (code.contentType === 'binary' || !isValidUtf8(code.bytes)) {
    // Text in a legacy encoding (Latin-1 Code 128, Shift JIS QR) draws from its bytes when the
    // format can carry bytes, else from the decoded text.
    if (code.contentType === 'binary' || checkBytes(entry, code.bytes) === null) {
      return { format: code.format, text: code.text, bytes: code.bytes, options };
    }
  }
  const text = code.kind === 'created' ? code.text : editableText(entry, code.text);
  const scanned = code.kind === 'scanned' ? { scanned: true as const } : null;
  // A scanned book number whose dashes cannot be recovered (ISMN) is drawn as the EAN-13 it is.
  const main = withoutAddOn(entry, text);
  if (entry.zxing === 'EAN13' && /^\d{13}$/.test(main) && !checkInput(entry, main).ok) {
    return { format: 'ean13', text, options };
  }
  return { format: code.format, text, options, ...scanned };
}

/** Redraws a stored code (see `storedRenderInput`). */
export function renderStoredCode(
  code: Pick<Code, 'kind' | 'format' | 'text' | 'bytes' | 'contentType' | 'renderOptions'>,
  overrides?: RenderOptions | null
): RenderResult {
  return renderCode(storedRenderInput(code, overrides));
}
