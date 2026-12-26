// A date in the Editor on Android (DESIGN.md, "Native first"): the row shows the date on a
// Material button, which opens Material 3's dialogs (DateDialog.android.tsx).
import { useState } from 'react';

import { dateToField, fieldToDate } from '@/core/date-fields';
import { Button } from '@/ui/Button';

import { DateDialog } from './DateDialog';
import { type DateFieldProps, startingDate } from './DateField.types';
import { DateRow } from './DateRow';

export const HAS_DATE_PICKER = true;

const DAY: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' };
const DAY_AND_TIME: Intl.DateTimeFormatOptions = { ...DAY, hour: 'numeric', minute: '2-digit' };

export function DateField({ label, kind, value, withTime, onChange }: DateFieldProps) {
  const date = fieldToDate(kind, value);
  const [picking, setPicking] = useState<Date | null>(null);
  const open = () => setPicking(date ?? startingDate());

  return (
    <>
      <DateRow label={label} onAdd={open} onClear={() => onChange('')}>
        {date ? (
          <Button
            label={date.toLocaleString(undefined, withTime ? DAY_AND_TIME : DAY)}
            onPress={open}
          />
        ) : null}
      </DateRow>
      {picking ? (
        <DateDialog
          date={picking}
          withTime={withTime}
          onPick={(next) => {
            setPicking(null);
            onChange(dateToField(kind, next, withTime));
          }}
          onDismiss={() => setPicking(null)}
        />
      ) : null}
    </>
  );
}
