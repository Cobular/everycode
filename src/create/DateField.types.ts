import type { DateFieldKind } from '@/core/date-fields';

export interface DateFieldProps {
  label: string;
  kind: DateFieldKind;
  /** The field's text: empty, or a date `fieldToDate` can read. */
  value: string;
  /** An event's date carries a time of day unless the event is all-day. */
  withTime: boolean;
  onChange(value: string): void;
}

/** The date a field starts from when it is first set: the next full hour. */
export function startingDate(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1, 0);
}
