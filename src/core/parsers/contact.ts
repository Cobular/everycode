/**
 * Contacts: vCard 2.1, 3.0 and 4.0 (RFC 2426, RFC 6350), and DoCoMo MECARD.
 */
import { latin1Decode, utf8Decode } from '../bytes';
import type { ParsedContent } from './types';
import { Fields, formatDate, linesWithOffsets, Spans } from './util';

/** An address's components, in vCard ADR order (MECARD ADR uses the same order). */
export interface AddressParts {
  poBox: string;
  extended: string;
  street: string;
  city: string;
  region: string;
  postcode: string;
  country: string;
}

export interface ContactData {
  /** Display name: FN, or assembled from the structured name. */
  name: string;
  familyName: string;
  givenName: string;
  /** The rest of a vCard N value, when present. */
  middleName?: string;
  prefix?: string;
  suffix?: string;
  org: string;
  title: string;
  phones: { value: string; type: string }[];
  emails: { value: string; type: string }[];
  addresses: { value: string; type: string; parts?: AddressParts }[];
  urls: string[];
  birthday: string;
  /** The birthday as numbers, when it is a date (year absent for "--0415"). */
  birthdayDate?: { year?: number; month: number; day: number };
  note: string;
  /** vCard version ("2.1", "3.0", "4.0"), or "MECARD". */
  version: string;
}

const emptyContact = (version: string): ContactData => ({
  name: '',
  familyName: '',
  givenName: '',
  org: '',
  title: '',
  phones: [],
  emails: [],
  addresses: [],
  urls: [],
  birthday: '',
  note: '',
  version,
});

interface Property {
  name: string;
  params: Record<string, string[]>;
  value: string;
}

/** Splits on `sep` outside backslash escapes. */
function splitEscaped(s: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && i + 1 < s.length) {
      cur += s[i] + s[i + 1];
      i++;
    } else if (s[i] === sep) {
      out.push(cur);
      cur = '';
    } else cur += s[i];
  }
  out.push(cur);
  return out;
}

function unescapeText(s: string): string {
  return s.replace(/\\([nN,;:\\])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
}

function decodeQuotedPrintable(s: string, charset: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '=' && /^[0-9A-F]{2}$/i.test(s.slice(i + 1, i + 3))) {
      bytes.push(parseInt(s.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(s.charCodeAt(i) & 0xff);
  }
  const arr = Uint8Array.from(bytes);
  return /^utf-?8$/i.test(charset) || charset === '' ? utf8Decode(arr) : latin1Decode(arr);
}

const TYPE_NAMES: Record<string, string> = {
  CELL: 'mobile',
  MOBILE: 'mobile',
  IPHONE: 'mobile',
  WORK: 'work',
  HOME: 'home',
  FAX: 'fax',
  PAGER: 'pager',
  MAIN: 'main',
};

function typeOf(params: Record<string, string[]>): string {
  for (const t of params.TYPE ?? []) {
    const name = TYPE_NAMES[t.toUpperCase()];
    if (name) return name;
  }
  return '';
}

function formatBirthday(v: string): string {
  const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(v);
  if (m) return formatDate(Number(m[1]), Number(m[2]), Number(m[3]));
  const noYear = /^--(\d{2})-?(\d{2})$/.exec(v);
  if (noYear) return formatDate(0, Number(noYear[1]), Number(noYear[2])).replace(/ 0$/, '');
  return v;
}

function birthdayDate(v: string): ContactData['birthdayDate'] {
  const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(v);
  if (m) return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  const noYear = /^--(\d{2})-?(\d{2})$/.exec(v);
  if (noYear) return { month: Number(noYear[1]), day: Number(noYear[2]) };
  return undefined;
}

function addressParts(components: string[]): AddressParts {
  const [
    poBox = '',
    extended = '',
    street = '',
    city = '',
    region = '',
    postcode = '',
    country = '',
  ] = components;
  return { poBox, extended, street, city, region, postcode, country };
}

function joinName(
  given: string,
  family: string,
  prefix = '',
  additional = '',
  suffix = ''
): string {
  return [prefix, given, additional, family, suffix].filter((p) => p.trim() !== '').join(' ');
}

/** Parses a vCard (the first one, when there are several). */
export function parseVCard(text: string): { data: ContactData; spans: Spans } | null {
  if (!/^\s*BEGIN:VCARD/i.test(text)) return null;
  const spans = new Spans();
  const lines = linesWithOffsets(text);
  // Unfold: continuation lines start with a space or tab; QP soft breaks end with "=".
  const logical: { text: string; start: number }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const { line, start } = lines[i];
    const last = logical[logical.length - 1];
    if (last && /^[ \t]/.test(line)) {
      last.text += line.slice(1);
      spans.value(start, start + line.length);
      continue;
    }
    if (
      last &&
      /ENCODING=QUOTED-PRINTABLE|;QUOTED-PRINTABLE/i.test(last.text) &&
      last.text.endsWith('=')
    ) {
      last.text = last.text.slice(0, -1) + line;
      spans.value(start, start + line.length);
      continue;
    }
    if (line.trim() === '') continue;
    logical.push({ text: line, start });
    const colon = line.indexOf(':');
    if (colon > 0) {
      spans.key(start, start + colon).punct(start + colon, start + colon + 1);
      spans.value(start + colon + 1, start + line.length);
    }
  }
  const props: Property[] = [];
  for (const { text: l } of logical) {
    const colon = l.indexOf(':');
    if (colon <= 0) continue;
    const [rawName, ...rawParams] = splitEscaped(l.slice(0, colon), ';');
    const name = rawName.replace(/^[^.]*\./, '').toUpperCase();
    const params: Record<string, string[]> = {};
    for (const p of rawParams) {
      const eq = p.indexOf('=');
      const key = eq < 0 ? 'TYPE' : p.slice(0, eq).toUpperCase();
      const values = (eq < 0 ? p : p.slice(eq + 1)).replace(/^"|"$/g, '').split(',');
      if (eq < 0 && /^(QUOTED-PRINTABLE|BASE64|8BIT)$/i.test(p)) {
        params.ENCODING = [p.toUpperCase()];
        continue;
      }
      params[key] = [...(params[key] ?? []), ...values];
    }
    let value = l.slice(colon + 1);
    if ((params.ENCODING ?? []).some((e) => /^QUOTED-PRINTABLE$/i.test(e))) {
      value = decodeQuotedPrintable(value, (params.CHARSET ?? [''])[0]);
    }
    props.push({ name, params, value });
    if (name === 'END') break;
  }
  const version = props.find((p) => p.name === 'VERSION')?.value.trim() ?? '';
  const data = emptyContact(version || '3.0');
  for (const p of props) {
    const type = typeOf(p.params);
    switch (p.name) {
      case 'FN':
        data.name = unescapeText(p.value).trim();
        break;
      case 'N': {
        const [family = '', given = '', additional = '', prefix = '', suffix = ''] = splitEscaped(
          p.value,
          ';'
        ).map((s) => unescapeText(s).trim());
        data.familyName = family;
        data.givenName = given;
        if (additional) data.middleName = additional;
        if (prefix) data.prefix = prefix;
        if (suffix) data.suffix = suffix;
        if (!data.name) data.name = joinName(given, family, prefix, additional, suffix);
        break;
      }
      case 'ORG':
        data.org = splitEscaped(p.value, ';')
          .map((s) => unescapeText(s).trim())
          .filter((s) => s !== '')
          .join(', ');
        break;
      case 'TITLE':
        data.title = unescapeText(p.value).trim();
        break;
      case 'TEL':
        data.phones.push({ value: unescapeText(p.value).replace(/^tel:/i, '').trim(), type });
        break;
      case 'EMAIL':
        data.emails.push({ value: unescapeText(p.value).trim(), type });
        break;
      case 'ADR': {
        const components = splitEscaped(p.value, ';').map((s) => unescapeText(s).trim());
        data.addresses.push({
          value: components.filter((s) => s !== '').join(', '),
          type,
          parts: addressParts(components),
        });
        break;
      }
      case 'URL':
        data.urls.push(unescapeText(p.value).trim());
        break;
      case 'BDAY': {
        data.birthday = formatBirthday(p.value.trim());
        const date = birthdayDate(p.value.trim());
        if (date) data.birthdayDate = date;
        break;
      }
      case 'NOTE':
        data.note = unescapeText(p.value);
        break;
      default:
        break;
    }
  }
  return { data, spans };
}

/** Parses "MECARD:N:Doe,Jane;TEL:+15555550100;EMAIL:jane@example.com;;". */
export function parseMecard(text: string): { data: ContactData; spans: Spans } | null {
  if (!/^MECARD:/i.test(text)) return null;
  const spans = new Spans().key(0, 7);
  const data = emptyContact('MECARD');
  const re = /([A-Z-]+):((?:\\.|[^;\\])*)(;?)/gi;
  re.lastIndex = 7;
  let m: RegExpExecArray | null;
  let any = false;
  while ((m = re.exec(text)) !== null) {
    if (m[0] === '') break;
    const keyStart = m.index;
    const valueStart = keyStart + m[1].length + 1;
    spans.key(keyStart, valueStart).value(valueStart, valueStart + m[2].length);
    if (m[3]) spans.punct(valueStart + m[2].length, valueStart + m[2].length + 1);
    const raw = m[2];
    const value = raw.replace(/\\(.)/g, '$1');
    any = true;
    switch (m[1].toUpperCase()) {
      case 'N': {
        const [family = '', given = ''] = splitEscaped(raw, ',').map((s) =>
          s.replace(/\\(.)/g, '$1').trim()
        );
        data.familyName = family;
        data.givenName = given;
        data.name = joinName(given, family);
        break;
      }
      case 'ORG':
        data.org = value;
        break;
      case 'TEL':
      case 'TEL-AV':
        data.phones.push({ value, type: '' });
        break;
      case 'EMAIL':
        data.emails.push({ value, type: '' });
        break;
      case 'ADR': {
        const components = splitEscaped(raw, ',').map((s) => s.replace(/\\(.)/g, '$1').trim());
        data.addresses.push({
          value: components.filter((s) => s !== '').join(', '),
          type: '',
          parts: addressParts(components),
        });
        break;
      }
      case 'URL':
        data.urls.push(value);
        break;
      case 'BDAY': {
        data.birthday = formatBirthday(value);
        const date = birthdayDate(value);
        if (date) data.birthdayDate = date;
        break;
      }
      case 'NOTE':
        data.note = value;
        break;
      case 'NICKNAME':
        if (!data.name) data.name = value;
        break;
      default:
        break;
    }
  }
  const tail = /;+$/.exec(text);
  if (tail) spans.punct(tail.index, text.length);
  return any ? { data, spans } : null;
}

function contactFields(data: ContactData): Fields {
  const fields = new Fields()
    .add('name', 'Name', data.name, { copyable: true })
    .add('org', 'Organization', data.org)
    .add('title', 'Title', data.title);
  data.phones.forEach((p, i) =>
    fields.add(`phone${i + 1}`, p.type ? `Phone (${p.type})` : 'Phone', p.value, { copyable: true })
  );
  data.emails.forEach((e, i) =>
    fields.add(`email${i + 1}`, e.type ? `Email (${e.type})` : 'Email', e.value, { copyable: true })
  );
  data.addresses.forEach((a, i) =>
    fields.add(`address${i + 1}`, a.type ? `Address (${a.type})` : 'Address', a.value, {
      copyable: true,
    })
  );
  data.urls.forEach((u, i) => fields.add(`url${i + 1}`, 'Website', u, { copyable: true }));
  fields.add('birthday', 'Birthday', data.birthday).add('note', 'Note', data.note);
  return fields;
}

const ADD_CONTACT = { kind: 'add-contact', label: 'Add to Contacts', short: 'Add' } as const;

export function vcardContent(text: string): ParsedContent | null {
  const parsed = parseVCard(text);
  if (!parsed) return null;
  return {
    type: 'vcard',
    label: 'Contact',
    fields: contactFields(parsed.data).list,
    spans: parsed.spans.list,
    primaryAction: ADD_CONTACT,
  };
}

export function mecardContent(text: string): ParsedContent | null {
  const parsed = parseMecard(text);
  if (!parsed) return null;
  return {
    type: 'mecard',
    label: 'Contact',
    fields: contactFields(parsed.data).list,
    spans: parsed.spans.list,
    primaryAction: ADD_CONTACT,
  };
}

function escapeVCard(s: string): string {
  return s.replace(/([\\,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
}

const TYPE_OUT: Record<string, string> = {
  mobile: 'CELL',
  work: 'WORK',
  home: 'HOME',
  fax: 'FAX',
  pager: 'PAGER',
  main: 'MAIN',
};

/** Builds a vCard 3.0 (CRLF line endings, which every contacts app accepts). */
export function encodeVCard(data: Partial<ContactData>): string {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
  const family = data.familyName ?? '';
  const given = data.givenName ?? '';
  lines.push(`N:${escapeVCard(family)};${escapeVCard(given)};;;`);
  lines.push(`FN:${escapeVCard(data.name || joinName(given, family))}`);
  if (data.org) lines.push(`ORG:${escapeVCard(data.org)}`);
  if (data.title) lines.push(`TITLE:${escapeVCard(data.title)}`);
  for (const p of data.phones ?? []) {
    lines.push(`TEL${TYPE_OUT[p.type] ? `;TYPE=${TYPE_OUT[p.type]}` : ''}:${escapeVCard(p.value)}`);
  }
  for (const e of data.emails ?? []) {
    lines.push(
      `EMAIL${TYPE_OUT[e.type] ? `;TYPE=${TYPE_OUT[e.type]}` : ''}:${escapeVCard(e.value)}`
    );
  }
  for (const a of data.addresses ?? []) {
    lines.push(
      `ADR${TYPE_OUT[a.type] ? `;TYPE=${TYPE_OUT[a.type]}` : ''}:;;${escapeVCard(a.value)};;;;`
    );
  }
  for (const u of data.urls ?? []) lines.push(`URL:${escapeVCard(u)}`);
  if (data.note) lines.push(`NOTE:${escapeVCard(data.note)}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}
