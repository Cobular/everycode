// Android: expo-router's Stack.Toolbar.Button draws nothing without an image icon, so header
// text buttons are Material buttons in the toolbar's Compose row. Material 3 puts a page's
// primary action (Save, Done) in the top app bar as a filled button; the rest are text buttons.
import { Button, Text, TextButton } from '@expo/ui/jetpack-compose';

import { useTheme, withAlpha } from './theme';
import type { ToolbarTextButtonProps } from './ToolbarTextButton';

export function ToolbarTextButton({
  children,
  onPress,
  disabled,
  variant,
  tintColor,
}: ToolbarTextButtonProps) {
  // Colours come from the app's palette, which is seeded from the accent before Android 12; the
  // header's Compose host would use Material's baseline there. Disabled is Material's on-surface
  // at 38%, and 12% for a filled button's container.
  const { colors } = useTheme();
  const disabledContentColor = withAlpha(colors.text, 0.38);
  const label = <Text style={{ typography: 'labelLarge' }}>{children}</Text>;
  return variant === 'done' ? (
    <Button
      onClick={onPress}
      enabled={!disabled}
      colors={{
        containerColor: tintColor ?? colors.accent,
        contentColor: colors.onAccent,
        disabledContainerColor: withAlpha(colors.text, 0.12),
        disabledContentColor,
      }}
    >
      {label}
    </Button>
  ) : (
    <TextButton
      onClick={onPress}
      enabled={!disabled}
      colors={{ contentColor: tintColor ?? colors.accentText, disabledContentColor }}
    >
      {label}
    </TextButton>
  );
}
