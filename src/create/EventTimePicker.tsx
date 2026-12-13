// An event's Starts or Ends, picked as in Calendar: SwiftUI's compact date picker on iOS, and
// Material's date then time dialogs on Android. The web keeps a typed field (EditorScreen).
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { eventFieldDate, eventFieldFromDate, suggestedEventTime } from '@/core';
import { typography, useTheme } from '@/ui/theme';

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
  const [step, setStep] = useState<{ step: 'date' | 'time'; date: Date } | null>(null);

  const suggest = () => suggestedEventTime(field, start, allDay, new Date());
  const set = (d: Date) => onChange(eventFieldFromDate(d, allDay));

  if (Platform.OS === 'ios' && date) {
    return (
      <View style={styles.trailing}>
        <DateTimePicker
          value={date}
          mode={allDay ? 'date' : 'datetime'}
          display="compact"
          accentColor={colors.accent}
          themeVariant={scheme === 'dark' ? 'dark' : 'light'}
          onValueChange={(_, d) => set(d)}
        />
      </View>
    );
  }

  const shown = date
    ? allDay
      ? date.toLocaleDateString(undefined, { dateStyle: 'medium' })
      : `${date.toLocaleDateString(undefined, { dateStyle: 'medium' })}, ${date.toLocaleTimeString(undefined, { timeStyle: 'short' })}`
    : 'Add';

  return (
    <View style={styles.trailing}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={date ? `${label}, ${shown}` : `Add ${label.toLowerCase()}`}
        // iOS shows the picker once there is a date; Android picks the date first.
        onPress={() =>
          Platform.OS === 'ios'
            ? set(suggest())
            : setStep({ step: 'date', date: date ?? suggest() })
        }
        hitSlop={8}
      >
        {({ pressed }) => (
          <Text
            style={[
              typography.body,
              { color: date ? colors.text : colors.accentText, opacity: pressed ? 0.5 : 1 },
            ]}
          >
            {shown}
          </Text>
        )}
      </Pressable>
      {step ? (
        <DateTimePicker
          key={step.step}
          value={step.date}
          mode={step.step}
          presentation="dialog"
          accentColor={colors.accent}
          themeVariant={scheme === 'dark' ? 'dark' : 'light'}
          onDismiss={() => setStep(null)}
          onValueChange={(_, d) => {
            if (step.step === 'date' && !allDay) {
              setStep({ step: 'time', date: d });
            } else {
              setStep(null);
              set(d);
            }
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  trailing: { flex: 1, alignItems: 'flex-end' },
});
