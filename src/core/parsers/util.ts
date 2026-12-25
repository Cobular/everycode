import type { Span, SpanRole } from '../bytes';
import type { ParsedField } from './types';

/** Collects highlight spans, dropping empty ones. */
export class Spans {
  readonly list: Span[] = [];

  add(role: SpanRole, start: number, end: number, secret = false): this {
    if (end > start) this.list.push(secret ? { start, end, role, secret } : { start, end, role });
    return this;
  }

  key(start: number, end: number): this {
    return this.add('key', start, end);
  }

  value(start: number, end: number, secret = false): this {
    return this.add('value', start, end, secret);
  }

  punct(start: number, end: number): this {
    return this.add('punct', start, end);
  }
}

/** Builds a field list, skipping empty values. */
export class Fields {
  readonly list: ParsedField[] = [];

  add(
    key: string,
    label: string,
    value: string | undefined | null,
    extra: Omit<ParsedField, 'key' | 'label' | 'value'> = {}
  ): this {
    if (value !== undefined && value !== null && value.trim() !== '') {
      this.list.push({ key, label, value, ...extra });
    }
    return this;
  }
}

/** decodeURIComponent that never throws, and treats '+' as a space when `plus` is set. */
export function percentDecode(s: string, plus = false): string {
  const t = plus ? s.replace(/\+/g, ' ') : s;
  try {
    return decodeURIComponent(t);
  } catch {
    return t.replace(/%([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  }
}

/** Parses a query string ("a=1&b=2") into ordered pairs with their offsets in the source. */
export function queryPairs(
  query: string,
  offset: number
): { key: string; value: string; keyStart: number; valueStart: number; end: number }[] {
  const out: { key: string; value: string; keyStart: number; valueStart: number; end: number }[] =
    [];
  let pos = 0;
  for (const part of query.split('&')) {
    const eq = part.indexOf('=');
    const rawKey = eq < 0 ? part : part.slice(0, eq);
    const rawValue = eq < 0 ? '' : part.slice(eq + 1);
    if (part !== '') {
      out.push({
        key: percentDecode(rawKey, true),
        value: percentDecode(rawValue, true),
        keyStart: offset + pos,
        valueStart: offset + pos + (eq < 0 ? part.length : eq + 1),
        end: offset + pos + part.length,
      });
    }
    pos += part.length + 1;
  }
  return out;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "8 May 2012" (day omitted when `day` is 0). */
export function formatDate(year: number, month: number, day: number): string {
  const m = MONTHS[month - 1] ?? String(month);
  return day > 0 ? `${day} ${m} ${year}` : `${m} ${year}`;
}

/** "8 May 2012, 14:30". */
export function formatDateTime(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number
): string {
  return `${formatDate(year, month, day)}, ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function isValidDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 0) return false;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= days;
}

/** Title-cases an all-caps name ("DESMARAIS" → "Desmarais"), leaving mixed case alone. */
export function titleCase(s: string): string {
  if (s !== s.toUpperCase()) return s;
  return s
    .toLowerCase()
    .replace(/(^|[\s\-'’])([^\s\-'’])/g, (_, sep: string, c: string) => sep + c.toUpperCase());
}

/** Where the ";;" that ends a WIFI:, MECARD: or MATMSG: payload starts, or -1. */
export function terminatorStart(text: string): number {
  let i = text.length;
  while (text[i - 1] === ';') i--;
  return i < text.length ? i : -1;
}

/** Groups an IBAN or reference in fours: "CH58 0079 1123 0008 8901 2". */
export function groupFours(s: string): string {
  return s.replace(/\s/g, '').replace(/(.{4})(?=.)/g, '$1 ');
}

/** Splits text into lines, keeping each line's start offset; accepts CRLF, LF or CR. */
export function linesWithOffsets(text: string): { line: string; start: number; end: number }[] {
  const out: { line: string; start: number; end: number }[] = [];
  const re = /\r\n|\n|\r/g;
  let start = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    out.push({ line: text.slice(start, m.index), start, end: m.index });
    start = m.index + m[0].length;
  }
  out.push({ line: text.slice(start), start, end: text.length });
  return out;
}
