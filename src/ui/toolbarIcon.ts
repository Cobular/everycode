// Icons for native header buttons and menus (Stack.Toolbar): an SF Symbol name on iOS. Android
// needs an image, so it has its own file (toolbarIcon.android.ts).
import type { SFSymbol } from 'expo-symbols';
import type { ImageSourcePropType } from 'react-native';

import { type IconName, SF } from './Icon';

export type ToolbarIcon = SFSymbol | ImageSourcePropType;

export function useToolbarIcons<K extends string>(
  names: Record<K, IconName>,
  _color: string
): Record<K, ToolbarIcon | undefined> {
  const out = {} as Record<K, ToolbarIcon | undefined>;
  for (const key of Object.keys(names) as K[]) out[key] = SF[names[key]];
  return out;
}
