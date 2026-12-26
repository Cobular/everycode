/**
 * Automatic names (DESIGN.md, "Naming"): the Wi-Fi network name, the contact name, the event
 * title, a boarding pass's route and seat, a link's host and path, a GTIN or ISBN, or
 * otherwise the text itself.
 */
import { formatName } from './formats';
import type { ParsedContent } from './parsers/types';
import { hostAndPath, parseUrl } from './parsers/url';

export const NAME_MAX = 40;

/** First meaningful line of the text, whitespace collapsed, cut at a word near `max`. */
export function truncateName(text: string, max = NAME_MAX): string {
  const line =
    text
      .split(/\r\n|\n|\r/)
      .map((l) =>
        l
          .replace(/[\x00-\x1f\x7f]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      )
      .find((l) => l !== '') ?? '';
  if (line.length <= max) return line;
  const cut = line.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, '')}…`;
}

function field(p: ParsedContent, ...keys: string[]): string {
  for (const key of keys) {
    const v = p.fields.find((f) => f.key === key)?.value;
    if (v && v.trim() !== '') return v.trim();
  }
  return '';
}

/** An event with nothing but a time: "Dec 25, 2026, 6:00 PM London time". */
function eventStart(p: ParsedContent): string {
  const start = p.fields.find((f) => f.key === 'start');
  return [start?.value, start?.zone].filter(Boolean).join(' ');
}

function fromParsed(p: ParsedContent, text: string): string {
  switch (p.type) {
    case 'wifi':
      return field(p, 'ssid');
    case 'vcard':
    case 'mecard':
    case 'aamva':
      return field(p, 'name', 'org', 'email1', 'phone1');
    case 'vevent':
      return field(p, 'summary', 'location') || eventStart(p);
    case 'bcbp': {
      const route = field(p, 'route', 'leg1.route');
      const seat = field(p, 'seat', 'leg1.seat');
      return [route, seat].filter(Boolean).join(' · ');
    }
    case 'url': {
      const parsed = parseUrl(text);
      return parsed ? hostAndPath(parsed.data) : '';
    }
    case 'gs1':
      return field(p, 'ai01', 'ai00', 'ai8110', 'ai8004', 'ai414', 'ai8003');
    case 'isbn': {
      const isbn = field(p, 'isbn13');
      if (isbn) return `ISBN ${isbn}`;
      const issn = field(p, 'issn');
      if (issn) return `ISSN ${issn}`;
      const ismn = field(p, 'ismn');
      return ismn ? `ISMN ${ismn}` : '';
    }
    case 'geo':
      return field(p, 'place', 'coordinates');
    case 'tel':
      return field(p, 'number');
    case 'sms':
      return field(p, 'to', 'body');
    case 'email':
      return field(p, 'to', 'subject');
    case 'otpauth': {
      const issuer = field(p, 'issuer');
      const account = field(p, 'account');
      return issuer && account ? `${issuer} (${account})` : issuer || account;
    }
    case 'epc':
      return field(p, 'name');
    case 'swissqr':
      return field(p, 'creditor').split(',')[0];
    default:
      return '';
  }
}

const MARKUP = new Set<ParsedContent['type']>([
  'wifi',
  'vcard',
  'mecard',
  'vevent',
  'aamva',
  'bcbp',
  'epc',
  'swissqr',
  'otpauth',
]);

/** The automatic name for a code. `format` is the registry id, used when there is no text. */
export function autoName(parsed: ParsedContent, text: string, format?: string): string {
  const own = truncateName(fromParsed(parsed, text));
  if (own) return own;
  // Structured payloads ("BEGIN:VEVENT", "WIFI:…") make poor names: use the type instead.
  if (MARKUP.has(parsed.type)) return parsed.label;
  const name = truncateName(text);
  if (name) return name;
  return format ? codeNameFor(formatName(format)) : 'Untitled code';
}

/** "EAN-13 code", but "QR Code" and "Code 128" rather than "QR Code code". */
function codeNameFor(format: string): string {
  return /code/i.test(format) ? format : `${format} code`;
}
