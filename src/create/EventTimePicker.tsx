// An event's Starts or Ends, picked as in Calendar: SwiftUI's compact date picker on iOS, and
// Material's date then time dialogs on Android. The web keeps a typed field (EditorScreen).
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform } from 'react-native';

import { eventFieldDate, eventFieldFromDate, suggestedEventTime } from '@/core';
import { Button } from '@/ui/Button';
import { useTheme } from '@/ui/theme';

import { DateDialog } from './DateDialog';
import { DateRow } from './DateRow';

export function EventTimePicker({
  label,
  field,
  value,
  start,
  allDay,
  onChange,
}: {
  label: string;
  field: 'start' | 'end';
  value: string;
  /** The event's start, which an empty end follows. */
  start: string;
  allDay: boolean;
  onChange(value: string): void;
}) {
  const { colors, scheme } = useTheme();
  const date = eventFieldDate(value);
  const [picking, setPicking] = useState<Date | null>(null);

  const suggest = () => suggestedEventTime(field, start, allDay, new Date());
  const set = (d: Date) => onChange(eventFieldFromDate(d, allDay));

  const add = () =>
    // iOS shows the picker once there is a date; Android picks the date first.
    Platform.OS === 'ios' ? set(suggest()) : setPicking(date ?? suggest());

  return (
    <>
      <DateRow label={label} onAdd={add} onClear={() => onChange('')}>
        {!date ? null : Platform.OS === 'ios' ? (
          <DateTimePicker
            value={date}
            mode={allDay ? 'date' : 'datetime'}
            display="compact"
            accentColor={colors.accent}
            themeVariant={scheme}
            onValueChange={(_, d) => set(d)}
          />
        ) : (
          <Button
            label={date.toLocaleString(undefined, {
              dateStyle: 'medium',
              timeStyle: allDay ? undefined : 'short',
            })}
            onPress={add}
          />
        )}
      </DateRow>
      {picking ? (
        <DateDialog
          date={picking}
          withTime={!allDay}
          onPick={(d) => {
            setPicking(null);
            set(d);
          }}
          onDismiss={() => setPicking(null)}
        />
      ) : null}
    </>
  );
}
