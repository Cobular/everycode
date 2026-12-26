/**
 * Calendar events: a VEVENT, bare or inside a VCALENDAR (RFC 5545). Dates may be UTC
 * ("20261201T090000Z"), local with a TZID, floating, or all-day ("VALUE=DATE:20261201").
 */
import { formatWallTime } from '../local-dates';
import { deviceZone, standardZone, zoneLabel, zoneOffset } from '../time-zones';
import { contentLines } from './content-lines';
import type { ParsedContent } from './types';
import { Fields, isValidDate, Spans } from './util';

export interface EventTime {
  year: number;
  month: number;
  day: number;
  hour?: number;
  minute?: number;
  second?: number;
  /** 'UTC', an IANA zone from TZID, or undefined for floating (device-local) times. */
  zone?: string;
  allDay: boolean;
}

export interface EventData {
  summary: string;
  start?: EventTime;
  end?: EventTime;
  location: string;
  description: string;
  url: string;
  organizer: string;
  /** RRULE as written, e.g. "FREQ=WEEKLY;BYDAY=MO". */
  recurrence: string;
}

export function parseEventTime(value: string, params: Record<string, string>): EventTime | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  if (Number(m[3]) === 0 || !isValidDate(Number(m[1]), Number(m[2]), Number(m[3]))) return null;
  if (Number(m[4] ?? 0) > 23 || Number(m[5] ?? 0) > 59) return null;
  const allDay = m[4] === undefined || params.VALUE === 'DATE';
  const t: EventTime = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]), allDay };
  if (!allDay) {
    t.hour = Number(m[4]);
    t.minute = Number(m[5]);
    t.second = Number(m[6] ?? 0);
    if (m[7]) t.zone = 'UTC';
    else if (params.TZID) t.zone = params.TZID;
  }
  return t;
}

const isUtc = (t: EventTime) => !t.allDay && !!t.zone && standardZone(t.zone) === 'UTC';

/**
 * The instant an event time names. UTC times are exact; TZID times use that zone's rules;
 * floating times and unknown zones are device-local. All-day dates are local midnight.
 */
export function eventInstant(t: EventTime): Date {
  if (t.allDay) return new Date(t.year, t.month - 1, t.day);
  const [hour, minute, second] = [t.hour ?? 0, t.minute ?? 0, t.second ?? 0];
  const wall = Date.UTC(t.year, t.month - 1, t.day, hour, minute, second);
  const zone = t.zone && standardZone(t.zone);
  if (zone === 'UTC') return new Date(wall);
  if (zone) {
    const first = zoneOffset(zone, wall);
    if (first !== null) {
      // Twice, so a wall time next to a DST change lands on the right side of it.
      const settled = zoneOffset(zone, wall - first) ?? first;
      return new Date(wall - settled);
    }
  }
  return new Date(t.year, t.month - 1, t.day, hour, minute, second);
}

/**
 * An event time as people read it. UTC is how a file writes an instant, not where the event is,
 * so it becomes the device's time, as in a calendar. Other times stay in the event's own zone.
 */
export function shownEventTime(t: EventTime): EventTime {
  if (!isUtc(t)) return t;
  const d = eventInstant(t);
  return {
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    day: d.getDate(),
    hour: d.getHours(),
    minute: d.getMinutes(),
    second: d.getSeconds(),
    allDay: false,
  };
}

/** The last day of an all-day event, which people name; DTEND is the day after it. */
export function shownEventEnd({
  start,
  end,
}: Pick<EventData, 'start' | 'end'>): EventTime | undefined {
  if (!start?.allDay || !end) return end;
  const last = addDays(end, -1);
  const day = (t: EventTime) => Date.UTC(t.year, t.month - 1, t.day);
  return day(last) < day(start) ? start : last;
}

/** "Dec 25, 2026, 6:00 PM" as the device writes it, or only the day of an all-day event. */
export function formatEventTime(t: EventTime): string {
  const { year, month, day, hour = 0, minute = 0 } = shownEventTime(t);
  return formatWallTime(t.allDay ? { year, month, day } : { year, month, day, hour, minute });
}

/**
 * The zone to name beside an event's start and end, when they are not in the device's time.
 * What counts is the clock on that day, not the zone's name: Tijuana's needs no label in Los
 * Angeles, and Phoenix's needs one in Denver only in summer. When one of the two needs a label
 * both get one, so a flight never shows a named time beside an unnamed one. All-day and floating
 * times have no zone.
 */
export function eventZoneLabels(
  { start, end }: Pick<EventData, 'start' | 'end'>,
  device?: string
): { start?: string; end?: string } {
  const zoned = (t?: EventTime) => (t && !t.allDay && t.zone ? t : undefined);
  const elsewhere = (t?: EventTime) => {
    if (!t?.zone || isUtc(t)) return false;
    const zone = standardZone(t.zone);
    if (zone === device) return false;
    const at = eventInstant(t);
    const here = device ? zoneOffset(device, at.getTime()) : -at.getTimezoneOffset() * 60_000;
    return zoneOffset(zone, at.getTime()) !== here;
  };
  const [from, to] = [zoned(start), zoned(end)];
  if (!elsewhere(from) && !elsewhere(to)) return {};
  const label = (t?: EventTime) =>
    t?.zone && zoneLabel(isUtc(t) ? (device ?? deviceZone()) : standardZone(t.zone));
  return { start: label(from), end: label(to) };
}

/** ISO 8601 for the time ("2026-12-01T09:00:00Z"; no offset for TZID or floating times). */
export function eventTimeIso(t: EventTime): string {
  const d = `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
  if (t.allDay) return d;
  const time = [t.hour, t.minute, t.second].map((n) => String(n ?? 0).padStart(2, '0')).join(':');
  return `${d}T${time}${t.zone === 'UTC' ? 'Z' : ''}`;
}

function unescapeText(s: string): string {
  return s
    .replace(/\\([nN,;\\])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c))
    .replace(/\r\n?/g, '\n');
}

/** The date `days` after a date, as an all-day time. */
export function addDays(t: EventTime, days: number): EventTime {
  const d = new Date(Date.UTC(t.year, t.month - 1, t.day + days));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    allDay: true,
  };
}

/** The end DURATION gives an event that has no DTEND: "PT1H30M", "P1D", "P2W". */
function durationEnd(start: EventTime, duration: string): EventTime | undefined {
  const m =
    /^\+?P(?:(\d{1,5})W)?(?:(\d{1,5})D)?(?:T(?:(\d{1,6})H)?(?:(\d{1,6})M)?(?:(\d{1,7})S)?)?$/i.exec(
      duration.trim()
    );
  if (!m) return undefined;
  const [weeks, days, hours, minutes, seconds] = m.slice(1).map((n) => Number(n ?? 0));
  if (start.allDay) return addDays(start, Math.max(1, weeks * 7 + days));
  const d = new Date(
    Date.UTC(
      start.year,
      start.month - 1,
      start.day + weeks * 7 + days,
      (start.hour ?? 0) + hours,
      (start.minute ?? 0) + minutes,
      (start.second ?? 0) + seconds
    )
  );
  return {
    ...start,
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
  };
}

export function parseVEvent(text: string): { data: EventData; spans: Spans } | null {
  if (!/^\s*BEGIN:(VEVENT|VCALENDAR)/i.test(text) || !/BEGIN:VEVENT/i.test(text)) return null;
  const spans = new Spans();
  const data: EventData = {
    summary: '',
    location: '',
    description: '',
    url: '',
    organizer: '',
    recurrence: '',
  };
  // Components open inside the event: an alarm has its own DESCRIPTION and DURATION.
  let depth = 0;
  let duration = '';
  for (const { name, params: lists, value } of contentLines(text, spans, 'VEVENT')) {
    const component = value.trim().toUpperCase();
    if (name === 'BEGIN' && (depth > 0 || component === 'VEVENT')) depth++;
    else if (name === 'END' && depth > 0) depth--;
    if (depth !== 1) continue;
    const params = Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, v.join(',')]));
    switch (name) {
      case 'SUMMARY':
        data.summary = unescapeText(value).trim();
        break;
      case 'DTSTART':
        data.start = parseEventTime(value, params) ?? undefined;
        break;
      case 'DTEND':
        data.end = parseEventTime(value, params) ?? undefined;
        break;
      case 'LOCATION':
        data.location = unescapeText(value).trim();
        break;
      case 'DESCRIPTION':
        data.description = unescapeText(value);
        break;
      case 'URL':
        data.url = value.trim();
        break;
      case 'ORGANIZER':
        data.organizer = (params.CN ?? value.replace(/^mailto:/i, '')).trim();
        break;
      case 'RRULE':
        data.recurrence = value.trim();
        break;
      case 'DURATION':
        duration = value;
        break;
      default:
        break;
    }
  }
  if (!data.end && data.start && duration) data.end = durationEnd(data.start, duration);
  return { data, spans };
}

export function veventContent(text: string): ParsedContent | null {
  const parsed = parseVEvent(text);
  if (!parsed) return null;
  const { data } = parsed;
  const end = shownEventEnd(data);
  const zones = eventZoneLabels(data);
  const fields = new Fields()
    .add('summary', 'Title', data.summary, { copyable: true })
    .add('start', 'Starts', data.start && formatEventTime(data.start), { zone: zones.start })
    .add('end', 'Ends', end && formatEventTime(end), { zone: zones.end })
    .add('location', 'Location', data.location, { copyable: true })
    .add('organizer', 'Organizer', data.organizer)
    .add('recurrence', 'Repeats', data.recurrence)
    .add('url', 'Link', data.url, { copyable: true })
    .add('description', 'Description', data.description, { copyable: true });
  return {
    type: 'vevent',
    label: 'Event',
    fields: fields.list,
    spans: parsed.spans.list,
    primaryAction: { kind: 'add-event', label: 'Add to Calendar', short: 'Add' },
  };
}

function escapeText(s: string): string {
  return s.replace(/([\\,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
}

function encodeTime(name: string, t: EventTime): string {
  const d = `${String(t.year).padStart(4, '0')}${String(t.month).padStart(2, '0')}${String(t.day).padStart(2, '0')}`;
  if (t.allDay) return `${name};VALUE=DATE:${d}`;
  const time = [t.hour, t.minute, t.second].map((n) => String(n ?? 0).padStart(2, '0')).join('');
  if (t.zone === 'UTC') return `${name}:${d}T${time}Z`;
  if (t.zone) {
    const zone = /[:;,]/.test(t.zone) ? `"${t.zone.replace(/"/g, '')}"` : t.zone;
    return `${name};TZID=${zone}:${d}T${time}`;
  }
  return `${name}:${d}T${time}`;
}

/** Builds a bare VEVENT (what QR generators emit and calendar apps import). */
export function encodeVEvent(data: Partial<EventData>): string {
  const lines = ['BEGIN:VEVENT'];
  if (data.summary) lines.push(`SUMMARY:${escapeText(data.summary)}`);
  if (data.start) lines.push(encodeTime('DTSTART', data.start));
  if (data.end) lines.push(encodeTime('DTEND', data.end));
  // Only an RFC 5545 rule: vCalendar 1.0's ("W1 MO #0") means nothing to today's calendars.
  const rule = data.recurrence ?? '';
  if (data.start && /^[A-Z0-9=;,+:-]+$/i.test(rule) && /(^|;)FREQ=/i.test(rule)) {
    lines.push(`RRULE:${rule}`);
  }
  if (data.location) lines.push(`LOCATION:${escapeText(data.location)}`);
  if (data.description) lines.push(`DESCRIPTION:${escapeText(data.description)}`);
  if (data.url) lines.push(`URL:${data.url}`);
  lines.push('END:VEVENT');
  return lines.join('\r\n');
}
