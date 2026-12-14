// A date in the Editor (DESIGN.md, "Native first"): the system's compact date picker on iOS, in
// the row. Android opens Material's date and time dialogs (DateField.android.tsx); web keeps a
// text field.
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { dateToField, fieldToDate } from '@/core/date-fields';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { spacing, typography, useTheme } from '@/ui/theme';

import { type DateFieldProps, startingDate } from './DateField.types';

export const HAS_DATE_PICKER = true;

export function DateField({ label, kind, value, withTime, onChange }: DateFieldProps) {
  const { colors, scheme } = useTheme();
  const date = fieldToDate(kind, value);
  return (
    <View style={styles.row}>
      <Text style={[typography.body, styles.label, { color: colors.text }]}>{label}</Text>
      {date ? (
        <>
          <DateTimePicker
            value={date}
            mode={withTime ? 'datetime' : 'date'}
            display="compact"
            themeVariant={scheme}
            onValueChange={(_, picked) => onChange(dateToField(kind, picked, withTime))}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label}`}
            hitSlop={10}
            onPress={() => onChange('')}
          >
            <Icon name="xmark" size={13} color={colors.secondaryText} weight={2.2} />
          </Pressable>
        </>
      ) : (
        <Button
          label="Add"
          variant="plain"
          onPress={() => onChange(dateToField(kind, startingDate(), withTime))}
        />
      )}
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
    gap: 10,
  },
  label: { flex: 1 },
});
