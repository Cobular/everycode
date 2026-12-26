/**
 * "Choose an event" (DESIGN.md, "Editor" › "Picker row"): events from the device's calendars or
 * an .ics file, as the list shows them and as the text that fills the Editor. Pure: the app reads
 * the calendars (src/create/deviceCalendar) and the file (src/create/eventFile).
 */
import { formatClock, formatDayHeading, formatWallTime, type WallTime } from './local-dates';
import {
  addDays,
  encodeVEvent,
  eventInstant,
  parseVEvent,
  type EventData,
  type EventTime,
} from './parsers/event';
import { knownZone, standardZone, zoneOffset } from './time-zones';

/** One row of the list. Times are instants; an all-day event runs from midnight to midnight. */
export interface EventChoice {
  key: string;
  title: string;
  location: string;
  allDay: boolean;
  start: number;
  /** When it is over: for an all-day event, the midnight after its last day. */
  end: number;
  /** The calendar's colour and name. A file has neither. */
  color?: string;
  calendar?: string;
  /** The VEVENT to give `importPayload`. */
  text(): string;
}

// The device's calendars ----------------------------------------------------------------------

/** What expo-calendar says about one occurrence of an event. */
export interface DeviceEvent {
  title?: string | null;
  startDate: string | Date;
  endDate: string | Date;
  allDay: boolean;
  /** Android: an IANA zone. iOS: only a localised short name ("PST", "GMT+1"). */
  timeZone?: string | null;
  /** Android. */
  endTimeZone?: string | null;
  location?: string | null;
  notes?: string | null;
  /** iOS. */
  url?: string | null;
}

export type DevicePlatform = 'ios' | 'android';

const localDay = (d: Date): EventTime => ({
  year: d.getFullYear(),
  month: d.getMonth() + 1,
  day: d.getDate(),
  allDay: true,
});

/**
 * An all-day event's first day and the day after its last, as a VEVENT has them. Android gives
 * UTC midnights, the end being the day after. iOS gives the device's midnight and the last second
 * of the last day.
 */
function allDaySpan(
  e: DeviceEvent,
  platform: DevicePlatform
): { start: EventTime; end: EventTime } {
  const [from, to] = [new Date(e.startDate), new Date(e.endDate)];
  // Just before the end is always on the last day.
  const last = new Date(Math.max(from.getTime(), to.getTime() - 1));
  if (platform === 'ios') return { start: localDay(from), end: addDays(localDay(last), 1) };
  const utcDay = (d: Date): EventTime => ({
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    allDay: true,
  });
  return { start: utcDay(from), end: addDays(utcDay(last), 1) };
}

/**
 * An instant in the event's own zone, or in UTC when the zone has no IANA name: the moment is
 * still exact, and the Editor shows UTC in the device's time.
 */
function timeIn(at: Date, name: string | null | undefined): EventTime {
  const zone = standardZone(name ?? '');
  // "EST" is a zone to Intl, but not the one with daylight saving that the event is in.
  const offset = zone.includes('/') && knownZone(zone) ? zoneOffset(zone, at.getTime()) : null;
  const wall = new Date(at.getTime() + (offset ?? 0));
  return {
    year: wall.getUTCFullYear(),
    month: wall.getUTCMonth() + 1,
    day: wall.getUTCDate(),
    hour: wall.getUTCHours(),
    minute: wall.getUTCMinutes(),
    second: wall.getUTCSeconds(),
    zone: offset === null ? 'UTC' : zone,
    allDay: false,
  };
}

/** A tag from the few Google Calendar writes; "<https://…>" and "<jo@example.com>" are not. */
const TAG = /<\/?(?:br|p|a|b|i|u|ul|ol|li|div|span|strong|em|html-blob)(?:\s[^>]*)?\/?>/gi;

/** Google Calendar keeps notes as HTML. A code should hold what people read. */
function plainNotes(notes: string): string {
  if (notes.search(TAG) < 0) return notes;
  const entities: Record<string, string> = { lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
  return notes
    .replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, '\n')
    .replace(TAG, '')
    .replace(/&(lt|gt|quot|#39|nbsp);/g, (_, name: string) => entities[name])
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** iOS hands a link over with its percent escapes undone. */
function escapedUrl(url: string): string {
  try {
    return encodeURI(url.trim());
  } catch {
    return '';
  }
}

/**
 * The event as a VEVENT says it. It is the one occurrence that was chosen, so it does not repeat.
 * The people invited stay out: they are other people's details.
 */
export function deviceEventData(e: DeviceEvent, platform: DevicePlatform): EventData {
  const times = e.allDay
    ? allDaySpan(e, platform)
    : {
        start: timeIn(new Date(e.startDate), e.timeZone),
        end: timeIn(new Date(e.endDate), e.endTimeZone || e.timeZone),
      };
  return {
    summary: e.title?.trim() ?? '',
    ...times,
    location: e.location?.trim() ?? '',
    description: plainNotes(e.notes ?? ''),
    url: e.url ? escapedUrl(e.url) : '',
    organizer: '',
    recurrence: '',
  };
}

/** A calendar's event as a row. Its notes are only read once it is chosen. */
export function deviceEventChoice(
  e: DeviceEvent,
  platform: DevicePlatform,
  row: Pick<EventChoice, 'key' | 'color' | 'calendar'>
): EventChoice {
  const span = e.allDay ? allDaySpan(e, platform) : null;
  return {
    ...row,
    title: e.title?.trim() ?? '',
    location: oneLine(e.location ?? ''),
    allDay: e.allDay,
    start: (span ? eventInstant(span.start) : new Date(e.startDate)).getTime(),
    end: (span ? eventInstant(span.end) : new Date(e.endDate)).getTime(),
    text: () => encodeVEvent(deviceEventData(e, platform)),
  };
}

const oneLine = (s: string) =>
  s
    .split(/\s*\n\s*/)
    .filter((l) => l.trim() !== '')
    .join(', ')
    .trim();

// An .ics file --------------------------------------------------------------------------------

/** The events in an .ics file, first to last. Empty when it has none. */
export function fileEventChoices(text: string): EventChoice[] {
  const blocks = text.match(/^BEGIN:VEVENT[ \t]*$[\s\S]*?^END:VEVENT[ \t]*$/gim) ?? [];
  // A file cut short still has what it has.
  const events = blocks.length > 0 ? blocks : [text.trim()];
  return events
    .flatMap((block, i): EventChoice[] => {
      const data = parseVEvent(block)?.data;
      if (!data || (!data.start && !data.summary)) return [];
      const start = data.start ? eventInstant(data.start).getTime() : NaN;
      const end = data.end
        ? eventInstant(data.end)
        : data.start?.allDay
          ? eventInstant(addDays(data.start, 1))
          : null;
      return [
        {
          key: String(i),
          title: data.summary,
          location: oneLine(data.location),
          allDay: data.start?.allDay ?? false,
          start,
          end: Math.max(end?.getTime() ?? start, start),
          text: () => block,
        },
      ];
    })
    .sort((a, b) => (a.start || 0) - (b.start || 0));
}

// The list ------------------------------------------------------------------------------------

/**
 * How far the list reaches, 30 days back and a year ahead, in the order to read it: what people
 * are most likely to want first.
 */
export function eventRanges(now: Date): { from: Date; to: Date }[] {
  const day = (offset: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  return [
    { from: day(0), to: day(31) },
    { from: day(-30), to: day(0) },
    { from: day(31), to: day(366) },
  ];
}

export interface EventSection {
  title: string;
  data: EventChoice[];
}

const wall = (at: number): WallTime => {
  const d = new Date(at);
  return {
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    day: d.getDate(),
    hour: d.getHours(),
    minute: d.getMinutes(),
  };
};

function dayTitle(day: number, now: Date): string {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  // Rounded: a day with a clock change is 23 or 25 hours long.
  const days = Math.round((day - today) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return formatDayHeading(wall(day), now.getFullYear());
}

/**
 * The rows by day. `upcoming` starts with today, where an event that began earlier and is still
 * on is listed; `past` is what was over before today, the latest day first; `all` is every event
 * on the day it starts. Within a day, all-day events come first.
 */
export function eventSections(
  choices: readonly EventChoice[],
  show: 'upcoming' | 'past' | 'all',
  now: Date
): EventSection[] {
  const midnight = (at: number) => {
    const d = new Date(at);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  const today = midnight(now.getTime());
  const days = new Map<number, EventChoice[]>();
  for (const c of choices) {
    const over = c.start < today && c.end <= today;
    if (show !== 'all' && over !== (show === 'past')) continue;
    const start = Number.isNaN(c.start) ? today : midnight(c.start);
    const day = show === 'upcoming' ? Math.max(start, today) : start;
    const list = days.get(day);
    if (list) list.push(c);
    else days.set(day, [c]);
  }
  return [...days]
    .sort(([a], [b]) => (show === 'past' ? b - a : a - b))
    .map(([day, data]) => ({
      title: dayTitle(day, now),
      data: data.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start),
    }));
}

/** Search covers the title, the place and the calendar's name. */
export function matchesEvent(choice: EventChoice, query: string): boolean {
  const q = query.trim().toLowerCase();
  return [choice.title, choice.location, choice.calendar ?? ''].some((s) =>
    s.toLowerCase().includes(q)
  );
}

/** "6:00 PM – 9:30 PM", "All day", or both dates when it runs over several days. */
export function eventChoiceTime({ allDay, start, end }: EventChoice): string {
  if (Number.isNaN(start)) return '';
  if (allDay) {
    const { hour: _h, minute: _m, ...first } = wall(start);
    const { hour: _h2, minute: _m2, ...last } = wall(end - 1);
    const [a, b] = [formatWallTime(first), formatWallTime(last)];
    return end <= start || a === b ? 'All day' : `${a} – ${b}`;
  }
  const format = end - start < 86_400_000 ? formatClock : formatWallTime;
  const from = format(wall(start));
  return end > start ? `${from} – ${format(wall(end))}` : from;
}
