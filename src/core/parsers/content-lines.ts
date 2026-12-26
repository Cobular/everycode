/**
 * The line format vCard and iCalendar share (RFC 6350 §3, RFC 5545 §3.1, and vCard 2.1's
 * quoted-printable): `group.NAME;PARAM=value:value`, folded over several lines.
 */
import { isValidUtf8, latin1Decode, utf8Decode } from '../bytes';
import { linesWithOffsets, type Spans } from './util';

export interface ContentLine {
  /** Upper case, without the group ("item1.EMAIL" → "EMAIL"). */
  name: string;
  /** Upper-case keys. A bare vCard 2.1 parameter ("TEL;CELL") is a TYPE. */
  params: Record<string, string[]>;
  /** Unfolded, with quoted-printable decoded; backslash escapes are left for the reader. */
  value: string;
}

/** The first `ch` outside double quotes, from `from`; -1 when there is none. */
function indexOutsideQuotes(s: string, ch: string, from = 0): number {
  let quoted = false;
  for (let i = from; i < s.length; i++) {
    if (s[i] === '"') quoted = !quoted;
    else if (!quoted && s[i] === ch) return i;
  }
  return -1;
}

function splitOutsideQuotes(s: string, sep: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (;;) {
    const at = indexOutsideQuotes(s, sep, start);
    out.push(s.slice(start, at < 0 ? undefined : at));
    if (at < 0) return out;
    start = at + 1;
  }
}

/** The colon that ends the name and parameters. Stray quotes fall back to the first colon. */
function valueColon(line: string): number {
  const first = line.indexOf(':');
  if (first < 0 || line.slice(0, first).indexOf('"') < 0) return first;
  const outside = indexOutsideQuotes(line, ':');
  return outside < 0 ? first : outside;
}

// Windows-1252 0x80–0x9F; the rest is ISO-8859-1.
const CP1252 = '€\x81‚ƒ„…†‡ˆ‰Š‹Œ\x8dŽ\x8f\x90‘’“”•–—˜™š›œ\x9džŸ';

/** Decodes Windows-1252, which is also what "ISO-8859-1" means in practice. */
export function windows1252Decode(bytes: Uint8Array): string {
  return latin1Decode(bytes).replace(/[\x80-\x9f]/g, (c) => CP1252[c.charCodeAt(0) - 0x80]);
}

function decodeCharset(bytes: Uint8Array, charset: string): string {
  if (/^utf-?8$/i.test(charset)) return utf8Decode(bytes);
  if (charset === '' && isValidUtf8(bytes)) return utf8Decode(bytes);
  if (charset !== '' && !/^(iso-8859-1|latin-?1|us-ascii|windows-1252|cp1252)$/i.test(charset)) {
    try {
      // Shift_JIS, GB2312 and the like, where the platform can.
      return new TextDecoder(charset).decode(bytes);
    } catch {
      if (isValidUtf8(bytes)) return utf8Decode(bytes);
    }
  }
  return windows1252Decode(bytes);
}

function decodeQuotedPrintable(s: string, charset: string): string {
  // Some exporters leave characters unencoded; as they are, they are already decoded.
  let out = '';
  let bytes: number[] = [];
  const flush = () => {
    if (bytes.length) out += decodeCharset(Uint8Array.from(bytes), charset);
    bytes = [];
  };
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code === 0x3d && /^[0-9A-F]{2}$/i.test(s.slice(i + 1, i + 3))) {
      bytes.push(parseInt(s.slice(i + 1, i + 3), 16));
      i += 2;
    } else if (code < 0x80) bytes.push(code);
    else {
      flush();
      out += s[i];
    }
  }
  flush();
  return out;
}

/** Splits one unfolded line; null when it has no name and value. */
function readLine(line: string): ContentLine | null {
  const colon = valueColon(line);
  if (colon <= 0) return null;
  const [rawName, ...rawParams] = splitOutsideQuotes(line.slice(0, colon), ';');
  // No prototype: a parameter may be called anything.
  const params: Record<string, string[]> = Object.create(null);
  for (const p of rawParams) {
    const eq = p.indexOf('=');
    if (eq < 0 && /^(QUOTED-PRINTABLE|BASE64|8BIT)$/i.test(p)) {
      params.ENCODING = [p.toUpperCase()];
      continue;
    }
    const key = eq < 0 ? 'TYPE' : p.slice(0, eq).trim().toUpperCase();
    // vCard 4.0 quotes a whole list (TYPE="cell,voice"); a quoted TZID keeps its commas.
    const raw = p.slice(eq + 1);
    const values = key === 'TYPE' ? raw.replace(/"/g, '').split(',') : splitOutsideQuotes(raw, ',');
    const list = (params[key] ??= []);
    for (const v of values) list.push(v.replace(/^"|"$/g, ''));
  }
  let value = line.slice(colon + 1);
  if ((params.ENCODING ?? []).some((e) => /^QUOTED-PRINTABLE$/i.test(e))) {
    value = decodeQuotedPrintable(value, (params.CHARSET ?? [''])[0]);
  }
  return {
    name: rawName
      .trim()
      .replace(/^[^.]*\./, '')
      .toUpperCase(),
    params,
    value,
  };
}

/**
 * The lines of a vCard or iCalendar text, unfolded, with their highlight spans added to
 * `spans`. Stops after `END:<until>`, so later cards in a file are not read.
 */
export function contentLines(text: string, spans: Spans, until: string): ContentLine[] {
  const logical: { parts: string[]; quotedPrintable: boolean }[] = [];
  for (const { line, start } of linesWithOffsets(text)) {
    const last = logical[logical.length - 1];
    if (last) {
      // A quoted-printable soft break ends with "="; the next line is taken whole.
      const tail = last.parts[last.parts.length - 1];
      if (last.quotedPrintable && tail.endsWith('=')) {
        last.parts[last.parts.length - 1] = tail.slice(0, -1);
        last.parts.push(line);
        spans.value(start, start + line.length);
        continue;
      }
      if (/^[ \t]/.test(line)) {
        last.parts.push(line.slice(1));
        spans.value(start, start + line.length);
        continue;
      }
    }
    if (line.trim() === '') continue;
    const colon = valueColon(line);
    logical.push({
      parts: [line],
      quotedPrintable: /;(ENCODING=)?QUOTED-PRINTABLE/i.test(line.slice(0, Math.max(colon, 0))),
    });
    if (colon > 0) {
      spans.key(start, start + colon).punct(start + colon, start + colon + 1);
      spans.value(start + colon + 1, start + line.length);
    }
  }
  const out: ContentLine[] = [];
  for (const { parts } of logical) {
    const line = readLine(parts.join(''));
    if (!line) continue;
    out.push(line);
    if (line.name === 'END' && line.value.trim().toUpperCase() === until) break;
  }
  return out;
}
