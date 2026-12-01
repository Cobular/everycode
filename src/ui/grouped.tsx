// Grouped (inset) lists, as in Settings: a section header, a 20-radius card of rows with inset
// separators, and an optional footer.
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Icon } from './Icon';
import { radii, spacing, typography, useTheme } from './theme';

export function GroupedSection({
  title,
  footer,
  children,
}: {
  title?: string;
  footer?: string;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.section}>
      {title ? (
        <Text
          accessibilityRole="header"
          style={[typography.sectionHeader, styles.header, { color: colors.secondaryText }]}
        >
          {title}
        </Text>
      ) : null}
      <View style={[styles.card, { backgroundColor: colors.card }]}>
        {rows.map((row, i) => (
          <Fragment key={row.key ?? i}>
            {i > 0 && <View style={[styles.separator, { backgroundColor: colors.separator }]} />}
            {row}
          </Fragment>
        ))}
      </View>
      {footer ? (
        <Text style={[typography.secondary, styles.footer, { color: colors.secondaryText }]}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export function SwitchRow({
  label,
  value,
  onValueChange,
  disabled = false,
}: {
  label: string;
  value: boolean;
  onValueChange(value: boolean): void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, disabled && styles.disabled]}>
      <Text style={[typography.body, styles.label, { color: colors.text }]}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ true: colors.switchOn, false: colors.searchField }}
        thumbColor="#FFFFFF"
        {...{ activeThumbColor: '#FFFFFF' }}
      />
    </View>
  );
}

/** A row that opens something: label, optional value, and a chevron. */
export function NavRow({
  label,
  value,
  onPress,
}: {
  label: string;
  value?: string;
  onPress(): void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.controlFill }]}
    >
      <Text style={[typography.body, styles.label, { color: colors.text }]}>{label}</Text>
      {value ? (
        <Text style={[typography.body, { color: colors.secondaryText }]}>{value}</Text>
      ) : null}
      <Icon name="chevron-right" size={14} color={colors.secondaryText} weight={2.2} />
    </Pressable>
  );
}

/** A plain label and value. */
export function InfoRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessible>
      <Text style={[typography.body, styles.label, { color: colors.text }]}>{label}</Text>
      <Text selectable style={[typography.body, { color: colors.secondaryText }]}>
        {value}
      </Text>
    </View>
  );
}

/** A row that does something right away, in the accent colour (or destructive red). */
export function ActionRow({
  label,
  onPress,
  destructive = false,
  disabled = false,
}: {
  label: string;
  onPress(): void;
  destructive?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.row,
        disabled && styles.disabled,
        pressed && { backgroundColor: colors.controlFill },
      ]}
    >
      <Text
        style={[
          typography.body,
          styles.label,
          { color: destructive ? colors.destructive : colors.accentText },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

/** A label over a segmented control. */
export function SegmentedRow<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange(value: T): void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.segmentRow}>
      <Text style={[typography.body, { color: colors.text }]}>{label}</Text>
      <SegmentedControl
        options={options}
        value={value}
        onChange={onChange}
        accessibilityLabel={label}
      />
    </View>
  );
}

/** A segmented control: one of a few options. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  compact = false,
}: {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange(value: T): void;
  accessibilityLabel?: string;
  /** 30 pt segments with 13 pt labels (Detail's Bytes switch). */
  compact?: boolean;
}) {
  const { colors, scheme } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[styles.segments, { backgroundColor: colors.controlFill }]}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.value)}
            style={[
              styles.segment,
              compact && styles.segmentCompact,
              on && { backgroundColor: colors.selectedSegment },
              on && scheme === 'light' && styles.segmentShadow,
            ]}
          >
            <Text
              style={{
                fontSize: compact ? 13 : 14,
                fontWeight: on ? '600' : '500',
                color: on ? colors.text : colors.value,
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 18 },
  header: { paddingHorizontal: spacing.sectionHeaderInset, paddingBottom: 7 },
  card: {
    marginHorizontal: spacing.screenMargin,
    borderRadius: radii.groupedCard,
    overflow: 'hidden',
  },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  footer: { paddingHorizontal: spacing.sectionHeaderInset, paddingTop: 7, lineHeight: 18 },
  row: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: { flex: 1 },
  disabled: { opacity: 0.4 },
  segmentRow: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  segments: { flexDirection: 'row', borderRadius: 12, padding: 3, gap: 2 },
  segment: {
    flex: 1,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentCompact: { height: 30 },
  segmentShadow: {
    boxShadow: '0 1px 4px rgba(0,0,0,0.12)',
  },
});
