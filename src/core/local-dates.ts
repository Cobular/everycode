/**
 * Dates as the device writes them: its language and region, and its 12 or 24-hour clock. That
 * clock is a setting of its own ("Use 24-hour format") that Intl does not know, so the app says
 * how to read it (src/ui/deviceClock).
 */
let uses24HourClock: () => boolean | null = () => null;

/** `read` gives the device's setting, or null for its region's usual clock. */
export function setDeviceClock(read: () => boolean | null): void {
  uses24HourClock = read;
}

export interface WallTime {
  year: number;
  month: number;
  day: number;
  hour?: number;
  minute?: number;
}

type Clock = boolean | null;
/** `heading` and `heading-year` name a day in a list of them, by its weekday. */
type Shape = 'date-time' | 'day' | 'short-day' | 'time' | 'heading' | 'heading-year';

const DAY = { year: 'numeric', month: 'short', day: 'numeric' } as const;
const HEADING = { weekday: 'long', month: 'long', day: 'numeric' } as const;
const PARTS: Record<Shape, Intl.DateTimeFormatOptions> = {
  'date-time': { ...DAY, hour: 'numeric', minute: '2-digit' },
  day: DAY,
  'short-day': { month: 'short', day: 'numeric' },
  time: { hour: 'numeric', minute: '2-digit' },
  heading: HEADING,
  'heading-year': { ...HEADING, year: 'numeric' },
};

const formats = new Map<string, Intl.DateTimeFormat>();

function formatAs(shape: Shape, { year, month, day, hour = 0, minute = 0 }: WallTime): string {
  const clock: Clock = PARTS[shape].hour ? uses24HourClock() : null;
  const key = `${shape} ${clock}`;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(undefined, {
      // The time is written as given: read and shown in UTC, no zone's clock change can move it.
      timeZone: 'UTC',
      ...PARTS[shape],
      ...(clock !== null && { hourCycle: clock ? 'h23' : 'h12' }),
    });
    formats.set(key, format);
  }
  return format.format(Date.UTC(year, month - 1, day, hour, minute));
}

/** "Dec 25, 2026, 6:00 PM", or "25 Dec 2026, 18:00"; without an hour, only the day. */
export function formatWallTime(t: WallTime): string {
  return formatAs(t.hour === undefined ? 'day' : 'date-time', t);
}

/** "Nov 27", or "27 Nov", with the year when it is not this one. */
export function formatShortDay(t: WallTime, thisYear: number): string {
  return formatAs(t.year === thisYear ? 'short-day' : 'day', t);
}

/** "6:00 PM", or "18:00". */
export function formatClock(t: WallTime): string {
  return formatAs('time', t);
}

/** "Sunday, December 27", with the year when it is not this one. */
export function formatDayHeading(t: WallTime, thisYear: number): string {
  return formatAs(t.year === thisYear ? 'heading' : 'heading-year', t);
}
