/**
 * Text from outside the app (a vCard, an .ics file, a map link, copied coordinates, a link,
 * plain text) as a new code in the Editor. Nothing here throws or uses the network: text that
 * cannot be read as something better stays Text, exactly as it came.
 *
 *   importTarget(text, mimeType)     what the text is: a data type, and the text to fill it from
 *   importPayload(state, text)       fills an open Editor of that type (the pickers)
 *   addPickedValue(state, value)     adds a picked number or address to an open Editor
 *   importedEditor(target, options)  a new Editor, filled in (the share targets' route)
 *   decodeImport(bytes)              a shared file's bytes as text
 */
import { isValidUtf8, utf8Decode } from './bytes';
import {
  buildPayload,
  eventTimeFields,
  newEditor,
  normalizeLink,
  parsePayload,
  setField,
  setPayload,
  type DataType,
  type EditorState,
  type NewEditorOptions,
} from './editor';
import {
  coordinatesFromMapLink,
  encodeGeo,
  isMapLink,
  parseContent,
  parseCoordinates,
  parseGeo,
  parseVCard,
  parseVEvent,
  placeName,
  type EventTime,
  type ParsedType,
  type Place,
} from './parsers';
import { windows1252Decode } from './parsers/content-lines';
import { standardZone } from './time-zones';

export interface ImportTarget {
  type: DataType;
  /** What to give `importPayload`, in an Editor of `type`. */
  text: string;
  /** The code's name, when the shared text names what its link does not (a short map link). */
  name?: string;
}

const TYPES: Partial<Record<ParsedType, DataType>> = {
  wifi: 'wifi',
  mecard: 'contact',
  email: 'email',
  sms: 'message',
  tel: 'phone',
  geo: 'location',
  url: 'link',
};

/** Longer text around a map link is a message about a place, not the place's name. */
const PLACE_TEXT_MAX = 120;

/** Without a byte order mark or the blank space around it. */
const clean = (text: string) => text.replace(/^[\s\ufeff\0]+|[\ufeff\0]+$/g, '').trimEnd();

/** The text from its first BEGIN:<component> line, or null. */
function componentText(text: string, component: string, anywhere: boolean): string | null {
  const m = new RegExp(`^[ \\t]*BEGIN:(?:${component})[ \\t]*$`, 'im').exec(text);
  return m && (anywhere || m.index === 0) ? text.slice(m.index).trimStart() : null;
}

/** What shared or opened text is. `mimeType` is a hint, and may be wrong or missing. */
export function importTarget(text: string, mimeType = ''): ImportTarget {
  const t = clean(text);
  const card = componentText(t, 'VCARD', /vcard|directory/i.test(mimeType));
  if (card) return placeCard(card) ?? { type: 'contact', text: card };
  const calendar = componentText(t, 'VCALENDAR|VEVENT', /calendar|\bics\b/i.test(mimeType));
  if (calendar && parseVEvent(calendar)) return { type: 'event', text: calendar };
  const place = sharedPlace(t);
  if (place) return place;
  // A GS1 Digital Link is still a link here: the page is what was shared.
  if (/^https?:\/\/\S+$/i.test(t)) return { type: 'link', text: t };
  return { type: TYPES[parseContent({ text: t }).type] ?? 'text', text: t };
}

const location = (p: Place): ImportTarget => ({ type: 'location', text: encodeGeo(p) });

/**
 * A place shared by a maps app as a card ("Ferry Building.loc.vcf"): its URL is the map link.
 * A person or a business whose card happens to have a map link stays a contact.
 */
function placeCard(card: string): ImportTarget | null {
  const data = parseVCard(card)?.data;
  const link = data?.urls.find(isMapLink);
  if (!data || !link) return null;
  const fromMaps = /^[^:\n]*X-ABLabel[^:\n]*:map url\s*$/im.test(card);
  const bare = data.phones.length + data.emails.length === 0 && data.urls.length === 1;
  if (!fromMaps && !bare) return null;
  const place = coordinatesFromMapLink(link);
  const name = placeName(data.name);
  if (place) return location({ ...place, query: place.query ?? name });
  return { type: 'link', text: link, ...(name ? { name } : {}) };
}

/** A map link or coordinates, alone or with the place's name. */
function sharedPlace(text: string): ImportTarget | null {
  const links = /^https?:\/\/\S+$/i.test(text)
    ? [text]
    : (text.match(/\bhttps?:\/\/[^\s<>"]+/gi) ?? []);
  if (links.length > 1) return null;
  if (links.length === 1) {
    const at = text.indexOf(links[0]);
    // A link in a sentence can take its punctuation with it.
    const link = text.length === links[0].length ? links[0] : links[0].replace(/[.,;:!?'”’]+$/, '');
    if (!isMapLink(link)) return null;
    const around = `${text.slice(0, at)}\n${text.slice(at + link.length)}`;
    if (around.trim().length > PLACE_TEXT_MAX) return null;
    const place = coordinatesFromMapLink(link);
    if (place) return location({ ...place, query: place.query ?? nameAround(around) });
    const name = nameAround(around);
    return { type: 'link', text: link, ...(name ? { name } : {}) };
  }
  if (/^geo:/i.test(text)) {
    const place = coordinatesFromMapLink(text);
    // As it came, unless the pin was in its label ("geo:0,0?q=37.7955,-122.3937(Name)").
    return place && place.query !== parseGeo(text)?.data.query ? location(place) : null;
  }
  if (text.length > PLACE_TEXT_MAX * 2) return null;
  const alone = parseCoordinates(text);
  if (alone) return location(alone);
  const lines = text.split(/\r\n|\n|\r/);
  const found = lines.findIndex((line) => parseCoordinates(line));
  if (found < 0) return null;
  const query = nameAround(lines.filter((_, i) => i !== found).join('\n'));
  return location({ ...parseCoordinates(lines[found])!, query });
}

/** The words beside a link or coordinates, on one line: "Ferry Building, San Francisco". */
function nameAround(text: string): string {
  const lines = text
    .split(/\r\n|\n|\r/)
    .map((l) => placeName(l.replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, '')))
    .filter((l) => l !== '');
  return lines.join(', ');
}

// ---------------------------------------------------------------------------------------------
// Filling the Editor

/**
 * Fills the Editor from text of its type, replacing what was there. Contacts, events and places
 * are rebuilt from what the Editor understands, so a photo or an app's own properties stay out
 * of the code; the other types keep the text as it came. Text the type cannot read becomes the
 * payload as it is, as typing it there would.
 */
export function importPayload(state: EditorState, text: string, now?: Date): EditorState {
  const t = clean(text);
  const { type } = state;
  if (type === 'link') return setPayload(state, normalizeLink(t), now);
  const bareAddress = type === 'email' && !/^(mailto|matmsg):/i.test(t);
  if (!bareAddress && type !== 'contact' && type !== 'event' && type !== 'location') {
    return setPayload(state, t, now);
  }
  const parsed = parsePayload(type, t, now);
  if (!parsed) return setPayload(state, t, now);
  const { fields, extras } = tidy(parsed);
  const payload = buildPayload(type, fields, extras);
  // Read back, so the fields and extras are what the new payload says.
  const read = payload === '' ? null : parsePayload(type, payload, now);
  if (!read) return setPayload(state, t, now);
  return { ...state, fields: read.fields, extras: read.extras, payload, fieldsInSync: true };
}

type Parsed = NonNullable<ReturnType<typeof parsePayload>>;

/** Contacts formats numbers with no-break spaces and wraps them in invisible direction marks. */
const tidyPhone = (value: string) =>
  value
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\u2011/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

const oneLine = (value: string, between: string) =>
  value
    .split(/\s*\n\s*/)
    .filter((l) => l !== '')
    .join(between);

/** Values that make sense in the file they came in, but not in a code or a one-line field. */
function tidy({ fields, extras }: Parsed): Parsed {
  if (extras?.type === 'contact') {
    const phones = extras.data.phones
      .map((p) => ({ ...p, value: tidyPhone(p.value) }))
      .filter((p) => p.value !== '');
    return {
      fields: { ...fields, phone: phones[0]?.value ?? '' },
      extras: { type: 'contact', data: { ...extras.data, phones } },
    };
  }
  if (extras?.type === 'event') {
    const { start, end } = extras.data;
    const zoned = (time: EventTime | undefined) =>
      time?.zone ? { ...time, zone: standardZone(time.zone) } : time;
    const data = { ...extras.data, start: zoned(start), end: zoned(end) };
    return {
      fields: {
        ...fields,
        ...eventTimeFields(data),
        summary: oneLine(data.summary, ' '),
        // Apple Calendar writes a place's name and address on separate lines.
        location: oneLine(data.location, ', '),
        description: data.description.trim(),
      },
      extras: { type: 'event', data },
    };
  }
  return { fields, extras };
}

/** A number or address picked from Contacts: Phone's number, or one more in To. */
export function addPickedValue(state: EditorState, value: string): EditorState {
  const picked = state.type === 'email' ? value.trim() : tidyPhone(value);
  if (picked === '') return state;
  if (state.type === 'phone') return setField(state, 'number', picked);
  // What follows a comma or semicolon is dialled after the call connects. To is split at them.
  const [recipient] = picked.split(/[,;]/);
  const same = (a: string) =>
    state.type === 'email' ? a.trim().toLowerCase() : a.replace(/[^\d+*#]/g, '');
  const to = String(state.fields.to ?? '')
    .split(/[,;]/)
    .map((t) => t.trim())
    .filter((t) => t !== '');
  if (to.some((t) => same(t) === same(recipient))) return state;
  return setField(state, 'to', [...to, recipient.trim()].join(', '));
}

/** The Editor's state for an import: a new code of its type, filled in. */
export function importedEditor(
  target: ImportTarget,
  options: NewEditorOptions = {},
  now?: Date
): EditorState {
  const state = importPayload(newEditor(target.type, options), target.text, now);
  return target.name ? { ...state, name: target.name } : state;
}

// ---------------------------------------------------------------------------------------------
// Files

/**
 * A shared .vcf, .ics or text file as text: UTF-8 or UTF-16 by its byte order mark, else UTF-8,
 * else Windows-1252 (older Outlook).
 */
export function decodeImport(bytes: Uint8Array): string {
  const [a, b] = bytes;
  if ((a === 0xff && b === 0xfe) || (a === 0xfe && b === 0xff)) {
    const low = a === 0xff ? 0 : 1;
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode(bytes[i + low] | (bytes[i + 1 - low] << 8));
    }
    return out;
  }
  if (isValidUtf8(bytes)) return utf8Decode(bytes).replace(/^\ufeff/, '');
  // Folding by length can cut a UTF-8 character in two; unfolded, it is whole again.
  const unfolded = unfoldBytes(bytes);
  return isValidUtf8(unfolded) ? utf8Decode(unfolded) : windows1252Decode(bytes);
}

function unfoldBytes(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes.length);
  let n = 0;
  for (let i = 0; i < bytes.length; i++) {
    const eol = bytes[i] === 0x0d && bytes[i + 1] === 0x0a ? 2 : bytes[i] === 0x0a ? 1 : 0;
    const next = bytes[i + eol];
    if (eol && (next === 0x20 || next === 0x09)) i += eol;
    else out[n++] = bytes[i];
  }
  return out.slice(0, n);
}
