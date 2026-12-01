/**
 * Calendar events: a VEVENT, bare or inside a VCALENDAR (RFC 5545). Dates may be UTC
 * ("20261201T090000Z"), local with a TZID, floating, or all-day ("VALUE=DATE:20261201").
 */
import type { ParsedContent } from './types';
import { Fields, formatDate, formatDateTime, linesWithOffsets, Spans } from './util';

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

/** "1 Dec 2026, 09:00 UTC", "1 Dec 2026, 09:00 (Europe/London)", or "1 Dec 2026" all-day. */
export function formatEventTime(t: EventTime): string {
  if (t.allDay) return formatDate(t.year, t.month, t.day);
  const base = formatDateTime(t.year, t.month, t.day, t.hour ?? 0, t.minute ?? 0);
  if (t.zone === 'UTC') return `${base} UTC`;
  if (t.zone) return `${base} (${t.zone})`;
  return base;
}

/** ISO 8601 for the time ("2026-12-01T09:00:00Z"; no offset for TZID or floating times). */
export function eventTimeIso(t: EventTime): string {
  const d = `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
  if (t.allDay) return d;
  const time = [t.hour, t.minute, t.second].map((n) => String(n ?? 0).padStart(2, '0')).join(':');
  return `${d}T${time}${t.zone === 'UTC' ? 'Z' : ''}`;
}

function unescapeText(s: string): string {
  return s.replace(/\\([nN,;\\])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
}

export function parseVEvent(text: string): { data: EventData; spans: Spans } | null {
  if (!/^\s*BEGIN:(VEVENT|VCALENDAR)/i.test(text) || !/BEGIN:VEVENT/i.test(text)) return null;
  const spans = new Spans();
  const logical: { text: string }[] = [];
  for (const { line, start } of linesWithOffsets(text)) {
    if (/^[ \t]/.test(line) && logical.length) {
      logical[logical.length - 1].text += line.slice(1);
      spans.value(start, start + line.length);
      continue;
    }
    if (line.trim() === '') continue;
    logical.push({ text: line });
    const colon = line.indexOf(':');
    if (colon > 0) {
      spans.key(start, start + colon).punct(start + colon, start + colon + 1);
      spans.value(start + colon + 1, start + line.length);
    }
  }
  const data: EventData = {
    summary: '',
    location: '',
    description: '',
    url: '',
    organizer: '',
    recurrence: '',
  };
  let inEvent = false;
  for (const { text: l } of logical) {
    const colon = l.indexOf(':');
    if (colon <= 0) continue;
    const [rawName, ...rawParams] = l.slice(0, colon).split(';');
    const name = rawName.toUpperCase();
    const value = l.slice(colon + 1);
    if (name === 'BEGIN' && value.toUpperCase() === 'VEVENT') inEvent = true;
    else if (name === 'END' && value.toUpperCase() === 'VEVENT') break;
    if (!inEvent) continue;
    const params: Record<string, string> = {};
    for (const p of rawParams) {
      const eq = p.indexOf('=');
      if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
    }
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
      default:
        break;
    }
  }
  if (!inEvent) return null;
  return { data, spans };
}

export function veventContent(text: string): ParsedContent | null {
  const parsed = parseVEvent(text);
  if (!parsed) return null;
  const { data } = parsed;
  const fields = new Fields()
    .add('summary', 'Title', data.summary, { copyable: true })
    .add('start', 'Starts', data.start ? formatEventTime(data.start) : undefined)
    .add('end', 'Ends', data.end ? formatEventTime(data.end) : undefined)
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
  const d = `${t.year}${String(t.month).padStart(2, '0')}${String(t.day).padStart(2, '0')}`;
  if (t.allDay) return `${name};VALUE=DATE:${d}`;
  const time = [t.hour, t.minute, t.second].map((n) => String(n ?? 0).padStart(2, '0')).join('');
  if (t.zone === 'UTC') return `${name}:${d}T${time}Z`;
  if (t.zone) return `${name};TZID=${t.zone}:${d}T${time}`;
  return `${name}:${d}T${time}`;
}

/** Builds a bare VEVENT (what QR generators emit and calendar apps import). */
export function encodeVEvent(data: Partial<EventData>): string {
  const lines = ['BEGIN:VEVENT'];
  if (data.summary) lines.push(`SUMMARY:${escapeText(data.summary)}`);
  if (data.start) lines.push(encodeTime('DTSTART', data.start));
  if (data.end) lines.push(encodeTime('DTEND', data.end));
  if (data.location) lines.push(`LOCATION:${escapeText(data.location)}`);
  if (data.description) lines.push(`DESCRIPTION:${escapeText(data.description)}`);
  if (data.url) lines.push(`URL:${data.url}`);
  lines.push('END:VEVENT');
  return lines.join('\r\n');
}
