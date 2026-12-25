// A date in the Editor on Android (DESIGN.md, "Native first"): the row shows the date on a
// Material button, which opens Material 3's date dialog and then, for an event with a time of
// day, its time dialog.
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';

import { dateToField, fieldToDate } from '@/core/date-fields';
import { Button } from '@/ui/Button';
import { useTheme } from '@/ui/theme';

import { type DateFieldProps, startingDate } from './DateField.types';
import { DateRow } from './DateRow';

export const HAS_DATE_PICKER = true;

const DAY: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' };
const DAY_AND_TIME: Intl.DateTimeFormatOptions = { ...DAY, hour: 'numeric', minute: '2-digit' };

export function DateField({ label, kind, value, withTime, onChange }: DateFieldProps) {
  const { scheme } = useTheme();
  const date = fieldToDate(kind, value);
  // The dialog that is open, and the date it edits (the day just picked, while the time is set).
  const [step, setStep] = useState<{ mode: 'date' | 'time'; date: Date } | null>(null);

  const open = () => setStep({ mode: 'date', date: date ?? startingDate() });
  const picked = (next: Date) => {
    if (step?.mode === 'date' && withTime) {
      setStep({ mode: 'time', date: next });
      return;
    }
    setStep(null);
    onChange(dateToField(kind, next, withTime));
  };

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
      {step ? (
        <DateTimePicker
          // A new dialog for each step: the date dialog closes and the time dialog opens.
          key={step.mode}
          value={step.date}
          mode={step.mode}
          presentation="dialog"
          themeVariant={scheme}
          onValueChange={(_, next) => picked(next)}
          onDismiss={() => setStep(null)}
        />
      ) : null}
    </>
  );
}
