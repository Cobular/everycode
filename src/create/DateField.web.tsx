// Web has no system date picker to match the others: the Editor keeps its text field there.
import type { DateFieldProps } from './DateField.types';

export const HAS_DATE_PICKER = false;

export function DateField(_props: DateFieldProps) {
  return null;
}
