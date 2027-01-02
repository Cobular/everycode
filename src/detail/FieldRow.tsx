// One parsed field (DESIGN.md, "Detail" 3): its label and value, a secret masked until revealed.
// Detail and Scan's split view show the same rows.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ParsedField } from '@/core';
import { Icon } from '@/ui/Icon';
import { monoFontFamily, spacing, typography, useTheme } from '@/ui/theme';

export function FieldRow({
  field,
  revealed,
  onReveal,
  onCopy,
}: {
  field: ParsedField;
  revealed: boolean;
  onReveal(): void;
  /** Shows a copy button on the fields worth copying. */
  onCopy?(): void;
}) {
  const { colors } = useTheme();
  // Not `colors.value` in the style: Reanimated's plugin takes that for a shared value.
  const { value: valueColor } = colors;
  const masked = field.secret && !revealed;
  return (
    <View style={styles.row}>
      <Text style={[typography.body, styles.label, { color: colors.text }]}>{field.label}</Text>
      <Text
        selectable={!masked}
        style={[
          typography.body,
          styles.value,
          { color: valueColor },
          field.secret && { fontFamily: monoFontFamily },
        ]}
      >
        {masked ? '•'.repeat(Math.min(Math.max(field.value.length, 6), 12)) : field.value}
        {field.note ? (
          <Text style={{ color: colors.secondaryText }}>{` (${field.note})`}</Text>
        ) : null}
        {field.zone ? (
          <Text
            style={[typography.secondary, { color: colors.secondaryText }]}
          >{`\n${field.zone}`}</Text>
        ) : null}
      </Text>
      {field.secret ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={revealed ? `Hide ${field.label}` : `Show ${field.label}`}
          onPress={onReveal}
          hitSlop={4}
          style={styles.iconButton}
        >
          <Icon name={revealed ? 'eye-slash' : 'eye'} size={19} color={colors.secondaryText} />
        </Pressable>
      ) : null}
      {field.copyable && onCopy ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Copy ${field.label}`}
          onPress={onCopy}
          hitSlop={4}
          style={styles.iconButton}
        >
          <Icon name="copy" size={17} color={colors.accentText} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: spacing.rowMinHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.rowPadding,
    paddingRight: 8,
    paddingVertical: 6,
    gap: 6,
  },
  label: { flexShrink: 0, marginRight: 8 },
  value: { flex: 1, textAlign: 'right', paddingRight: 8 },
  iconButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
