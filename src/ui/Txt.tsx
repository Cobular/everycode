// Text in a semantic style (DESIGN.md, "Visual system" › Type). On iOS it follows the style's
// Dynamic Type ramp, so each style grows the way the system's own text does; elsewhere it
// scales with the user's font size.
import { type ColorValue, Platform, Text, type TextProps } from 'react-native';

import { type Emphasis, font, type TextStyleName, useTheme } from './theme';

export interface TxtProps extends TextProps {
  /** The text style. Defaults to Body. */
  variant?: TextStyleName;
  emphasis?: Emphasis;
  /** Defaults to the primary text colour. */
  color?: ColorValue;
}

export function Txt({ variant = 'body', emphasis, color, style, ...rest }: TxtProps) {
  const { colors } = useTheme();
  return (
    <Text
      dynamicTypeRamp={Platform.OS === 'ios' ? variant : undefined}
      style={[font(variant, emphasis), { color: color ?? colors.text }, style]}
      {...rest}
    />
  );
}
