// A button on web, drawn in the iOS look (DESIGN.md, "Native first": web uses the iOS look).
import { Pressable, StyleSheet, Text } from 'react-native';

import type { ButtonProps } from './Button.types';
import { darkColors, lightColors, radii, scanTheme, typography, useTheme } from './theme';

export type { ButtonProps } from './Button.types';

export function Button({
  label,
  onPress,
  variant = 'tonal',
  destructive = false,
  disabled = false,
  fill = false,
  onCamera = false,
  scheme: forced,
  style,
}: ButtonProps) {
  const theme = useTheme();
  const colors = onCamera
    ? scanTheme.colors
    : forced === 'light'
      ? lightColors
      : forced === 'dark'
        ? darkColors
        : theme.colors;
  const filled = variant === 'filled';
  const background = filled
    ? destructive
      ? colors.destructive
      : colors.accent
    : variant === 'tonal'
      ? onCamera
        ? 'rgba(255,255,255,0.12)'
        : colors.controlFill
      : 'transparent';
  const text = filled
    ? colors.onAccent
    : destructive
      ? colors.destructive
      : onCamera
        ? '#FFFFFF'
        : colors.accentText;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        variant === 'plain' ? styles.plain : styles.capsule,
        fill && styles.fill,
        { backgroundColor: background, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
        style,
      ]}
    >
      <Text style={[filled ? typography.primaryButton : typography.button, { color: text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  capsule: {
    minHeight: 46,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: radii.capsule,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plain: { paddingVertical: 6, paddingHorizontal: 4, alignItems: 'center' },
  fill: { alignSelf: 'stretch' },
});
