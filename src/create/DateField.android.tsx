// A date in the Editor on Android (DESIGN.md, "Native first"): the row shows the date on a
// Material button, which opens Material 3's date dialog and then, for an event with a time of
// day, its time dialog.
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { dateToField, fieldToDate } from '@/core/date-fields';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { spacing, typography, useTheme } from '@/ui/theme';

import { type DateFieldProps, startingDate } from './DateField.types';

export const HAS_DATE_PICKER = true;

const DAY: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' };
const DAY_AND_TIME: Intl.DateTimeFormatOptions = { ...DAY, hour: 'numeric', minute: '2-digit' };

export function DateField({ label, kind, value, withTime, onChange }: DateFieldProps) {
  const { colors, scheme } = useTheme();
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
    <View style={styles.row}>
      <Text style={[typography.body, styles.label, { color: colors.text }]}>{label}</Text>
      {date ? (
        <>
          <Button
            label={date.toLocaleString(undefined, withTime ? DAY_AND_TIME : DAY)}
            onPress={open}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label}`}
            hitSlop={10}
            onPress={() => onChange('')}
          >
            <Icon name="xmark" size={18} color={colors.secondaryText} />
          </Pressable>
        </>
      ) : (
        <Button label="Add" variant="plain" onPress={open} />
      )}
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
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: spacing.rowMinHeight,
    paddingHorizontal: spacing.rowPadding,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: { flex: 1 },
});
