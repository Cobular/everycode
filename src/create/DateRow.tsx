// The row of a date in the Editor (DESIGN.md, "Editor"). Empty, all of it adds one, as a tap
// anywhere in a text row starts typing. Set, it holds the platform's picker and a clear button.
import type { ReactNode } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { rowPressFeedback, spacing, useTheme } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

import { ACCESSIBILITY_TEXT } from './textSize';

const MATERIAL = Platform.OS === 'android';

export function DateRow({
  label,
  zone,
  onAdd,
  onClear,
  children,
}: {
  label: string;
  /** The time's zone, when it is not the device's: "London time". */
  zone?: string;
  onAdd(): void;
  onClear(): void;
  /** The picker, once there is a date. */
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const press = rowPressFeedback(colors);
  if (!children) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add ${label.toLowerCase()}`}
        onPress={() => {
          Keyboard.dismiss();
          onAdd();
        }}
        {...press.ripple}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: press.pressedFill }]}
      >
        <Txt style={styles.label}>{label}</Txt>
        <Txt color={colors.accentText}>Add</Txt>
      </Pressable>
    );
  }
  const clear = MATERIAL ? (
    // Material's icon button: a 24 icon with 48 to touch.
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Clear ${label.toLowerCase()}`}
      onPress={onClear}
      android_ripple={{ ...press.ripple.android_ripple, borderless: true, radius: 20 }}
      style={styles.iconButton}
    >
      <Icon name="xmark" size={24} color={colors.secondaryText} />
    </Pressable>
  ) : (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Clear ${label.toLowerCase()}`}
      hitSlop={12}
      onPress={onClear}
      style={({ pressed }) => [
        styles.clear,
        { backgroundColor: colors.controlFill },
        pressed && styles.pressed,
      ]}
    >
      <Icon name="xmark" size={10} color={colors.secondaryText} weight={2.6} />
    </Pressable>
  );
  // The largest dates need the whole width, so there the button goes up beside the label.
  const wholeWidth = fontScale >= ACCESSIBILITY_TEXT;
  return (
    <View style={styles.row}>
      <Txt accessibilityLabel={zone ? `${label}, ${zone}` : undefined} style={styles.label}>
        {label}
      </Txt>
      {wholeWidth ? clear : null}
      <View style={[styles.value, wholeWidth && styles.wholeWidth]}>
        <View style={[styles.picker, wholeWidth && styles.wholeWidth]}>
          {children}
          {wholeWidth ? null : clear}
        </View>
        {zone ? (
          // Screen readers have it from the label, before the time it is about.
          <Txt
            aria-hidden
            variant="footnote"
            color={colors.secondaryText}
            style={!wholeWidth && styles.zone}
          >
            {zone}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Wraps, so a long date goes under its label when the text is large.
  row: {
    minHeight: spacing.rowMinHeight,
    paddingHorizontal: spacing.rowPadding,
    paddingVertical: 6,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    alignContent: 'center',
    gap: 8,
  },
  label: { flexGrow: 1 },
  value: { flexGrow: 1, gap: 2 },
  picker: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: MATERIAL ? 4 : 12,
  },
  // Ends where the picker does, before the clear button.
  zone: { textAlign: 'right', marginRight: MATERIAL ? 40 : 32 },
  wholeWidth: { width: '100%', justifyContent: 'flex-start' },
  clear: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButton: {
    width: 48,
    height: 48,
    marginRight: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.5 },
});
