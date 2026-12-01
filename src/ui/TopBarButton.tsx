// Top-bar buttons on themed screens (DESIGN.md, "Glass"): 36 pt translucent circles or
// capsules. The camera uses the dark GlassButton instead.
import type { ReactNode } from 'react';
import { Pressable, type StyleProp, StyleSheet, Text, type ViewStyle } from 'react-native';

import { glass, useTheme } from './theme';

const SIZE = glass.topBarButton;

export function TopBarButton({
  onPress,
  accessibilityLabel,
  label,
  children,
  selected,
  style,
}: {
  onPress(): void;
  accessibilityLabel?: string;
  /** Text for a capsule ("Select", "Done"); without it the button is a circle. */
  label?: string;
  children?: ReactNode;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, scheme } = useTheme();
  const dark = scheme === 'dark';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={selected !== undefined ? { selected } : undefined}
      hitSlop={4}
      style={({ pressed }) => [
        styles.base,
        label ? styles.capsule : styles.circle,
        {
          backgroundColor: dark ? 'rgba(44,44,46,0.85)' : 'rgba(255,255,255,0.85)',
          borderColor: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
          opacity: pressed ? 0.7 : 1,
        },
        !dark && styles.shadow,
        style,
      ]}
    >
      {children}
      {label ? <Text style={[styles.label, { color: colors.text }]}>{label}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
  },
  circle: { width: SIZE },
  capsule: { paddingHorizontal: 14 },
  shadow: { boxShadow: '0 2px 10px rgba(0,0,0,0.06)' },
  label: { fontSize: 15, fontWeight: '500' },
});
