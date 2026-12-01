// A pull-down menu on its trigger (DESIGN.md, "Native first"): the system menu on iOS (SwiftUI)
// and Android (a Material 3 dropdown), and Menu.tsx's drawn menu on web.
import { MenuView, type MenuAction } from '@expo/ui/community/menu';
import type { ReactNode } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';

import { MenuButton, type MenuItem } from './Menu';
import { useTheme } from './theme';

/** Splits items into inline sections where an item starts a new group. */
function toActions(items: readonly MenuItem[]): MenuAction[] {
  const groups: MenuItem[][] = [];
  for (const item of items) {
    if (item.separated || groups.length === 0) groups.push([]);
    groups[groups.length - 1]!.push(item);
  }
  const action = (item: MenuItem, i: string): MenuAction => ({
    id: i,
    title: item.label,
    state: item.checked ? 'on' : 'off',
    attributes: item.destructive ? { destructive: true } : undefined,
  });
  if (groups.length === 1) return groups[0]!.map((item, i) => action(item, `${i}`));
  return groups.map((group, g) => ({
    id: `group-${g}`,
    title: '',
    displayInline: true,
    subactions: group.map((item, i) => action(item, `${g}.${i}`)),
  }));
}

function findItem(items: readonly MenuItem[], id: string): MenuItem | undefined {
  const groups: MenuItem[][] = [];
  for (const item of items) {
    if (item.separated || groups.length === 0) groups.push([]);
    groups[groups.length - 1]!.push(item);
  }
  const [g, i] = id.includes('.') ? id.split('.').map(Number) : [0, Number(id)];
  return groups[g ?? 0]?.[i ?? 0];
}

export function NativeMenu({
  items,
  title,
  light = false,
  style,
  children,
}: {
  items: readonly MenuItem[];
  /** iOS: a title at the top of the menu. */
  title?: string;
  /** Web: always draw the menu light (Show code). */
  light?: boolean;
  style?: StyleProp<ViewStyle>;
  /**
   * The trigger. On web it gets `open` to call when pressed; on iOS and Android the system
   * menu takes the tap, so `open` is undefined and the trigger should not handle presses.
   */
  children: (open?: () => void) => ReactNode;
}) {
  const { scheme } = useTheme();
  if (Platform.OS === 'web') {
    return (
      <MenuButton items={items} light={light}>
        {(open) => children(open)}
      </MenuButton>
    );
  }
  return (
    <MenuView
      title={title}
      actions={toActions(items)}
      colorScheme={light ? 'light' : scheme}
      onPressAction={({ nativeEvent }) => findItem(items, nativeEvent.event)?.onPress()}
      style={style}
    >
      {children(undefined)}
    </MenuView>
  );
}
