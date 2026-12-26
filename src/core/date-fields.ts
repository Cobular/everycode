/**
 * Editor date fields as dates, so the platform's date picker can edit them: an event's
 * "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm" (local time), and a GS1 date as YYMMDD. Pure.
 */
import { gs1Year } from './parsers/gs1';

export type DateFieldKind = 'datetime' | 'yymmdd';

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** The field's text as a local date; null when it is empty or not a date. */
export function fieldToDate(kind: DateFieldKind, text: string, now = new Date()): Date | null {
  const value = text.trim();
  if (kind === 'yymmdd') {
    const m = /^(\d\d)(\d\d)(\d\d)$/.exec(value);
    if (!m) return null;
    const year = gs1Year(Number(m[1]), now);
    const month = Number(m[2]);
    // GS1 allows day 00 for "some day this month": the month's last day.
    const day = Number(m[3]) === 0 ? new Date(year, month, 0).getDate() : Number(m[3]);
    return validDate(year, month, day, 0, 0);
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/.exec(value);
  if (!m) return null;
  return validDate(
    Number(m[1]),
    Number(m[2]),
    Number(m[3]),
    m[4] === undefined ? 9 : Number(m[4]),
    m[5] === undefined ? 0 : Number(m[5])
  );
}

function validDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number
): Date | null {
  const date = new Date(year, month - 1, day, hour, minute);
  const same =
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day &&
    date.getHours() === hour &&
    date.getMinutes() === minute;
  return same ? date : null;
}

/** A local date as the field's text. `withTime` only matters for an event's date. */
export function dateToField(kind: DateFieldKind, date: Date, withTime = true): string {
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  if (kind === 'yymmdd') return `${pad(date.getFullYear() % 100)}${month}${day}`;
  const d = `${pad(date.getFullYear(), 4)}-${month}-${day}`;
  return withTime ? `${d}T${pad(date.getHours())}:${pad(date.getMinutes())}` : d;
}

/** Material's date picker works in days at midnight UTC: a local date's day as it takes one. */
export function toPickerDay(date: Date): Date {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

/** The day Material's date picker gave, as a local date at `time`'s time of day. */
export function fromPickerDay(day: Date, time: Date): Date {
  return new Date(
    day.getUTCFullYear(),
    day.getUTCMonth(),
    day.getUTCDate(),
    time.getHours(),
    time.getMinutes()
  );
}
