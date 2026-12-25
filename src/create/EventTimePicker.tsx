// An event's Starts or Ends, picked as in Calendar: SwiftUI's compact date picker on iOS, and
// Material's date then time dialogs on Android. The web keeps a typed field (EditorScreen).
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { eventFieldDate, eventFieldFromDate, suggestedEventTime } from '@/core';
import { Icon } from '@/ui/Icon';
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

  const clear = date ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Remove ${label.toLowerCase()}`}
      onPress={() => onChange('')}
      hitSlop={6}
      style={({ pressed }) => [
        styles.clear,
        { backgroundColor: colors.controlFill, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Icon name="xmark" size={12} color={colors.secondaryText} weight={2.4} />
    </Pressable>
  ) : null;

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
        {clear}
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
      {clear}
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
  trailing: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  clear: {
    flexShrink: 0,
    marginLeft: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
