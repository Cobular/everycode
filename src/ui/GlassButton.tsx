// Dark glass controls for the camera (DESIGN.md, "Glass"): rgba(40,40,44,0.55) with blur,
// 36 pt circles or capsules.
import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { Pressable, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';

import { cameraGlass, glass } from './theme';

const SIZE = glass.topBarButton;

export function GlassSurface({
  children,
  style,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.surface, style]}>
      <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: cameraGlass }]} />
      {children}
    </View>
  );
}

export interface GlassButtonProps {
  onPress?(): void;
  accessibilityLabel: string;
  children: ReactNode;
  /** A capsule sized to its content instead of a circle. */
  capsule?: boolean;
  disabled?: boolean;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function GlassButton({
  onPress,
  accessibilityLabel,
  children,
  capsule = false,
  disabled = false,
  selected,
  style,
}: GlassButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, ...(selected !== undefined ? { selected } : {}) }}
      hitSlop={4}
      style={({ pressed }) => [{ opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }, style]}
    >
      <GlassSurface style={capsule ? styles.capsule : styles.circle}>{children}</GlassSurface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  surface: {
    overflow: 'hidden',
    borderRadius: SIZE / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  circle: { width: SIZE, height: SIZE },
  capsule: { height: SIZE, paddingHorizontal: 14, gap: 6 },
});
