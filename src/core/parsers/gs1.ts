/**
 * GS1 element strings in every form a reader or a person produces them:
 *
 * - human-readable: "(01)09521234543213(17)261231(10)ABC123"
 * - raw: "010952123454321317261231" + GS + "10ABC123", optionally led by "]C1", "]d2", "]Q3",
 *   "]e0" or an FNC1 written as GS
 * - GS1 Digital Link URIs: "https://id.gs1.org/01/09521234543213/10/ABC?17=261231"
 * - a bare GTIN-8/12/13/14 from an EAN/UPC or ITF-14 symbol
 */
import { gs1CheckDigit, isGs1Valid } from '../checksums';
import { AI_TABLE, type AiDef, CURRENCIES, matchAi } from './gs1-ais';
import type { ParsedContent, ParsedField } from './types';
import { Fields, formatDate, formatDateTime, isValidDate, percentDecode, Spans } from './util';

export const GS = '\u001d';

export interface Gs1Element {
  ai: string;
  /** The AI's definition, or undefined for an AI missing from the table. */
  def?: AiDef;
  /** The element's raw data. */
  raw: string;
  /** Display value: dates, decimals and currencies formatted. */
  value: string;
  /** Problems found: "check digit invalid", "too long", "invalid date"… */
  problems: string[];
  /** Offsets in the source text. */
  aiStart: number;
  aiEnd: number;
  valueStart: number;
  valueEnd: number;
}

export type Gs1Form = 'hri' | 'raw' | 'digital-link' | 'gtin';

export interface Gs1Data {
  form: Gs1Form;
  elements: Gs1Element[];
  /** For Digital Link URIs: the URI itself. */
  link?: string;
  /** Spans over the source text. */
  spans: Spans;
}

/** GS1 century window: a YY within 49 years back or 50 years ahead of `now`. */
export function gs1Year(yy: number, now: Date): number {
  const current = now.getUTCFullYear();
  const century = Math.floor(current / 100) * 100;
  const diff = yy - (current % 100);
  if (diff >= 51) return century - 100 + yy;
  if (diff <= -50) return century + 100 + yy;
  return century + yy;
}

function formatDecimal(digits: string, decimals: number): string {
  const n = digits.replace(/^0+(?=\d)/, '');
  if (decimals <= 0) return n;
  const padded = n.padStart(decimals + 1, '0');
  return `${padded.slice(0, -decimals)}.${padded.slice(-decimals)}`;
}

function describe(
  ai: string,
  def: AiDef | undefined,
  raw: string,
  now: Date
): {
  value: string;
  problems: string[];
} {
  const problems: string[] = [];
  if (!def) return { value: raw, problems: ['unknown AI'] };
  if (def.fixed !== undefined && raw.length !== def.fixed) problems.push('wrong length');
  else if (raw.length > def.max) problems.push('too long');
  if (def.numeric && !/^[0-9]*$/.test(raw)) problems.push('not numeric');
  if (def.check && raw.length >= def.check && !isGs1Valid(raw.slice(0, def.check))) {
    problems.push('check digit invalid');
  }
  let value = raw;
  const decimals = Number(ai[ai.length - 1]);
  switch (def.kind) {
    case 'date':
    case 'datetime': {
      const m = /^(\d\d)(\d\d)(\d\d)(?:(\d\d)(\d\d))?$/.exec(raw);
      if (!m) break;
      const year = gs1Year(Number(m[1]), now);
      const month = Number(m[2]);
      const day = Number(m[3]);
      if (!isValidDate(year, month, day)) {
        problems.push('invalid date');
        break;
      }
      value =
        def.kind === 'datetime' && m[4] !== undefined
          ? formatDateTime(year, month, day, Number(m[4]), Number(m[5]))
          : formatDate(year, month, day);
      break;
    }
    case 'decimal':
      if (/^\d+$/.test(raw)) {
        value = formatDecimal(raw, decimals);
        if (def.unit) value += ` ${def.unit}`;
      }
      break;
    case 'currency-decimal':
      if (/^\d{4,}$/.test(raw)) {
        const iso = raw.slice(0, 3);
        value = `${CURRENCIES[iso] ?? iso} ${formatDecimal(raw.slice(3), decimals)}`;
      }
      break;
    default:
      break;
  }
  return { value, problems };
}

function element(
  ai: string,
  raw: string,
  aiStart: number,
  aiEnd: number,
  valueStart: number,
  now: Date
): Gs1Element {
  const def = AI_TABLE.get(ai);
  const { value, problems } = describe(ai, def, raw, now);
  return {
    ai,
    def,
    raw,
    value,
    problems,
    aiStart,
    aiEnd,
    valueStart,
    valueEnd: valueStart + raw.length,
  };
}

/** "(01)09521234543213(10)ABC" form. Returns null unless the whole text parses. */
export function parseGs1Hri(text: string, now = new Date()): Gs1Data | null {
  if (!text.startsWith('(')) return null;
  const spans = new Spans();
  const elements: Gs1Element[] = [];
  const re = /\((\d{2,4})\)/g;
  const heads: { ai: string; start: number; end: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (AI_TABLE.has(m[1]) || heads.length === 0) {
      heads.push({ ai: m[1], start: m.index, end: m.index + m[0].length });
    }
  }
  if (heads.length === 0 || heads[0].start !== 0) return null;
  for (let i = 0; i < heads.length; i++) {
    const h = heads[i];
    const end = i + 1 < heads.length ? heads[i + 1].start : text.length;
    const raw = text.slice(h.end, end);
    if (!AI_TABLE.has(h.ai)) return null;
    spans
      .punct(h.start, h.start + 1)
      .key(h.start + 1, h.end - 1)
      .punct(h.end - 1, h.end);
    spans.value(h.end, end);
    elements.push(element(h.ai, raw, h.start + 1, h.end - 1, h.end, now));
  }
  return { form: 'hri', elements, spans };
}

const SYMBOLOGY_PREFIX = /^\](?:C1|d2|Q3|e0|J1|z[0-9A-C]|L2)/;

/**
 * Raw element string: AIs run together, GS after each variable-length field that is not last.
 * Returns null when the text does not parse completely with known AIs.
 */
export function parseGs1Raw(text: string, now = new Date()): Gs1Data | null {
  const spans = new Spans();
  const elements: Gs1Element[] = [];
  let pos = 0;
  const prefix = SYMBOLOGY_PREFIX.exec(text);
  if (prefix) {
    spans.punct(0, prefix[0].length);
    pos = prefix[0].length;
  }
  if (text[pos] === GS) {
    spans.punct(pos, pos + 1);
    pos++;
  }
  if (pos >= text.length) return null;
  while (pos < text.length) {
    const def = matchAi(text.slice(pos, pos + 4));
    if (!def) return null;
    const aiStart = pos;
    const aiEnd = pos + def.ai.length;
    let end: number;
    if (def.fixed !== undefined) {
      end = aiEnd + def.fixed;
      if (end > text.length) return null;
      if (text.slice(aiEnd, end).includes(GS)) return null;
    } else {
      const gs = text.indexOf(GS, aiEnd);
      end = gs < 0 ? text.length : gs;
    }
    spans.key(aiStart, aiEnd).value(aiEnd, end);
    elements.push(element(def.ai, text.slice(aiEnd, end), aiStart, aiEnd, aiEnd, now));
    pos = end;
    if (text[pos] === GS) {
      spans.punct(pos, pos + 1);
      pos++;
    }
  }
  return { form: 'raw', elements, spans };
}

/** Path keys of GS1 Digital Link URIs (primary keys, qualifiers, and the legacy short names). */
const DL_ALIASES: Record<string, string> = {
  gtin: '01',
  cpv: '22',
  lot: '10',
  ser: '21',
  sscc: '00',
  gln: '414',
  giai: '8004',
  grai: '8003',
  gsrn: '8018',
  gdti: '253',
};

const DL_PRIMARY = new Set([
  '00',
  '01',
  '253',
  '255',
  '401',
  '402',
  '414',
  '417',
  '8003',
  '8004',
  '8006',
  '8010',
  '8013',
  '8017',
  '8018',
]);

/** True for http(s) URIs whose path holds a GS1 primary key, e.g. "/01/09521234543213". */
export function isDigitalLink(text: string): boolean {
  return parseDigitalLink(text) !== null;
}

export function parseDigitalLink(text: string, now = new Date()): Gs1Data | null {
  const m = /^(https?):\/\/([^/?#\s]+)(\/[^?#\s]*)(?:\?([^#\s]*))?(#\S*)?$/i.exec(text);
  if (!m) return null;
  const path = m[3];
  const pathStart = m[1].length + 3 + m[2].length;
  const segments = path.split('/');
  const offsets: number[] = [];
  let off = pathStart;
  for (const s of segments) {
    offsets.push(off);
    off += s.length + 1;
  }
  const keyOf = (s: string) => DL_ALIASES[s.toLowerCase()] ?? s;
  let first = -1;
  for (let i = 1; i < segments.length - 1; i++) {
    if (DL_PRIMARY.has(keyOf(segments[i])) && segments[i + 1] !== '') {
      first = i;
      break;
    }
  }
  if (first < 0) return null;
  const spans = new Spans();
  spans.punct(0, pathStart);
  const elements: Gs1Element[] = [];
  for (let i = first; i + 1 < segments.length; i += 2) {
    const ai = keyOf(segments[i]);
    if (!AI_TABLE.has(ai)) return null;
    const raw = percentDecode(segments[i + 1]);
    spans.key(offsets[i], offsets[i] + segments[i].length);
    spans.value(offsets[i + 1], offsets[i + 1] + segments[i + 1].length);
    elements.push(
      element(ai, raw, offsets[i], offsets[i] + segments[i].length, offsets[i + 1], now)
    );
    elements[elements.length - 1].valueEnd = offsets[i + 1] + segments[i + 1].length;
  }
  const primary = elements[0];
  if (!primary || (primary.def?.numeric && !/^\d+$/.test(primary.raw))) return null;
  if (m[4] !== undefined) {
    let qpos = pathStart + path.length + 1;
    for (const part of m[4].split('&')) {
      const eq = part.indexOf('=');
      const key = eq < 0 ? part : part.slice(0, eq);
      if (eq > 0 && AI_TABLE.has(key)) {
        spans.key(qpos, qpos + key.length);
        spans.value(qpos + eq + 1, qpos + part.length);
        const raw = percentDecode(part.slice(eq + 1), true);
        const el = element(key, raw, qpos, qpos + key.length, qpos + eq + 1, now);
        el.valueEnd = qpos + part.length;
        elements.push(el);
      }
      qpos += part.length + 1;
    }
  }
  return { form: 'digital-link', elements, link: text, spans };
}

/** A bare GTIN-8, -12, -13 or -14 with a valid check digit. */
export function parseGtin(text: string, now = new Date()): Gs1Data | null {
  if (!/^(\d{8}|\d{12,14})$/.test(text) || !isGs1Valid(text)) return null;
  const spans = new Spans().value(0, text.length);
  const el = element('01', text.padStart(14, '0'), 0, 0, 0, now);
  el.value = text;
  el.valueEnd = text.length;
  return { form: 'gtin', elements: [el], spans };
}

/** Any GS1 form; `raw` forms are only tried when `allowRaw` (the reader said it is GS1). */
export function parseGs1(
  text: string,
  opts: { allowRaw?: boolean; now?: Date } = {}
): Gs1Data | null {
  const now = opts.now ?? new Date();
  return (
    parseGs1Hri(text, now) ??
    (opts.allowRaw ? parseGs1Raw(text, now) : null) ??
    parseDigitalLink(text, now)
  );
}

function labelFor(data: Gs1Data): string {
  const ais = new Set(data.elements.map((e) => e.ai));
  if (data.form === 'digital-link') return 'GS1 Digital Link';
  if (data.form === 'gtin') return 'Product';
  if (ais.has('8110') || ais.has('8112') || ais.has('255')) return 'Coupon';
  if (ais.has('00')) return 'Shipping label';
  if (ais.has('01') || ais.has('02') || ais.has('03')) return 'Product';
  return 'GS1 data';
}

export function gs1Fields(data: Gs1Data): ParsedField[] {
  const fields = new Fields();
  const seen = new Map<string, number>();
  for (const el of data.elements) {
    const n = (seen.get(el.ai) ?? 0) + 1;
    seen.set(el.ai, n);
    const label =
      data.form === 'gtin' ? 'GTIN' : el.def ? `${el.def.label} (${el.ai})` : `AI ${el.ai}`;
    fields.add(n > 1 ? `ai${el.ai}.${n}` : `ai${el.ai}`, label, el.value, {
      copyable: true,
      ...(el.problems.length ? { note: el.problems.join(', ') } : {}),
    });
  }
  if (data.link) fields.add('link', 'Link', data.link, { copyable: true });
  return fields.list;
}

export function gs1Content(data: Gs1Data): ParsedContent {
  return {
    type: 'gs1',
    label: labelFor(data),
    fields: gs1Fields(data),
    spans: data.spans.list,
    ...(data.link
      ? {
          primaryAction: { kind: 'open-url', label: 'Open link', short: 'Open', target: data.link },
        }
      : {}),
  };
}

/** The first element with this AI. */
export function gs1Value(data: Gs1Data, ai: string): string | undefined {
  return data.elements.find((e) => e.ai === ai)?.raw;
}

/** Human-readable element string for bwip-js and display: "(01)09521234543213(10)ABC". */
export function toGs1Hri(elements: readonly { ai: string; raw: string }[]): string {
  return elements.map((e) => `(${e.ai})${e.raw}`).join('');
}

/** Raw element string with GS separators after variable-length fields (except the last). */
export function toGs1Raw(elements: readonly { ai: string; raw: string }[]): string {
  return elements
    .map((e, i) => {
      const def = AI_TABLE.get(e.ai);
      const needsGs = i < elements.length - 1 && def?.fixed === undefined;
      return e.ai + e.raw + (needsGs ? GS : '');
    })
    .join('');
}

/** Completes a GTIN/SSCC missing its check digit. */
export function withCheckDigit(digits: string): string {
  return digits + gs1CheckDigit(digits);
}
