/**
 * Contacts: vCard 2.1, 3.0 and 4.0 (RFC 2426, RFC 6350), and DoCoMo MECARD.
 */
import { contentLines } from './content-lines';
import type { ParsedContent } from './types';
import { Fields, formatDate, isValidDate, Spans, terminatorStart } from './util';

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
  /** The company and its departments, joined with commas. */
  org: string;
  /** ORG's components, when it has several (company, department…). */
  orgParts?: string[];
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
  return s
    .replace(/\\([nN,;:\\])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c))
    .replace(/\r\n?/g, '\n');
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
  const names = (params.TYPE ?? []).map((t) => TYPE_NAMES[t.trim().toUpperCase()]).filter(Boolean);
  // "TYPE=HOME;TYPE=FAX" is a fax first: a number nobody should ring.
  return names.find((n) => n === 'fax' || n === 'pager') ?? names[0] ?? '';
}

/**
 * A birthday as text and, when it is a date, as numbers. Without a year it is "--0415" or, from
 * Apple's Contacts, a stand-in year named by X-APPLE-OMIT-YEAR.
 */
function readBirthday(
  value: string,
  omitYear?: string
): Pick<ContactData, 'birthday' | 'birthdayDate'> {
  const v = value.trim();
  const m = /^(\d{4}|-)-?(\d{2})-?(\d{2})(?!\d)/.exec(v);
  if (!m) return { birthday: v };
  const [month, day] = [Number(m[2]), Number(m[3])];
  const hasYear = m[1] !== '-' && m[1] !== omitYear;
  // 2000 is a leap year, so 29 February passes without a year.
  if (day === 0 || !isValidDate(hasYear ? Number(m[1]) : 2000, month, day)) return { birthday: v };
  if (!hasYear) {
    return {
      birthday: formatDate(0, month, day).replace(/ 0$/, ''),
      birthdayDate: { month, day },
    };
  }
  const year = Number(m[1]);
  return { birthday: formatDate(year, month, day), birthdayDate: { year, month, day } };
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

const joinAddress = (components: readonly string[]) =>
  components.filter((c) => c !== '').join(', ');

const partsList = (p: AddressParts): string[] => [
  p.poBox,
  p.extended,
  p.street,
  p.city,
  p.region,
  p.postcode,
  p.country,
];

export function joinName(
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
  const props = contentLines(text, spans, 'VCARD');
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
        data.orgParts = splitEscaped(p.value, ';').map((s) => unescapeText(s).trim());
        data.org = joinAddress(data.orgParts);
        if (data.orgParts.filter((s) => s !== '').length < 2) delete data.orgParts;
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
        // Google adds an eighth: the whole address again.
        const components = splitEscaped(p.value, ';')
          .slice(0, 7)
          .map((s) => unescapeText(s).trim());
        data.addresses.push({
          value: joinAddress(components),
          type,
          parts: addressParts(components),
        });
        break;
      }
      case 'URL':
        data.urls.push(unescapeText(p.value).trim());
        break;
      case 'BDAY':
        Object.assign(data, readBirthday(p.value, p.params['X-APPLE-OMIT-YEAR']?.[0]));
        break;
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
  const re = /([A-Z-]{1,32}):((?:\\.|[^;\\])*)(;?)/gi;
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
          value: joinAddress(components),
          type: '',
          parts: addressParts(components),
        });
        break;
      }
      case 'URL':
        data.urls.push(value);
        break;
      case 'BDAY':
        Object.assign(data, readBirthday(value));
        break;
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
  const tail = terminatorStart(text);
  if (tail >= 0) spans.punct(tail, text.length);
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

function typed(name: string, type: string): string {
  return TYPE_OUT[type] ? `${name};TYPE=${TYPE_OUT[type]}` : name;
}

/** ADR keeps its components unless the address was edited as text; then it is all street. */
function encodeAddress(a: ContactData['addresses'][number]): string {
  const parts = a.parts ? partsList(a.parts) : [];
  const components = joinAddress(parts) === a.value ? parts : ['', '', a.value, '', '', '', ''];
  return `${typed('ADR', a.type)}:${components.map(escapeVCard).join(';')}`;
}

function encodeOrg(org: string, parts: readonly string[] = []): string {
  const components = joinAddress(parts) === org ? parts : [org];
  return `ORG:${components.map(escapeVCard).join(';')}`;
}

function encodeBirthday(text: string, date: ContactData['birthdayDate']): string {
  if (!date) return `BDAY;VALUE=text:${escapeVCard(text)}`;
  const pad = (n: number, width = 2) => String(n).padStart(width, '0');
  const year = date.year === undefined ? '-' : pad(date.year, 4);
  return `BDAY:${year}-${pad(date.month)}-${pad(date.day)}`;
}

/** Builds a vCard 3.0 (CRLF line endings, which every contacts app accepts). */
export function encodeVCard(data: Partial<ContactData>): string {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
  const { familyName = '', givenName = '', middleName = '', prefix = '', suffix = '' } = data;
  const n = [familyName, givenName, middleName, prefix, suffix];
  lines.push(`N:${n.map(escapeVCard).join(';')}`);
  // FN is required: a company or a bare number still needs a name to show.
  const name =
    data.name ||
    joinName(givenName, familyName, prefix, middleName, suffix) ||
    data.org ||
    data.emails?.[0]?.value ||
    data.phones?.[0]?.value ||
    '';
  lines.push(`FN:${escapeVCard(name)}`);
  if (data.org) lines.push(encodeOrg(data.org, data.orgParts));
  if (data.title) lines.push(`TITLE:${escapeVCard(data.title)}`);
  for (const p of data.phones ?? []) lines.push(`${typed('TEL', p.type)}:${escapeVCard(p.value)}`);
  for (const e of data.emails ?? []) {
    lines.push(`${typed('EMAIL', e.type)}:${escapeVCard(e.value)}`);
  }
  for (const a of data.addresses ?? []) lines.push(encodeAddress(a));
  for (const u of data.urls ?? []) lines.push(`URL:${escapeVCard(u)}`);
  if (data.birthday || data.birthdayDate) {
    lines.push(encodeBirthday(data.birthday ?? '', data.birthdayDate));
  }
  if (data.note) lines.push(`NOTE:${escapeVCard(data.note)}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}
