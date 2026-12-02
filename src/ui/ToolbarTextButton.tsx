// A text button in the native header (Stack.Toolbar): Save, Select, Done. Android draws these
// itself, so it has its own file (ToolbarTextButton.android.tsx).
import { Stack } from 'expo-router';
import type { FC } from 'react';
import type { ColorValue } from 'react-native';

export interface ToolbarTextButtonProps {
  children: string;
  onPress(): void;
  disabled?: boolean;
  /** `done` is the screen's confirm action: Save, or Done. */
  variant?: 'plain' | 'done';
  tintColor?: ColorValue;
}

// Stack.Toolbar.Button itself, because iOS only turns children of that type into bar buttons.
export const ToolbarTextButton: FC<ToolbarTextButtonProps> = Stack.Toolbar.Button;
