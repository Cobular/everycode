// Maps a parsed VEVENT to the native event editor's fields (expo-calendar), and to an .ics
// file for the web. Pure.
import type { Event, Frequency, RecurrenceRule } from 'expo-calendar/legacy';

import { type EventData, eventInstant, parseVEvent, shownEventEnd } from '@/core/parsers/event';
import { knownZone, standardZone } from '@/core/time-zones';

import { fileName } from './contactRecord';

export type CalendarEventInput = Omit<Partial<Event>, 'id'>;

const HOUR = 60 * 60 * 1000;

const FREQUENCIES = new Set(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']);

/**
 * FREQ, INTERVAL, COUNT and UNTIL. Rules with other parts (BYDAY…) are left out rather than
 * prefilled wrong; the editor lets the user set them.
 */
export function recurrenceRule(rrule: string): RecurrenceRule | null {
  if (!rrule) return null;
  const parts = new Map<string, string>();
  for (const part of rrule.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0) parts.set(part.slice(0, eq).toUpperCase(), part.slice(eq + 1));
  }
  const freq = parts.get('FREQ')?.toUpperCase();
  if (!freq || !FREQUENCIES.has(freq)) return null;
  if ([...parts.keys()].some((k) => !['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'WKST'].includes(k))) {
    return null;
  }
  const rule: RecurrenceRule = { frequency: freq.toLowerCase() as Frequency };
  const interval = Number(parts.get('INTERVAL'));
  if (Number.isInteger(interval) && interval > 1) rule.interval = interval;
  const count = Number(parts.get('COUNT'));
  if (Number.isInteger(count) && count > 0) rule.occurrence = count;
  const until = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(
    parts.get('UNTIL') ?? ''
  );
  if (until) {
    const [, y, mo, d, h = '0', mi = '0', s = '0', z] = until;
    rule.endDate = z
      ? new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s))
      : new Date(+y, +mo - 1, +d, +h, +mi, +s);
  }
  return rule;
}

/**
 * The fields to prefill in the native event editor. Android's editor has no URL field, so
 * there the link goes at the end of the notes.
 */
export function calendarEventInput(
  data: EventData,
  platform: 'ios' | 'android' | 'web'
): CalendarEventInput {
  const input: CalendarEventInput = {};
  if (data.summary) input.title = data.summary;
  if (data.location) input.location = data.location;
  const urlInNotes = platform === 'android' && data.url !== '';
  const notes = [data.description.trim(), urlInNotes ? data.url : '']
    .filter((s) => s !== '')
    .join('\n\n');
  if (notes) input.notes = notes;
  if (data.url && !urlInNotes) input.url = data.url;
  if (data.start) {
    const start = eventInstant(data.start);
    input.startDate = start;
    if (data.start.allDay) {
      input.allDay = true;
      const last = shownEventEnd(data);
      input.endDate = last ? eventInstant(last) : start;
    } else {
      input.allDay = false;
      input.endDate = data.end ? eventInstant(data.end) : new Date(start.getTime() + HOUR);
      const zone = data.start.zone && standardZone(data.start.zone);
      if (zone && zone !== 'UTC' && knownZone(zone)) input.timeZone = zone;
    }
  }
  const rule = recurrenceRule(data.recurrence);
  if (rule) input.recurrenceRule = rule;
  return input;
}

/** The parsed event in a VEVENT or VCALENDAR payload, or null. */
export function eventFromText(text: string): EventData | null {
  return parseVEvent(text)?.data ?? null;
}

/** An .ics for the payload: a VCALENDAR as scanned, or a bare VEVENT wrapped in one. */
export function icsFile(text: string): { name: string; contents: string } | null {
  const parsed = parseVEvent(text);
  if (!parsed) return null;
  const name = fileName(parsed.data.summary, 'Event', 'ics');
  if (/^\s*BEGIN:VCALENDAR/i.test(text)) return { name, contents: text };
  const body = text.trim().split(/\r?\n/).join('\r\n');
  const contents = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Everycode//Everycode//EN',
    body,
    'END:VCALENDAR',
    '',
  ].join('\r\n');
  return { name, contents };
}
