/**
 * The Editor's state (DESIGN.md, "Editor" and "Create"): a data type's fields and the payload
 * text kept in step both ways, the symbol options, and what to save. Every function is pure
 * and returns a new state, so screens hold an `EditorState` in React state and call these.
 *
 *   newEditor('wifi', { lastFormats })      Create → a data type
 *   newEditorForFormat('code128')            Create → a format
 *   editorFromCode(code)                     Detail → Edit (created or scanned)
 *   setField / setPayload / setFormat / setErrorCorrection / setSize / setColors /
 *   setQuietZone / setName                   edits
 *   renderInput(state) → renderCode / <CodeImage>   the live preview
 *   saveRequest(state, 'save' | 'save-as-copy')     what to hand to CodeStore
 *   formatToRemember(state)                  what to hand to FormatMemory after saving
 */
import { fromHex, isValidUtf8, latin1Decode, toHex, utf8Decode, utf8Encode } from './bytes';
import {
  checkInput,
  encodedText,
  FORMATS,
  formatName,
  formatsForBytes,
  getFormat,
  normalizeInput,
  RMQR_VERSIONS,
  type FormatEntry,
} from './formats';
import { createdCodeFields, type CreatedInput } from './identity';
import type { Code, RenderOptions } from './model';
import {
  addDays,
  encodeMailto,
  encodeSms,
  encodeTel,
  encodeVCard,
  encodeVEvent,
  encodeWifi,
  encodeGeo,
  eventZoneLabels,
  formatEventTime,
  isEmailAddress,
  joinName,
  parseDigitalLink,
  parseEmail,
  parseGeo,
  parseGs1Hri,
  parseGs1Raw,
  parseMecard,
  parseSms,
  parseVCard,
  parseVEvent,
  parseWifi,
  shownEventEnd,
  shownEventTime,
  toGs1Hri,
  type ContactData,
  type EmailData,
  type EventData,
  type EventTime,
  type GeoData,
  type ParsedType,
  type WifiData,
} from './parsers';
import { percentDecode } from './parsers/util';
import {
  checkColors,
  DEFAULT_BACKGROUND_COLOR,
  DEFAULT_BAR_COLOR,
  editableText,
  normalizeColor,
  renderCode,
  type RenderInput,
  type RenderResult,
} from './render';
import { standardZone } from './time-zones';

// ---------------------------------------------------------------------------------------------
// Data types

export type DataType =
  | 'text'
  | 'link'
  | 'wifi'
  | 'contact'
  | 'event'
  | 'email'
  | 'phone'
  | 'message'
  | 'location'
  | 'product'
  | 'gs1'
  | 'bytes';

export interface DataTypeInfo {
  id: DataType;
  /** Tile label on Create ("Product no."). */
  label: string;
  /** Editor title for a new code ("Wi-Fi network"). */
  title: string;
  /** The format a new code of this type starts in, until another is picked. */
  naturalFormat: string;
}

/** The Create grid, in order (DESIGN.md, "Create"). */
export const DATA_TYPES: readonly DataTypeInfo[] = [
  { id: 'text', label: 'Text', title: 'Text', naturalFormat: 'qr' },
  { id: 'link', label: 'Link', title: 'Link', naturalFormat: 'qr' },
  { id: 'wifi', label: 'Wi-Fi', title: 'Wi-Fi network', naturalFormat: 'qr' },
  { id: 'contact', label: 'Contact', title: 'Contact', naturalFormat: 'qr' },
  { id: 'event', label: 'Event', title: 'Event', naturalFormat: 'qr' },
  { id: 'email', label: 'Email', title: 'Email', naturalFormat: 'qr' },
  { id: 'phone', label: 'Phone', title: 'Phone number', naturalFormat: 'qr' },
  { id: 'message', label: 'Message', title: 'Text message', naturalFormat: 'qr' },
  { id: 'location', label: 'Location', title: 'Location', naturalFormat: 'qr' },
  { id: 'product', label: 'Product no.', title: 'Product number', naturalFormat: 'ean13' },
  { id: 'gs1', label: 'GS1 data', title: 'GS1 data', naturalFormat: 'gs1-128' },
  { id: 'bytes', label: 'Raw bytes', title: 'Raw bytes', naturalFormat: 'qr' },
];

export function dataTypeInfo(type: DataType): DataTypeInfo {
  return DATA_TYPES.find((t) => t.id === type)!;
}

// ---------------------------------------------------------------------------------------------
// Fields

export type FieldKind =
  | 'text'
  | 'multiline'
  | 'secret'
  | 'toggle'
  | 'choice'
  | 'url'
  | 'email'
  | 'phone'
  | 'number'
  /** "YYYY-MM-DD", or "YYYY-MM-DD HH:mm" (local) unless the `allDay` field is on. */
  | 'datetime'
  /** GS1 dates as YYMMDD. */
  | 'yymmdd'
  | 'digits'
  | 'hex';

export interface FieldSpec {
  key: string;
  label: string;
  kind: FieldKind;
  options?: readonly { value: string; label: string }[];
}

/**
 * Flips the sign of a typed number, for keypads without a minus key (iOS's decimal pad).
 * "47.6" → "-47.6", "−122.3" → "122.3", "" → "-".
 */
export function toggleSign(value: string): string {
  const t = value.trim();
  if (/^[-−]/.test(t)) return t.slice(1);
  if (t.startsWith('+')) return `-${t.slice(1)}`;
  return `-${t}`;
}

/**
 * Lays typed digits out as an event time, so the field can use a number pad: "202612131" →
 * "2026-12-13 1". A separator only appears once a digit follows it, so backspace works.
 */
export function maskEventTime(value: string, allDay: boolean): string {
  const digits = value.replace(/\D/g, '').slice(0, allDay ? 8 : 12);
  const parts = [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6, 8)];
  const date = parts.filter(Boolean).join('-');
  if (allDay || digits.length <= 8) return date;
  return `${date} ${[digits.slice(8, 10), digits.slice(10, 12)].filter(Boolean).join(':')}`;
}

/**
 * The wall-clock time an event field names, for a date picker; null when it names none. A date
 * alone is 09:00, the time the payload gives it.
 */
export function eventFieldDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/.exec(value.trim());
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 9, m[5] ? +m[5] : 0);
  return Number.isNaN(d.getTime()) || d.getDate() !== +m[3] ? null : d;
}

/** An event field as the device writes dates: "Dec 13, 2026, 7:30 PM", or the day when all day. */
export function eventFieldLabel(value: string, allDay: boolean): string {
  const time = fieldEventTime(value, allDay, undefined);
  return time ? formatEventTime(time) : value;
}

/** A picked date as an event field: "2026-12-13 19:30", or "2026-12-13" when all day. */
export function eventFieldFromDate(date: Date, allDay: boolean): string {
  const d = `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return allDay ? d : `${d} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * What an empty event time's picker starts on, as in Calendar: the next whole hour, and an end
 * an hour after the start (the same day when all day).
 */
export function suggestedEventTime(
  key: 'start' | 'end',
  start: string,
  allDay: boolean,
  now: Date
): Date {
  const from = key === 'end' ? eventFieldDate(start) : null;
  if (from) return allDay ? from : new Date(from.getTime() + 3_600_000);
  const next = new Date(now);
  next.setHours(now.getHours() + 1, 0, 0, 0);
  return key === 'end' && !allDay ? new Date(next.getTime() + 3_600_000) : next;
}

/** Which keyboard suits typing a format's payload. */
export type PayloadEntry = 'digits' | 'digits-dashes' | 'capitals' | 'text';

export function payloadEntry(format: string): PayloadEntry {
  switch (getFormat(format)?.input.charset) {
    case 'digits':
      return 'digits';
    case 'isbn':
    case 'issn':
    case 'ismn':
    case 'code11':
      return 'digits-dashes';
    case 'code39':
    case 'codabar':
    case 'alnum':
    case 'hex':
    case 'daft':
    case 'japanpost':
    case 'bc412':
    case 'vin':
      return 'capitals';
    default:
      return 'text';
  }
}

export type FieldValue = string | boolean;
export type FieldValues = Record<string, FieldValue>;

export const WIFI_SECURITY_OPTIONS = [
  { value: 'WPA', label: 'WPA/2/3' },
  { value: 'WEP', label: 'WEP' },
  { value: 'nopass', label: 'None' },
] as const;

/** The fields each data type shows, in order. */
export const FIELD_SPECS: Record<DataType, readonly FieldSpec[]> = {
  text: [{ key: 'text', label: 'Text', kind: 'multiline' }],
  link: [{ key: 'url', label: 'Link', kind: 'url' }],
  wifi: [
    { key: 'ssid', label: 'Name', kind: 'text' },
    { key: 'password', label: 'Password', kind: 'secret' },
    { key: 'security', label: 'Security', kind: 'choice', options: WIFI_SECURITY_OPTIONS },
    { key: 'hidden', label: 'Hidden network', kind: 'toggle' },
  ],
  contact: [
    { key: 'givenName', label: 'First name', kind: 'text' },
    { key: 'familyName', label: 'Last name', kind: 'text' },
    { key: 'org', label: 'Company', kind: 'text' },
    { key: 'title', label: 'Job title', kind: 'text' },
    { key: 'phone', label: 'Phone', kind: 'phone' },
    { key: 'email', label: 'Email', kind: 'email' },
    { key: 'url', label: 'Website', kind: 'url' },
    { key: 'address', label: 'Address', kind: 'multiline' },
    { key: 'note', label: 'Note', kind: 'multiline' },
  ],
  event: [
    { key: 'summary', label: 'Title', kind: 'text' },
    { key: 'location', label: 'Location', kind: 'text' },
    { key: 'allDay', label: 'All-day', kind: 'toggle' },
    { key: 'start', label: 'Starts', kind: 'datetime' },
    { key: 'end', label: 'Ends', kind: 'datetime' },
    { key: 'description', label: 'Notes', kind: 'multiline' },
  ],
  email: [
    { key: 'to', label: 'To', kind: 'email' },
    { key: 'subject', label: 'Subject', kind: 'text' },
    { key: 'body', label: 'Message', kind: 'multiline' },
  ],
  phone: [{ key: 'number', label: 'Number', kind: 'phone' }],
  message: [
    { key: 'to', label: 'To', kind: 'phone' },
    { key: 'body', label: 'Message', kind: 'multiline' },
  ],
  location: [
    { key: 'latitude', label: 'Latitude', kind: 'number' },
    { key: 'longitude', label: 'Longitude', kind: 'number' },
    { key: 'query', label: 'Place', kind: 'text' },
  ],
  product: [{ key: 'number', label: 'Number', kind: 'digits' }],
  gs1: [
    { key: 'gtin', label: 'GTIN (01)', kind: 'digits' },
    { key: 'expiry', label: 'Expiry (17)', kind: 'yymmdd' },
    { key: 'batch', label: 'Batch or lot (10)', kind: 'text' },
    { key: 'serial', label: 'Serial (21)', kind: 'text' },
    { key: 'more', label: 'More', kind: 'text' },
  ],
  bytes: [{ key: 'hex', label: 'Bytes', kind: 'hex' }],
};

function emptyFields(type: DataType): FieldValues {
  const out: FieldValues = {};
  for (const f of FIELD_SPECS[type]) {
    out[f.key] = f.kind === 'toggle' ? false : f.kind === 'choice' ? f.options![0].value : '';
  }
  return out;
}

const str = (v: FieldValue | undefined) => (typeof v === 'string' ? v : '');
const bool = (v: FieldValue | undefined) => v === true;

/**
 * Parsed data the fields do not show (a contact's second phone, a Wi-Fi network's EAP
 * settings, an event's time zone, a place's altitude), kept so editing one field does not drop
 * the rest.
 */
export type Extras =
  | { type: 'wifi'; data: WifiData }
  | { type: 'contact'; data: ContactData }
  | { type: 'event'; data: EventData }
  | { type: 'email'; data: EmailData }
  | { type: 'location'; data: GeoData }
  | null;

// Event times ---------------------------------------------------------------------------------

const pad = (n: number | undefined, w = 2) => String(n ?? 0).padStart(w, '0');

/** An event time as its field shows it: a UTC time in the device's time, others as written. */
function eventTimeField(time: EventTime | undefined): string {
  if (!time) return '';
  const t = shownEventTime(time);
  const d = `${pad(t.year, 4)}-${pad(t.month)}-${pad(t.day)}`;
  return t.allDay ? d : `${d} ${pad(t.hour)}:${pad(t.minute)}`;
}

function utcTime(d: Date): EventTime {
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: 0,
    zone: 'UTC',
    allDay: false,
  };
}

/** An event's Starts, Ends and All-day fields. */
export function eventTimeFields(d: Pick<EventData, 'start' | 'end'>): FieldValues {
  return {
    allDay: d.start?.allDay ?? false,
    start: eventTimeField(d.start),
    end: eventTimeField(shownEventEnd(d)),
  };
}

function fieldEventTime(
  value: string,
  allDay: boolean,
  previous: EventTime | undefined
): EventTime | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/.exec(value.trim());
  if (!m) return undefined;
  // Unchanged: as it was written, seconds included.
  if (previous && !allDay && value === eventTimeField(previous)) return previous;
  if (!allDay && previous?.zone && standardZone(previous.zone) === 'UTC') {
    const local = eventFieldDate(value);
    if (local) return utcTime(local);
  }
  const t: EventTime = { year: +m[1], month: +m[2], day: +m[3], allDay };
  if (!allDay) {
    t.hour = m[4] !== undefined ? +m[4] : 9;
    t.minute = m[5] !== undefined ? +m[5] : 0;
    t.second = 0;
    if (previous?.zone) t.zone = previous.zone;
  }
  return t;
}

/** The event times the fields name. An all-day end is the last day. */
function fieldEventTimes(
  fields: FieldValues,
  base: EventData | undefined
): Pick<EventData, 'start' | 'end'> {
  const allDay = bool(fields.allDay);
  return {
    start: fieldEventTime(str(fields.start), allDay, base?.start),
    end: fieldEventTime(str(fields.end), allDay, base?.end ?? base?.start),
  };
}

/** The zones to name beside Starts and Ends: none when they are in the device's time. */
export function editorZoneLabels(state: EditorState): { start?: string; end?: string } {
  if (state.type !== 'event') return {};
  const base = state.extras?.type === 'event' ? state.extras.data : undefined;
  return eventZoneLabels(fieldEventTimes(state.fields, base));
}

/** A contact's first and last name fields. Without an N value they come from the display name. */
function nameFields(d: ContactData): { given: string; family: string } {
  if (d.givenName || d.familyName) return { given: d.givenName, family: d.familyName };
  // A company's card (Contacts, Maps) has its name in both FN and ORG: it is not a person's.
  if (isCompanyCard(d)) return { given: '', family: '' };
  const words = d.name.trim().split(/\s+/);
  const family = words.length > 1 ? words.pop()! : '';
  return { given: words.join(' '), family };
}

const isCompanyCard = (d: ContactData) =>
  !d.givenName && !d.familyName && d.org !== '' && [d.org, d.orgParts?.[0]].includes(d.name);

// Fields → payload ------------------------------------------------------------------------------

const list = (s: string) =>
  s
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter((x) => x !== '');

/** "example.com/menu" → "https://example.com/menu"; anything with a scheme is kept. */
export function normalizeLink(url: string): string {
  const t = url.trim();
  if (t === '' || /^[a-z][a-z0-9+.-]*:/i.test(t)) return t;
  return /^[^\s/]+\.[^\s/]{2,}/.test(t) ? `https://${t}` : t;
}

/** Bytes as the Raw bytes payload shows them: "FF D8 FF E0". */
export const bytesPayload = (bytes: Uint8Array) => toHex(bytes).toUpperCase();

function parseHexOrNull(hex: string): Uint8Array | null {
  try {
    return fromHex(hex);
  } catch {
    return null;
  }
}

/** Builds the payload text from a data type's fields. */
export function buildPayload(type: DataType, fields: FieldValues, extras: Extras = null): string {
  const f = (k: string) => str(fields[k]);
  switch (type) {
    case 'text':
      return f('text');
    case 'link':
      return normalizeLink(f('url'));
    case 'wifi': {
      if (f('ssid') === '') return '';
      const base = extras?.type === 'wifi' ? extras.data : undefined;
      const choice = f('security') || 'WPA';
      // Keep a scanned WPA2/WPA3/WPA2-EAP as it was unless the choice moved off WPA.
      const security =
        choice === 'WPA' && base && /^WPA/.test(base.security) ? base.security : choice;
      return encodeWifi({
        ssid: f('ssid'),
        password: choice === 'nopass' ? '' : f('password'),
        security,
        hidden: bool(fields.hidden),
        ...(base?.eap && security === base.security ? { eap: base.eap } : {}),
      });
    }
    case 'contact': {
      const keys = [
        'givenName',
        'familyName',
        'org',
        'title',
        'phone',
        'email',
        'url',
        'address',
        'note',
      ];
      if (keys.every((k) => f(k).trim() === '')) return '';
      const base = extras?.type === 'contact' ? extras.data : undefined;
      const first = <T extends { value: string; type: string }>(
        values: T[] | undefined,
        value: string,
        type: string
      ) => {
        const rest = (values ?? []).slice(1);
        return value.trim() === ''
          ? rest
          : [{ type, ...values?.[0], value: value.trim() } as T, ...rest];
      };
      const givenName = f('givenName').trim();
      const familyName = f('familyName').trim();
      const { middleName, prefix, suffix } = (givenName || familyName) && base ? base : {};
      // The display name is kept while the name it belongs to is ("Dr. Ana Lima", "山田 太郎").
      const was = base && nameFields(base);
      const sameName = was && was.given === givenName && was.family === familyName;
      return encodeVCard({
        name:
          sameName && !isCompanyCard(base!)
            ? base!.name
            : joinName(givenName, familyName, prefix, middleName, suffix),
        givenName,
        familyName,
        middleName,
        prefix,
        suffix,
        birthday: base?.birthday,
        birthdayDate: base?.birthdayDate,
        org: f('org').trim(),
        orgParts: base?.orgParts,
        title: f('title').trim(),
        phones: first(base?.phones, f('phone'), 'mobile'),
        emails: first(base?.emails, f('email'), ''),
        addresses: first(base?.addresses, f('address'), ''),
        urls: [f('url').trim(), ...(base?.urls ?? []).slice(1)].filter((u) => u !== ''),
        note: f('note'),
      });
    }
    case 'event': {
      const base = extras?.type === 'event' ? extras.data : undefined;
      const allDay = bool(fields.allDay);
      const { start, end: last } = fieldEventTimes(fields, base);
      const end = last && allDay ? addDays(last, 1) : last;
      if (f('summary') === '' && !start && f('location') === '' && f('description') === '') {
        return '';
      }
      return encodeVEvent({
        summary: f('summary'),
        start,
        end,
        location: f('location'),
        description: f('description'),
        url: base?.url ?? '',
        recurrence: base?.recurrence ?? '',
      });
    }
    case 'email': {
      const base = extras?.type === 'email' ? extras.data : undefined;
      const to = list(f('to'));
      if (to.length === 0 && f('subject') === '' && f('body') === '') return '';
      return encodeMailto({
        to,
        cc: base?.cc ?? [],
        bcc: base?.bcc ?? [],
        subject: f('subject'),
        body: f('body'),
      });
    }
    case 'phone':
      return f('number').trim() === '' ? '' : encodeTel(f('number').trim());
    case 'message': {
      const recipients = list(f('to')).map((r) => r.replace(/\s/g, ''));
      if (recipients.length === 0 && f('body') === '') return '';
      return encodeSms({ recipients, body: f('body') });
    }
    case 'location': {
      const lat = Number(f('latitude').trim().replace(',', '.'));
      const lon = Number(f('longitude').trim().replace(',', '.'));
      const ok =
        f('latitude').trim() !== '' &&
        f('longitude').trim() !== '' &&
        Number.isFinite(lat) &&
        Number.isFinite(lon) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lon) <= 180;
      if (!ok) return '';
      const query = f('query').trim();
      // Height and accuracy belong to the point they were measured at.
      const base = extras?.type === 'location' ? extras.data : undefined;
      const same = base?.latitude === lat && base.longitude === lon;
      return encodeGeo({
        ...(same ? base : {}),
        latitude: lat,
        longitude: lon,
        query,
      });
    }
    case 'product':
      return f('number').replace(/\s/g, '');
    case 'gs1': {
      const elements = [
        { ai: '01', raw: f('gtin').replace(/\s/g, '') },
        { ai: '17', raw: f('expiry').replace(/\s/g, '') },
        { ai: '10', raw: f('batch').trim() },
        { ai: '21', raw: f('serial').trim() },
      ].filter((e) => e.raw !== '');
      return toGs1Hri(elements) + f('more').trim();
    }
    case 'bytes': {
      const bytes = parseHexOrNull(f('hex'));
      return bytes ? bytesPayload(bytes) : f('hex');
    }
  }
}

// Payload → fields ------------------------------------------------------------------------------

/**
 * Reads a payload back into a data type's fields with the existing parsers. Returns null when
 * the payload is not of this type, so the fields keep their last values.
 */
export function parsePayload(
  type: DataType,
  payload: string,
  now = new Date()
): { fields: FieldValues; extras: Extras } | null {
  const fields = emptyFields(type);
  if (payload === '') return { fields, extras: null };
  switch (type) {
    case 'text':
      return { fields: { text: payload }, extras: null };
    case 'link':
      return { fields: { url: payload }, extras: null };
    case 'wifi': {
      const p = parseWifi(payload);
      if (!p) return null;
      const s = String(p.data.security);
      const security = /^WPA/i.test(s) ? 'WPA' : s === 'WEP' ? 'WEP' : 'nopass';
      return {
        fields: { ssid: p.data.ssid, password: p.data.password, security, hidden: p.data.hidden },
        extras: { type: 'wifi', data: p.data },
      };
    }
    case 'contact': {
      const p = parseVCard(payload) ?? parseMecard(payload);
      if (!p) return null;
      const d = p.data;
      const { given, family } = nameFields(d);
      return {
        fields: {
          givenName: given,
          familyName: family,
          org: d.org,
          title: d.title,
          phone: d.phones[0]?.value ?? '',
          email: d.emails[0]?.value ?? '',
          url: d.urls[0] ?? '',
          address: d.addresses[0]?.value ?? '',
          note: d.note,
        },
        extras: { type: 'contact', data: d },
      };
    }
    case 'event': {
      const p = parseVEvent(payload);
      if (!p) return null;
      const d = p.data;
      return {
        fields: {
          summary: d.summary,
          location: d.location,
          ...eventTimeFields(d),
          description: d.description,
        },
        extras: { type: 'event', data: d },
      };
    }
    case 'email': {
      const p = isEmailAddress(payload)
        ? { data: { to: [payload], cc: [], bcc: [], subject: '', body: '' } }
        : parseEmail(payload);
      if (!p) return null;
      return {
        fields: { to: p.data.to.join(', '), subject: p.data.subject, body: p.data.body },
        extras: { type: 'email', data: p.data },
      };
    }
    case 'phone': {
      const m = /^tel:(.+)$/i.exec(payload);
      return m ? { fields: { number: percentDecode(m[1]).split(';')[0] }, extras: null } : null;
    }
    case 'message': {
      const p = parseSms(payload);
      if (!p) return null;
      return { fields: { to: p.data.recipients.join(', '), body: p.data.body }, extras: null };
    }
    case 'location': {
      const p = parseGeo(payload);
      if (!p) return null;
      return {
        fields: {
          latitude: String(p.data.latitude),
          longitude: String(p.data.longitude),
          query: p.data.query ?? '',
        },
        extras: { type: 'location', data: p.data },
      };
    }
    case 'product':
      return /^[0-9X\s-]+$/i.test(payload) ? { fields: { number: payload }, extras: null } : null;
    case 'gs1': {
      const data =
        parseGs1Hri(payload, now) ?? parseGs1Raw(payload, now) ?? parseDigitalLink(payload, now);
      if (!data) return null;
      const known: Record<string, string> = {
        '01': 'gtin',
        '17': 'expiry',
        '10': 'batch',
        '21': 'serial',
      };
      const out = emptyFields('gs1');
      const rest: { ai: string; raw: string }[] = [];
      for (const e of data.elements) {
        const key = known[e.ai];
        if (key && out[key] === '') out[key] = e.raw;
        else rest.push(e);
      }
      out.more = toGs1Hri(rest);
      return { fields: out, extras: null };
    }
    case 'bytes': {
      const bytes = parseHexOrNull(payload);
      return bytes ? { fields: { hex: bytesPayload(bytes) }, extras: null } : null;
    }
  }
}

/** The data type to edit a stored code as. */
export function dataTypeForCode(
  code: Pick<Code, 'parsedType' | 'contentType' | 'bytes' | 'text'>
): DataType {
  if (code.contentType === 'binary' || !isValidUtf8(code.bytes)) return 'bytes';
  const map: Partial<Record<ParsedType, DataType>> = {
    wifi: 'wifi',
    url: 'link',
    vcard: 'contact',
    mecard: 'contact',
    vevent: 'event',
    email: 'email',
    tel: 'phone',
    sms: 'message',
    geo: 'location',
    isbn: 'product',
  };
  if (code.parsedType === 'gs1') return /^\d{8,14}$/.test(code.text.trim()) ? 'product' : 'gs1';
  return map[code.parsedType] ?? 'text';
}

/** The data type a "Start with a format" code begins as. */
export function dataTypeForFormat(entry: FormatEntry): DataType {
  if (entry.input.syntax === 'gs1' || entry.input.syntax === 'gs1-composite') return 'gs1';
  if (entry.category === 'retail' && entry.input.charset !== 'any') return 'product';
  return 'text';
}

// ---------------------------------------------------------------------------------------------
// Symbol options

export interface ErrorCorrectionChoice {
  value: string;
  /** "M" or "L2". */
  label: string;
  /** "15%". */
  recovery: string;
}

export function errorCorrectionChoices(format: string): ErrorCorrectionChoice[] {
  return (getFormat(format)?.errorCorrection ?? []).map((l) => {
    const [label, recovery] = l.label.split(' · ');
    return { value: l.value, label, recovery: recovery ?? '' };
  });
}

/** The level a format starts at: its bwip-js default, else M, else the lowest. */
export function defaultErrorCorrection(format: string): string | null {
  const entry = getFormat(format);
  const levels = entry?.errorCorrection ?? [];
  if (levels.length === 0) return null;
  const preset = entry?.bwipOptions.eclevel;
  if (typeof preset === 'string' && levels.some((l) => l.value === preset)) return preset;
  return levels.find((l) => l.value === 'M')?.value ?? levels[0].value;
}

export interface SizeChoice {
  /** The bwip-js `version`, or null for Auto. */
  value: string | null;
  label: string;
}

const DM_SQUARE = [
  10, 12, 14, 16, 18, 20, 22, 24, 26, 32, 36, 40, 44, 48, 52, 64, 72, 80, 88, 96, 104, 120, 132,
  144,
];
const DM_RECT = ['8x18', '8x32', '12x26', '12x36', '16x36', '16x48'];

/** Size choices for the Size row: Auto, then the format's versions, smallest first. */
export function sizeChoices(format: string): SizeChoice[] {
  const entry = getFormat(format);
  const auto: SizeChoice = { value: null, label: 'Auto' };
  const bcid = entry?.bcid ?? '';
  const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
  if (/^(gs1|hibc)?qrcode$/.test(bcid)) {
    return [
      auto,
      ...range(40).map((v) => ({ value: String(v), label: `v${v} · ${17 + 4 * v}×${17 + 4 * v}` })),
    ];
  }
  if (bcid === 'microqrcode') {
    return [
      auto,
      ...range(4).map((v) => ({ value: `M${v}`, label: `M${v} · ${9 + 2 * v}×${9 + 2 * v}` })),
    ];
  }
  if (bcid === 'rectangularmicroqrcode') {
    return [auto, ...RMQR_VERSIONS.map((v) => ({ value: v, label: v.replace('x', '×') }))];
  }
  if (bcid === 'hanxin') {
    return [
      auto,
      ...range(84).map((v) => ({ value: String(v), label: `v${v} · ${21 + 2 * v}×${21 + 2 * v}` })),
    ];
  }
  if (/^(gs1|hibc)?datamatrix$/.test(bcid)) {
    return [auto, ...DM_SQUARE.map((n) => ({ value: `${n}x${n}`, label: `${n}×${n}` }))];
  }
  if (/^(gs1|hibc)?datamatrixrectangular$/.test(bcid)) {
    return [auto, ...DM_RECT.map((v) => ({ value: v, label: v.replace('x', '×') }))];
  }
  return [auto];
}

export interface SymbolOptions {
  /** Error correction level, or null when the format has none. */
  eclevel: string | null;
  /** The bwip-js version, or null for Auto. */
  version: string | null;
  /** RRGGBB. */
  barcolor: string;
  backgroundcolor: string;
  quietZone: boolean;
}

function defaultSymbolOptions(format: string, quietZone: boolean): SymbolOptions {
  return {
    eclevel: defaultErrorCorrection(format),
    version: null,
    barcolor: DEFAULT_BAR_COLOR,
    backgroundcolor: DEFAULT_BACKGROUND_COLOR,
    quietZone,
  };
}

/** Keeps options that still apply after a format change; resets the rest. */
function fitOptionsToFormat(options: SymbolOptions, format: string): SymbolOptions {
  const levels = errorCorrectionChoices(format);
  const eclevel = levels.some((l) => l.value === options.eclevel)
    ? options.eclevel
    : defaultErrorCorrection(format);
  const version = sizeChoices(format).some((s) => s.value === options.version)
    ? options.version
    : null;
  return { ...options, eclevel, version };
}

// ---------------------------------------------------------------------------------------------
// State

export type EditorMode = 'new' | 'edit-created' | 'edit-scanned';

export interface EditorState {
  mode: EditorMode;
  /** The code being edited (null for a new code). */
  sourceId: string | null;
  /** True when a new code started from "Start with a format". */
  startedFromFormat: boolean;
  type: DataType;
  fields: FieldValues;
  extras: Extras;
  /** The exact text that will be encoded (Raw bytes: hex). Editable. */
  payload: string;
  /** False after a payload edit the type's parser could not read; the fields keep old values. */
  fieldsInSync: boolean;
  format: string;
  /** The user picked the format in this editor (so it is remembered for the type). */
  formatPicked: boolean;
  options: SymbolOptions;
  /** The user's name; empty means the automatic name. */
  name: string;
}

export type FormatMemoryMap = Partial<Record<DataType, string>>;

/** Persistence for "remembers the last format picked for that type" (src/data/format-memory). */
export interface FormatMemory {
  load(): Promise<FormatMemoryMap>;
  remember(type: DataType, format: string): Promise<void>;
}

export interface NewEditorOptions {
  /** Last formats picked per type (FormatMemory.load). */
  lastFormats?: FormatMemoryMap;
  /** Settings → Creating → Add quiet zone. Defaults to on. */
  quietZone?: boolean;
}

/** The format a new code of this type starts in: the last one picked, else the natural one. */
export function startingFormat(type: DataType, lastFormats: FormatMemoryMap = {}): string {
  const last = lastFormats[type];
  return last && getFormat(last)?.creatable ? last : dataTypeInfo(type).naturalFormat;
}

/** A new code from a data type (Create → "Start with a data type"). */
export function newEditor(type: DataType, opts: NewEditorOptions = {}): EditorState {
  const format = startingFormat(type, opts.lastFormats);
  const fields = emptyFields(type);
  return {
    mode: 'new',
    sourceId: null,
    startedFromFormat: false,
    type,
    fields,
    extras: null,
    payload: buildPayload(type, fields),
    fieldsInSync: true,
    format,
    formatPicked: false,
    options: defaultSymbolOptions(format, opts.quietZone ?? true),
    name: '',
  };
}

/** A new code from a format (Create → "Start with a format"). */
export function newEditorForFormat(format: string, opts: NewEditorOptions = {}): EditorState {
  const entry = getFormat(format);
  if (!entry?.creatable) throw new Error(`${format} cannot be created`);
  const type = dataTypeForFormat(entry);
  return {
    ...newEditor(type, opts),
    startedFromFormat: true,
    format,
    options: defaultSymbolOptions(format, opts.quietZone ?? true),
  };
}

/** The text a stored code's payload field starts with. */
function payloadForCode(code: Code, entry: FormatEntry | undefined, type: DataType): string {
  if (type === 'bytes') return bytesPayload(code.bytes);
  if (code.kind === 'created' || !entry) return code.text;
  return editableText(entry, code.text);
}

/**
 * Edits a stored code: a created one can be saved in place or as a copy; a scanned one only
 * as a copy (DESIGN.md, "Editing"). Formats that cannot be created fall back to the type's
 * natural format.
 */
export function editorFromCode(
  code: Code,
  opts: { now?: Date; quietZone?: boolean } = {}
): EditorState {
  const type = dataTypeForCode(code);
  let entry = getFormat(code.format);
  const payload = payloadForCode(code, entry, type);
  if (!entry?.creatable) entry = getFormat(dataTypeInfo(type).naturalFormat)!;
  // A scanned ISMN's dashes cannot be recovered; it is the EAN-13 it was printed as.
  if (
    type !== 'bytes' &&
    entry.zxing === 'EAN13' &&
    !checkInput(entry, payload).ok &&
    checkInput(getFormat('ean13')!, payload).ok
  ) {
    entry = getFormat('ean13')!;
  }
  const format = entry.id;
  const parsed = parsePayload(type, payload, opts.now);
  const ro = code.renderOptions;
  let options = defaultSymbolOptions(format, ro?.quietZone ?? opts.quietZone ?? true);
  if (code.kind === 'created' && ro) {
    options = fitOptionsToFormat(
      {
        eclevel: ro.eclevel ?? options.eclevel,
        version: ro.version ?? null,
        barcolor: normalizeColor(ro.barcolor) ?? DEFAULT_BAR_COLOR,
        backgroundcolor: normalizeColor(ro.backgroundcolor) ?? DEFAULT_BACKGROUND_COLOR,
        quietZone: ro.quietZone ?? true,
      },
      format
    );
  } else if (code.symbol.ecLevel) {
    options = fitOptionsToFormat({ ...options, eclevel: code.symbol.ecLevel }, format);
  }
  return {
    mode: code.kind === 'created' ? 'edit-created' : 'edit-scanned',
    sourceId: code.id,
    startedFromFormat: false,
    type,
    fields: parsed?.fields ?? emptyFields(type),
    extras: parsed?.extras ?? null,
    payload,
    fieldsInSync: parsed !== null,
    format,
    formatPicked: false,
    options,
    name: code.name ?? '',
  };
}

// Edits -------------------------------------------------------------------------------------------

/** Changes one field; the payload is rebuilt from the fields. */
export function setField(state: EditorState, key: string, value: FieldValue): EditorState {
  const fields = { ...state.fields, [key]: value };
  if (state.type === 'event' && key === 'start') fields.end = followStart(state.fields, value);
  return {
    ...state,
    fields,
    payload: buildPayload(state.type, fields, state.extras),
    fieldsInSync: true,
  };
}

/** Fills in where the device is, to 6 decimals (about 10 cm). The place's name is kept. */
export function setCoordinates(
  state: EditorState,
  latitude: number,
  longitude: number
): EditorState {
  const text = (degrees: number) => String(Number(degrees.toFixed(6)));
  return setField(setField(state, 'latitude', text(latitude)), 'longitude', text(longitude));
}

/** Moving an event's start moves its end with it, keeping the length, as in Calendar. */
function followStart(fields: FieldValues, start: FieldValue): FieldValue {
  const { start: was, end, allDay } = fields;
  if (typeof was !== 'string' || typeof end !== 'string' || typeof start !== 'string') return end;
  const [from, to, until] = [eventFieldDate(was), eventFieldDate(start), eventFieldDate(end)];
  if (!from || !to || !until) return end;
  return eventFieldFromDate(
    new Date(until.getTime() + to.getTime() - from.getTime()),
    allDay === true
  );
}

/** Edits the payload text directly; the fields follow when the type's parser can read it. */
export function setPayload(state: EditorState, payload: string, now?: Date): EditorState {
  const parsed = parsePayload(state.type, payload, now);
  return {
    ...state,
    payload,
    ...(parsed ? { fields: parsed.fields, extras: parsed.extras } : {}),
    fieldsInSync: parsed !== null,
  };
}

export function setFormat(state: EditorState, format: string): EditorState {
  if (!getFormat(format)?.creatable) return state;
  return {
    ...state,
    format,
    formatPicked: true,
    options: fitOptionsToFormat(state.options, format),
  };
}

export function setErrorCorrection(state: EditorState, eclevel: string): EditorState {
  if (!errorCorrectionChoices(state.format).some((l) => l.value === eclevel)) return state;
  return { ...state, options: { ...state.options, eclevel } };
}

/** Size: a version from `sizeChoices`, or null for Auto. */
export function setSize(state: EditorState, version: string | null): EditorState {
  if (!sizeChoices(state.format).some((s) => s.value === version)) return state;
  return { ...state, options: { ...state.options, version } };
}

/** Colours as RRGGBB or #RRGGBB. Invalid hex is ignored; see `colorProblem` for contrast. */
export function setColors(state: EditorState, bar: string, background: string): EditorState {
  const b = normalizeColor(bar);
  const bg = normalizeColor(background);
  if (!b || !bg) return state;
  return { ...state, options: { ...state.options, barcolor: b, backgroundcolor: bg } };
}

export function setQuietZone(state: EditorState, quietZone: boolean): EditorState {
  return { ...state, options: { ...state.options, quietZone } };
}

export function setName(state: EditorState, name: string): EditorState {
  return { ...state, name };
}

// Derived ---------------------------------------------------------------------------------------

export function editorTitle(state: EditorState): string {
  if (state.mode !== 'new') return 'Edit code';
  return state.startedFromFormat ? formatName(state.format) : dataTypeInfo(state.type).title;
}

/** The Raw bytes payload as bytes, or null when the hex is incomplete. */
export function payloadBytes(state: EditorState): Uint8Array | null {
  return state.type === 'bytes' ? parseHexOrNull(state.payload) : null;
}

const bytesAsText = (bytes: Uint8Array) =>
  isValidUtf8(bytes) ? utf8Decode(bytes) : latin1Decode(bytes);

/** The text that will be encoded, tidied for the format (upper case for Code 39, …). */
export function effectiveText(state: EditorState): string {
  if (state.type === 'bytes') {
    const bytes = payloadBytes(state);
    return bytes ? bytesAsText(bytes) : '';
  }
  const entry = getFormat(state.format);
  return entry ? normalizeInput(entry, state.payload) : state.payload;
}

/** The bytes a reader will decode from the symbol (what a created code stores). */
export function encodedBytes(state: EditorState): Uint8Array {
  const bytes = payloadBytes(state);
  if (bytes) return bytes;
  const entry = getFormat(state.format);
  const text = effectiveText(state);
  return utf8Encode(entry ? encodedText(entry, text) : text);
}

export function renderOptions(state: EditorState): RenderOptions {
  const o = state.options;
  return {
    ...(o.eclevel ? { eclevel: o.eclevel } : {}),
    ...(o.version ? { version: o.version } : {}),
    barcolor: o.barcolor,
    backgroundcolor: o.backgroundcolor,
    quietZone: o.quietZone,
  };
}

/** What to draw for the live preview: pass to `renderCode` or `<CodeImage>`. */
export function renderInput(state: EditorState): RenderInput {
  const bytes = payloadBytes(state);
  return {
    format: state.format,
    text: effectiveText(state),
    ...(bytes ? { bytes } : {}),
    options: renderOptions(state),
  };
}

/** The preview's pills: format, version and size (when known), error correction. */
export function previewPills(state: EditorState, rendered?: RenderResult): string[] {
  const pills = [formatName(state.format)];
  if (rendered?.ok && rendered.sizeLabel) pills.push(rendered.sizeLabel);
  if (state.options.eclevel) pills.push(`EC ${state.options.eclevel}`);
  return pills;
}

/** Formats that can carry the payload (the Format picker, filtered); all of them when empty. */
export function formatChoices(state: EditorState): FormatEntry[] {
  const bytes = payloadBytes(state);
  if (state.type === 'bytes' && bytes && bytes.length > 0) return formatsForBytes(bytes);
  const text = state.payload;
  if (text === '') return FORMATS.filter((f) => f.creatable);
  return FORMATS.filter((f) => f.creatable && checkInput(f, normalizeInput(f, text)).ok);
}

/** A message when the colours would not keep the code dark on light, else null. */
export function colorProblem(options: EditorState['options']): string | null {
  return checkColors(options.barcolor, options.backgroundcolor)
    ? null
    : 'Use a dark color on a light background';
}

/** The automatic name: the Name field's placeholder. */
export function namePlaceholder(state: EditorState, now = new Date()): string {
  return createdCodeFields(createdInput(state), now).autoName;
}

export type SaveAction = 'save' | 'save-as-copy';

/** Save buttons for the mode: Save; Save and Save as copy; or only Save as copy (scanned). */
export function saveActions(state: EditorState): SaveAction[] {
  if (state.mode === 'new') return ['save'];
  if (state.mode === 'edit-created') return ['save', 'save-as-copy'];
  return ['save-as-copy'];
}

/** The CreatedInput for CodeStore: the encoded payload, its options and the name. */
export function createdInput(state: EditorState): CreatedInput {
  const bytes = payloadBytes(state);
  const name = state.name.trim();
  return {
    format: state.format,
    text: effectiveText(state),
    ...(bytes ? { bytes } : {}),
    renderOptions: renderOptions(state),
    name: name === '' ? null : name,
  };
}

export type SaveRequest =
  /** `store.saveCreated({ ...input, id })`; `id` is set when saving in place. */
  | { ok: true; kind: 'save'; id?: string; input: CreatedInput }
  /** `store.saveAsCopy(sourceId, input)`: a new created code with copiedFromId = sourceId. */
  | { ok: true; kind: 'save-as-copy'; sourceId: string; input: CreatedInput }
  | { ok: false; message: string };

/**
 * What to save for a button press. Fails with the render's message when the payload cannot
 * be drawn, and refuses actions the mode does not offer (a scanned code is never saved in
 * place).
 */
export function saveRequest(state: EditorState, action: SaveAction): SaveRequest {
  if (!saveActions(state).includes(action)) {
    return { ok: false, message: 'Scanned codes save as a copy' };
  }
  if (state.type === 'bytes' && !payloadBytes(state)) {
    return { ok: false, message: 'Use pairs of hex digits' };
  }
  const rendered = renderCode(renderInput(state));
  if (!rendered.ok) return { ok: false, message: rendered.message };
  const input = createdInput(state);
  if (action === 'save-as-copy') {
    return { ok: true, kind: 'save-as-copy', sourceId: state.sourceId!, input };
  }
  return state.mode === 'edit-created'
    ? { ok: true, kind: 'save', id: state.sourceId!, input }
    : { ok: true, kind: 'save', input };
}

/** After a save: the type and format to remember, when the format was picked here. */
export function formatToRemember(state: EditorState): { type: DataType; format: string } | null {
  return state.formatPicked ? { type: state.type, format: state.format } : null;
}
