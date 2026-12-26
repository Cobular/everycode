// Glass controls that float over content (DESIGN.md, "Glass"): the camera's controls and Show
// code's buttons. Liquid Glass on iOS 26 and later; elsewhere a blur (dark) or a plain light
// surface. Themed screens use the native header's buttons instead.
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import {
  Platform,
  Pressable,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';

import { cameraGlass, glass } from './theme';

const LIQUID_GLASS = Platform.OS === 'ios' && isLiquidGlassAvailable();
const SIZE = glass.topBarButton;

export type GlassTone = 'dark' | 'light';

export function GlassSurface({
  children,
  style,
  tone = 'dark',
  interactive = false,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Dark over the camera, light over Show code's white page. */
  tone?: GlassTone;
  /** iOS 26: the glass reacts to touches (for buttons). */
  interactive?: boolean;
}) {
  if (LIQUID_GLASS) {
    return (
      <GlassView
        glassEffectStyle="regular"
        colorScheme={tone}
        isInteractive={interactive}
        style={[styles.surface, style]}
      >
        {children}
      </GlassView>
    );
  }
  if (tone === 'light') {
    return <View style={[styles.surface, styles.light, style]}>{children}</View>;
  }
  return (
    <View style={[styles.surface, styles.dark, style]}>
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
  tone?: GlassTone;
  /** Diameter of a circle, or height of a capsule. Defaults to 36. */
  size?: number;
  style?: StyleProp<ViewStyle>;
}

export function GlassButton({
  onPress,
  accessibilityLabel,
  children,
  capsule = false,
  disabled = false,
  selected,
  tone = 'dark',
  size = SIZE,
  style,
}: GlassButtonProps) {
  const shape = capsule
    ? { height: size, borderRadius: size / 2, paddingHorizontal: 14, gap: 6 }
    : { width: size, height: size, borderRadius: size / 2 };
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, ...(selected !== undefined ? { selected } : {}) }}
      hitSlop={Platform.OS === 'android' ? Math.max(4, (48 - size) / 2) : 4}
      style={({ pressed }) => [
        { opacity: disabled ? 0.4 : pressed && !LIQUID_GLASS ? 0.7 : 1 },
        style,
      ]}
    >
      <GlassSurface tone={tone} interactive style={shape}>
        {children}
      </GlassSurface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  surface: {
    overflow: 'hidden',
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  dark: { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)' },
  light: {
    backgroundColor: '#F2F2F7',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.06)',
  },
});
