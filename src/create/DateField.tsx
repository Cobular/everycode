// A date in the Editor (DESIGN.md, "Native first"): the system's compact date picker on iOS, in
// the row. Android opens Material's date and time dialogs (DateField.android.tsx); web keeps a
// text field.
import { DateTimePicker } from '@expo/ui/community/datetime-picker';

import { dateToField, fieldToDate } from '@/core/date-fields';
import { useTheme } from '@/ui/theme';

import { type DateFieldProps, startingDate } from './DateField.types';
import { DateRow } from './DateRow';

export const HAS_DATE_PICKER = true;

export function DateField({ label, kind, value, withTime, onChange }: DateFieldProps) {
  const { colors, scheme } = useTheme();
  const date = fieldToDate(kind, value);
  return (
    <DateRow
      label={label}
      onAdd={() => onChange(dateToField(kind, startingDate(), withTime))}
      onClear={() => onChange('')}
    >
      {date ? (
        <DateTimePicker
          value={date}
          mode={withTime ? 'datetime' : 'date'}
          display="compact"
          accentColor={colors.accent}
          themeVariant={scheme}
          onValueChange={(_, picked) => onChange(dateToField(kind, picked, withTime))}
        />
      ) : null}
    </DateRow>
  );
}
