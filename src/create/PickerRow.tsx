// The first row of a type's fields, which fills them instead of typing (DESIGN.md, "Editor" ›
// "Picker row"): "Use current location", "Choose a contact". `usePicker` is its behaviour.
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/ui/Icon';
import { rowPressFeedback, spacing, useTheme } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

import type { PickerState } from './usePicker';

const ICON = Platform.OS === 'android' ? 24 : 22;
/** Browsers don't let a page open their settings. */
const SETTINGS = Platform.OS === 'web' ? null : 'Open Settings';

export function PickerRow({
  icon,
  label,
  offLabel = '',
  state,
  onPress,
}: {
  icon: IconName;
  label: string;
  /** Instead of the label while access is denied: "Location access is off". */
  offLabel?: string;
  state: PickerState;
  onPress(): void;
}) {
  const { colors } = useTheme();
  const press = rowPressFeedback(colors);
  const off = state === 'off';
  const working = state === 'working';
  const color = off ? colors.secondaryText : colors.accentText;
  const content = (
    <>
      <View style={styles.icon}>
        {working ? (
          <ActivityIndicator size={Platform.OS === 'ios' ? 'small' : ICON} color={color} />
        ) : (
          <Icon name={icon} size={ICON} color={color} />
        )}
      </View>
      <View style={styles.text}>
        <Txt color={color} style={styles.label}>
          {off ? offLabel : label}
        </Txt>
        {off && SETTINGS ? <Txt color={colors.accentText}>{SETTINGS}</Txt> : null}
      </View>
    </>
  );
  if (off && !SETTINGS) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={off ? `${offLabel}, ${SETTINGS}` : label}
      accessibilityState={{ busy: working }}
      onPress={working ? undefined : onPress}
      {...(working ? {} : press.ripple)}
      style={({ pressed }) => [
        styles.row,
        pressed && !working && { backgroundColor: press.pressedFill },
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: spacing.rowMinHeight,
    paddingHorizontal: spacing.rowPadding,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Platform.OS === 'android' ? 16 : 12,
  },
  // The spinner takes the icon's place, so the label stays where it is.
  icon: { width: ICON, height: ICON, alignItems: 'center', justifyContent: 'center' },
  // Wraps, so "Open Settings" goes under a label that leaves it no room.
  text: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  label: { flexGrow: 1 },
});
