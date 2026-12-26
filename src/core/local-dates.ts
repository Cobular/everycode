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

const formats = new Map<boolean | null | 'day', Intl.DateTimeFormat>();

function formatFor(clock: boolean | null | 'day'): Intl.DateTimeFormat {
  let format = formats.get(clock);
  if (!format) {
    format = new Intl.DateTimeFormat(undefined, {
      // The time is written as given: read and shown in UTC, no zone's clock change can move it.
      timeZone: 'UTC',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      ...(clock !== 'day' && { hour: 'numeric', minute: '2-digit' }),
      ...(typeof clock === 'boolean' && { hourCycle: clock ? 'h23' : 'h12' }),
    });
    formats.set(clock, format);
  }
  return format;
}

/** "Dec 25, 2026, 6:00 PM", or "25 Dec 2026, 18:00"; without an hour, only the day. */
export function formatWallTime(t: WallTime): string {
  const at = Date.UTC(t.year, t.month - 1, t.day, t.hour ?? 0, t.minute ?? 0);
  return formatFor(t.hour === undefined ? 'day' : uses24HourClock()).format(at);
}
