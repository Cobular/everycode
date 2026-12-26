// Material 3's date dialog and then, when the date has a time of day, its time dialog. They keep
// Material's own colours: given an accent, @expo/ui paints the selected hour in the same colour as
// the box behind it.
import { DatePickerDialog, TimePickerDialog } from '@expo/ui/jetpack-compose';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { fromPickerDay, toPickerDay } from '@/core/date-fields';
import { MaterialHost } from '@/ui/MaterialHost.android';

import type { DateDialogProps } from './DateDialog.types';

/** Shorter than this (a phone on its side), the calendar and the clock don't fit. */
const PICKER_HEIGHT = 560;

export function DateDialog({ date, withTime, onPick, onDismiss }: DateDialogProps) {
  // The day just picked, while its time is set.
  const [day, setDay] = useState<Date | null>(null);
  // Material types the date and time instead where there is no room.
  const short = useWindowDimensions().height < PICKER_HEIGHT;
  const variant = short ? 'input' : 'picker';
  return (
    <View style={styles.host} pointerEvents="none">
      <MaterialHost style={styles.host}>
        {day ? (
          <TimePickerDialog
            variant={variant}
            initialDate={day.toISOString()}
            onDateSelected={onPick}
            onDismissRequest={onDismiss}
          />
        ) : (
          <DatePickerDialog
            variant={variant}
            showVariantToggle={!short}
            initialDate={toPickerDay(date).toISOString()}
            onDateSelected={(picked) => {
              const next = fromPickerDay(picked, date);
              if (withTime) setDay(next);
              else onPick(next);
            }}
            onDismissRequest={onDismiss}
          />
        )}
      </MaterialHost>
    </View>
  );
}

// The dialogs are windows of their own; their host only has to be somewhere.
const styles = StyleSheet.create({ host: { position: 'absolute', width: 1, height: 1 } });
