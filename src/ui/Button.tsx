// A button (DESIGN.md, "Native first"): SwiftUI's own on iOS, so it gets the system's shape,
// press feedback, Dynamic Type and, on iOS 26, Liquid Glass. Android uses
// Material 3's buttons (Button.android.tsx) and web draws the iOS look (Button.web.tsx).
import { Button as SwiftButton, Host, Text } from '@expo/ui/swift-ui';
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled as disabledModifier,
  frame,
} from '@expo/ui/swift-ui/modifiers';
import { isLiquidGlassAvailable } from 'expo-glass-effect';

import type { ButtonProps } from './Button.types';
import { useTheme } from './theme';

export type { ButtonProps } from './Button.types';

const GLASS = isLiquidGlassAvailable();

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
  const { scheme } = useTheme();
  const look =
    variant === 'plain'
      ? 'borderless'
      : GLASS
        ? variant === 'filled'
          ? 'glassProminent'
          : 'glass'
        : variant === 'filled'
          ? 'borderedProminent'
          : 'bordered';
  return (
    <Host
      matchContents={fill ? { vertical: true } : true}
      colorScheme={onCamera ? 'dark' : (forced ?? scheme)}
      // React Native places the button; SwiftUI would inset its label again near a screen edge.
      ignoreSafeArea="container"
      style={[fill && { alignSelf: 'stretch' }, style]}
    >
      <SwiftButton
        onPress={onPress}
        role={destructive ? 'destructive' : undefined}
        modifiers={[
          buttonStyle(look),
          buttonBorderShape('capsule'),
          controlSize(variant === 'plain' ? 'regular' : 'large'),
          disabledModifier(disabled),
        ]}
      >
        <Text modifiers={fill ? [frame({ maxWidth: Infinity })] : undefined}>{label}</Text>
      </SwiftButton>
    </Host>
  );
}
