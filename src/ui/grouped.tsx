// Grouped (inset) lists, as in Settings: a section header, a 20-radius card of rows with inset
// separators, and an optional footer.
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { SegmentedControl as NativeSegmentedControl } from '@expo/ui/community/segmented-control';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Icon } from './Icon';
import type { MenuItem } from './Menu';
import { NativeMenu } from './NativeMenu';
import { RowSwitch } from './RowSwitch';
import { SegmentedChoice } from './SegmentedChoice';
import { SectionTitle } from './SectionTitle';
import { Txt } from './Txt';
import { font, groupedList, radii, rowPressFeedback, spacing, typography, useTheme } from './theme';

const MATERIAL = Platform.OS === 'android';

export function GroupedSection({
  title,
  footer,
  separatorInset = spacing.rowPadding,
  children,
}: {
  title?: string;
  footer?: string;
  /** Where the hairlines start: past the thumbnail, for rows that have one. */
  separatorInset?: number;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.section}>
      {title ? <SectionTitle title={title} /> : null}
      {groupedList.segmented ? (
        <View style={[styles.card, styles.segmentedCard]}>
          {rows.map((row, i) => (
            <View key={row.key ?? i} style={[styles.listSegment, { backgroundColor: colors.card }]}>
              {row}
            </View>
          ))}
        </View>
      ) : (
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          {rows.map((row, i) => (
            <Fragment key={row.key ?? i}>
              {i > 0 && (
                <View
                  style={[
                    styles.separator,
                    { marginLeft: separatorInset, backgroundColor: colors.separator },
                  ]}
                />
              )}
              {row}
            </Fragment>
          ))}
        </View>
      )}
      {footer ? (
        <Text style={[typography.secondary, styles.footer, { color: colors.secondaryText }]}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

/** A setting that is on or off. On Android the whole row is the switch, as in Material's lists. */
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
  const press = rowPressFeedback(colors);
  if (MATERIAL) {
    return (
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{ checked: value, disabled }}
        disabled={disabled}
        onPress={() => onValueChange(!value)}
        {...press.ripple}
        style={styles.row}
      >
        <Text
          style={[
            typography.body,
            styles.label,
            { color: colors.text },
            disabled && styles.disabled,
          ]}
        >
          {label}
        </Text>
        <RowSwitch value={value} disabled={disabled} />
      </Pressable>
    );
  }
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
        // React Native's iOS Switch sits at the top of its row unless told otherwise.
        style={styles.switch}
      />
    </View>
  );
}

/** A row that opens something: label, optional value, and a chevron (Material's lists have none). */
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
  const press = rowPressFeedback(colors);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      {...press.ripple}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: press.pressedFill }]}
    >
      <Text style={[typography.body, styles.label, { color: colors.text }]}>{label}</Text>
      {value ? (
        <Text style={[typography.body, { color: colors.secondaryText }]}>{value}</Text>
      ) : null}
      {MATERIAL ? null : (
        <Icon name="chevron-right" size={14} color={colors.secondaryText} weight={2.2} />
      )}
    </Pressable>
  );
}

/**
 * A row that picks one of many options from a native menu (DESIGN.md, "Editor": longer lists
 * are menus): the label, the current choice, and up-and-down chevrons (Android: a down arrow).
 */
export function MenuRow<T extends string>({
  label,
  options,
  value,
  onChange,
  detail,
  valueLabel,
}: {
  label: string;
  options: readonly SegmentOption<T>[];
  value: T | null;
  onChange(value: T): void;
  /** A secondary line under the label ("Recovers ~15%"). */
  detail?: string;
  /** Shown for the current choice instead of its option label ("Auto · v4 · 33×33"). */
  valueLabel?: string;
}) {
  const { colors } = useTheme();
  const press = rowPressFeedback(colors);
  const current = valueLabel ?? options.find((o) => o.value === value)?.label ?? '';
  const items: MenuItem[] = options.map((o) => ({
    label: o.label,
    checked: o.value === value,
    onPress: () => onChange(o.value),
  }));
  const content = (
    <>
      <View style={styles.menuLabel}>
        <Txt>{label}</Txt>
        {detail ? (
          <Txt variant="footnote" color={colors.secondaryText}>
            {detail}
          </Txt>
        ) : null}
      </View>
      <View style={styles.menuValue}>
        <Txt color={colors.secondaryText} style={styles.menuText}>
          {current}
        </Txt>
        {MATERIAL ? (
          <Icon name="chevron-down" size={20} color={colors.secondaryText} />
        ) : (
          <Icon name="chevron-up-down" size={13} color={colors.secondaryText} weight={2.2} />
        )}
      </View>
    </>
  );
  return (
    <NativeMenu items={items} title={label}>
      {(open) =>
        open ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label}, ${current}`}
            onPress={open}
            {...press.ripple}
            style={({ pressed }) => [
              styles.row,
              styles.menuRow,
              pressed && { backgroundColor: press.pressedFill },
            ]}
          >
            {content}
          </Pressable>
        ) : (
          <View
            style={[styles.row, styles.menuRow]}
            accessibilityRole="button"
            accessibilityLabel={`${label}, ${current}`}
          >
            {content}
          </View>
        )
      }
    </NativeMenu>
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
  const press = rowPressFeedback(colors);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      {...press.ripple}
      style={({ pressed }) => [
        styles.row,
        disabled && styles.disabled,
        pressed && { backgroundColor: press.pressedFill },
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

/**
 * A segmented control: one of a few options. Native on iOS (SwiftUI) and Android (Material 3
 * segmented buttons, or chips for labels that don't fit them); drawn in the iOS style on web.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  compact = false,
}: {
  options: readonly SegmentOption<T>[];
  value: T | null;
  onChange(value: T): void;
  accessibilityLabel?: string;
  /** Web: 30 pt segments with 13 pt labels (Detail's Bytes switch). */
  compact?: boolean;
}) {
  const { colors, scheme } = useTheme();
  if (MATERIAL) {
    return (
      <View accessibilityLabel={accessibilityLabel}>
        <SegmentedChoice
          labels={options.map((o) => o.label)}
          selected={options.findIndex((o) => o.value === value)}
          onSelect={(i) => onChange(options[i]!.value)}
        />
      </View>
    );
  }
  if (Platform.OS !== 'web') {
    return (
      <NativeSegmentedControl
        values={options.map((o) => o.label)}
        selectedIndex={options.findIndex((o) => o.value === value)}
        onChange={(e) => {
          const picked = options[e.nativeEvent.selectedSegmentIndex];
          if (picked) onChange(picked.value);
        }}
        appearance={scheme}
        accessibilityLabel={accessibilityLabel}
      />
    );
  }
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
              style={[
                font(compact ? 'footnote' : 'subheadline', on ? 'emphasized' : 'regular'),
                { color: on ? colors.text : colors.value },
              ]}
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
  card: {
    marginHorizontal: spacing.screenMargin,
    borderRadius: radii.groupedCard,
    overflow: 'hidden',
  },
  segmentedCard: { gap: groupedList.rowGap },
  listSegment: { borderRadius: groupedList.innerRadius, overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, marginRight: spacing.rowPadding },
  footer: { paddingHorizontal: spacing.sectionHeaderInset, paddingTop: 7, lineHeight: 18 },
  row: {
    minHeight: spacing.rowMinHeight,
    paddingHorizontal: spacing.rowPadding,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: { flex: 1 },
  switch: { alignSelf: 'center' },
  // The value goes under its label when large text leaves no room beside it.
  menuRow: { flexWrap: 'wrap', alignContent: 'center' },
  menuLabel: { flexGrow: 1 },
  menuValue: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 8 },
  menuText: { flexShrink: 1 },
  disabled: { opacity: 0.4 },
  segmentRow: { paddingHorizontal: spacing.rowPadding, paddingVertical: 12, gap: 8 },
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
