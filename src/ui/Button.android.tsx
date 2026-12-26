// A button on Android (DESIGN.md, "Native first"): Material 3's own filled, tonal and text
// buttons from Jetpack Compose, in the user's Material You colours.
import {
  Button as FilledButton,
  FilledTonalButton,
  Host,
  Text,
  TextButton,
  useMaterialColors,
} from '@expo/ui/jetpack-compose';
import { fillMaxWidth } from '@expo/ui/jetpack-compose/modifiers';

import type { ButtonProps } from './Button.types';
import { useTheme } from './theme';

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
  const { scheme } = useTheme();
  const shown = onCamera ? 'dark' : (forced ?? scheme);
  const m = useMaterialColors({ colorScheme: shown });
  const Kind =
    variant === 'filled' ? FilledButton : variant === 'plain' ? TextButton : FilledTonalButton;
  const colors = !destructive
    ? undefined
    : variant === 'filled'
      ? { containerColor: m.error, contentColor: m.onError }
      : { contentColor: m.error };
  return (
    <Host
      matchContents={fill ? { vertical: true } : true}
      colorScheme={shown}
      style={[fill && { alignSelf: 'stretch' }, style]}
    >
      <Kind
        onClick={onPress}
        enabled={!disabled}
        colors={colors}
        modifiers={fill ? [fillMaxWidth()] : undefined}
      >
        <Text style={{ textAlign: 'center' }}>{label}</Text>
      </Kind>
    </Host>
  );
}
