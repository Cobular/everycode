/**
 * Places from map links and copied coordinates, read offline: a short link's coordinates are
 * behind a redirect, so it stays a link.
 *
 *   coordinatesFromMapLink('https://maps.apple.com/?ll=37.7952,-122.3937&q=Ferry%20Building')
 *   parseCoordinates(`37°47'42.7"N 122°23'37.3"W`)
 */
import { parseGeo } from './uris';
import { parseUrl, type UrlData } from './url';
import { percentDecode, queryPairs } from './util';

export interface Place {
  latitude: number;
  longitude: number;
  /** The place's name, where there is one. */
  query?: string;
}

/** Six decimals is about 10 cm, and never prints as "1e-7". */
const round = (n: number) => Number(n.toFixed(6)) + 0;

function place(latitude: number, longitude: number, query = ''): Place | null {
  // Out of range is not a place. Swapping the numbers would be a guess, so nothing does.
  if (!(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180)) return null;
  const name = placeName(query);
  return {
    latitude: round(latitude),
    longitude: round(longitude),
    ...(name ? { query: name } : {}),
  };
}

/** A name to keep: on one line, and not a map app's word for "no name" or the coordinates. */
export function placeName(text: string): string {
  const name = text.replace(/\s+/g, ' ').trim();
  if (/^(dropped pin|marked location|my location|current location)$/i.test(name)) return '';
  return parseCoordinates(name) ? '' : name;
}

// ---------------------------------------------------------------------------------------------
// Copied coordinates

const NUMBER = String.raw`\d{1,3}(?:[.,]\d{1,20})?`;
const SMALL = String.raw`\d{1,2}(?:[.,]\d{1,20})?`;
const ANGLE = String.raw`([+-]?)\s?(${NUMBER})\s?(°?)(?:\s?(${SMALL})\s?'(?:\s?(${SMALL})\s?")?)?`;
const BETWEEN = String.raw`(\s?[,;/]\s?|\s)`;
const PATTERNS = {
  none: new RegExp(`^${ANGLE}${BETWEEN}${ANGLE}$`),
  after: new RegExp(`^${ANGLE}\\s?([NSEW])${BETWEEN}?${ANGLE}\\s?([NSEW])$`, 'i'),
  before: new RegExp(`^([NSEW])\\s?${ANGLE}${BETWEEN}([NSEW])\\s?${ANGLE}$`, 'i'),
};

const LABEL = /\b(?:lat(?:itude)?|lng|lon(?:g(?:itude)?)?)\b\s?[:=]?\s?/gi;

interface Angle {
  degrees: number;
  signed: boolean;
  decimals: number;
  comma: boolean;
  marked: boolean;
}

function angle(sign: string, whole: string, mark: string, min?: string, sec?: string) {
  const value = (s: string | undefined) => Number((s ?? '0').replace(',', '.'));
  if (value(min) >= 60 || value(sec) >= 60) return null;
  if (min !== undefined && (mark === '' || /[.,]/.test(whole))) return null;
  const size = value(whole) + value(min) / 60 + value(sec) / 3600;
  return {
    degrees: sign === '-' ? -size : size,
    signed: sign !== '',
    decimals: /[.,](\d+)$/.exec(whole)?.[1].length ?? 0,
    comma: whole.includes(','),
    marked: mark !== '',
  } satisfies Angle;
}

/**
 * Coordinates on their own: decimal degrees or degrees, minutes and seconds, with signs or
 * N/S/E/W, and with decimal commas ("37,7952; -122,3937"). Plain number pairs need the precision
 * a position has, so "12.50, 13.99" is not one. Null for anything else.
 */
export function parseCoordinates(text: string): { latitude: number; longitude: number } | null {
  if (text.length > 120) return null;
  const s = text
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[−–]/g, '-')
    .replace(/[″”“]|''|′′|’’/g, '"')
    .replace(/[′’‘ʹ´`]/g, "'")
    .replace(/[º˚]/g, '°')
    .replace(LABEL, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[([]\s?(.*?)\s?[)\]]$/, '$1');

  let first: Angle | null;
  let second: Angle | null;
  let between: string;
  let letters = '';
  let m = PATTERNS.none.exec(s);
  if (m) {
    first = angle(m[1], m[2], m[3], m[4], m[5]);
    between = m[6];
    second = angle(m[7], m[8], m[9], m[10], m[11]);
  } else if ((m = PATTERNS.after.exec(s))) {
    first = angle(m[1], m[2], m[3], m[4], m[5]);
    between = m[7] ?? ' ';
    second = angle(m[8], m[9], m[10], m[11], m[12]);
    letters = m[6] + m[13];
  } else if ((m = PATTERNS.before.exec(s))) {
    first = angle(m[2], m[3], m[4], m[5], m[6]);
    between = m[7];
    second = angle(m[9], m[10], m[11], m[12], m[13]);
    letters = m[1] + m[8];
  } else return null;
  if (!first || !second) return null;

  // "1,234,5,678" is a list of numbers; decimal commas need another separator between them.
  if ((first.comma || second.comma) && between === ',') return null;
  if (letters === '') {
    const precise =
      Math.min(first.decimals, second.decimals) >= 1 &&
      Math.max(first.decimals, second.decimals) >= 3;
    if (!precise && !(first.marked && second.marked)) return null;
    return place(first.degrees, second.degrees);
  }
  if (first.signed || second.signed) return null;
  if (!first.marked && !second.marked && Math.max(first.decimals, second.decimals) < 2) return null;
  letters = letters.toUpperCase();
  const a = /[SW]/.test(letters[0]) ? -first.degrees : first.degrees;
  const b = /[SW]/.test(letters[1]) ? -second.degrees : second.degrees;
  if (/^[NS][EW]$/.test(letters)) return place(a, b);
  if (/^[EW][NS]$/.test(letters)) return place(b, a);
  return null;
}

// ---------------------------------------------------------------------------------------------
// Map links

const PAIR = String.raw`([+-]?\d{1,3}(?:\.\d{1,20})?)\s*,\s*([+-]?\d{1,3}(?:\.\d{1,20})?)`;
/** "loc:37.7952,-122.3937 (Ferry Building)", the forms a q= takes. */
const PAIR_VALUE = new RegExp(String.raw`^(?:loc:)?\s*${PAIR}\s*(?:\(([^()]*)\))?$`, 'i');

/** Coordinates in a link's parameter, with a label in brackets when it has one. */
function pair(value: string | undefined): Place | null {
  const v = (value ?? '').trim();
  if (v === '' || v.length > 300) return null;
  const m = PAIR_VALUE.exec(v);
  return m ? place(Number(m[1]), Number(m[2]), m[3]) : parseCoordinates(v);
}

type Params = Partial<Record<string, string>>;

function queryParams(query: string): Params {
  const out: Params = {};
  for (const { key, value } of queryPairs(query, 0)) out[key.toLowerCase()] ??= value;
  return out;
}

const withName = (p: Place | null, name: string | undefined): Place | null =>
  p && place(p.latitude, p.longitude, p.query ?? name);

function fromApple(url: UrlData): Place | null {
  const q = queryParams(url.query);
  // Directions are more than one place.
  if (q.daddr !== undefined || q.destination !== undefined || /^\/directions/i.test(url.path)) {
    return null;
  }
  const text = q.name ?? q.q ?? q.query ?? q.address;
  const pinned = pair(q.coordinate) ?? pair(q.ll) ?? pair(q.q) ?? pair(q.address);
  if (pinned) return withName(pinned, text);
  // The map's centre is only the place when nothing was being looked for.
  return text === undefined && q['place-id'] === undefined && q.auid === undefined
    ? pair(q.center)
    : null;
}

function fromGoogle(url: UrlData): Place | null {
  const q = queryParams(url.query);
  const path = url.path;
  if (/\/maps\/dir(\/|$)/i.test(path) || q.daddr !== undefined || q.destination !== undefined) {
    return null;
  }
  const segment = /\/maps\/(place|search)\/([^/]*)/i.exec(path);
  const searching = segment?.[1].toLowerCase() === 'search';
  const text = segment ? percentDecode(segment[2], true) : undefined;
  // The pin itself: "…!8m2!3d37.7955!4d-122.3937". The last one is the place that is open.
  const pins = [
    ...`${path}?${url.query}`.matchAll(
      /!3d(-?\d{1,3}(?:\.\d{1,20})?)!4d(-?\d{1,3}(?:\.\d{1,20})?)/g
    ),
  ];
  const pin = pins.at(-1);
  if (pin) return place(Number(pin[1]), Number(pin[2]), searching ? '' : text);
  const asked = q.query ?? q.q;
  // "Ferry Building@37.7955,-122.3937"
  const [, name, atPin] = /^([^@]*)@([^@]*)$/.exec(asked ?? '') ?? [];
  const named =
    pair(text) ?? pair(asked) ?? withName(pair(atPin), name) ?? withName(pair(q.ll), asked);
  if (named) return named;
  // "@37.7955,-122.3937,17z" is the middle of the map: the place, unless it was a search.
  if (searching || asked !== undefined) return null;
  const at = /\/@(-?\d{1,3}(?:\.\d{1,20})?),(-?\d{1,3}(?:\.\d{1,20})?)(?:,|\/|$)/.exec(path);
  return at ? place(Number(at[1]), Number(at[2]), text) : pair(q.center);
}

function fromOpenStreetMap(url: UrlData): Place | null {
  const q = queryParams(url.query);
  const marker = pair(`${q.mlat ?? ''},${q.mlon ?? ''}`);
  if (marker) return marker;
  if (/^\/(search|directions)/i.test(url.path)) return null;
  const m = /(?:^|&)map=\d{1,2}(?:\.\d+)?\/(-?[\d.]{1,24})\/(-?[\d.]{1,24})(?:&|$)/.exec(
    url.fragment
  );
  return m ? pair(`${m[1]},${m[2]}`) : null;
}

type MapSite = 'apple' | 'google' | 'osm' | 'short';

function mapSite(url: UrlData): MapSite | null {
  const { host, path } = url;
  if (host === 'maps.apple.com') return 'apple';
  if (host === 'maps.apple' || host === 'maps.app.goo.gl') return 'short';
  if ((host === 'goo.gl' || host === 'g.co') && /^\/maps\//i.test(path)) return 'short';
  if (/^(www\.)?(openstreetmap\.org|osm\.org)$/.test(host)) return 'osm';
  const google = /^(maps\.|www\.)?google\.(?:com|[a-z]{2}|com?\.[a-z]{2})$/.exec(host);
  if (google && (google[1] === 'maps.' || /^\/maps(\/|$)/i.test(path))) return 'google';
  return null;
}

/** Whether a link opens a map, coordinates or not. */
export function isMapLink(link: string): boolean {
  const url = parseUrl(link)?.data;
  return !!url && mapSite(url) !== null;
}

/**
 * The place an Apple Maps, Google Maps or OpenStreetMap link points at, or a `geo:` URI. Null
 * when the link has no coordinates of its own (short links, place IDs, searches, directions).
 */
export function coordinatesFromMapLink(text: string): Place | null {
  const link = text.trim();
  const geo = parseGeo(link)?.data;
  if (geo) {
    // Android's "geo:0,0?q=37.7955,-122.3937(Ferry Building)": the pin is in q.
    return pair(geo.query) ?? place(geo.latitude, geo.longitude, geo.query);
  }
  const url = parseUrl(link)?.data;
  if (!url) return null;
  switch (mapSite(url)) {
    case 'apple':
      return fromApple(url);
    case 'google':
      return fromGoogle(url);
    case 'osm':
      return fromOpenStreetMap(url);
    default:
      return null;
  }
}
