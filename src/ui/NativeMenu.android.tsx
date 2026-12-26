// A pull-down menu on its trigger, on Android: Material 3's dropdown menu from Jetpack Compose.
// @expo/ui's own MenuView puts the trigger inside a Compose host, which squeezed a row to its
// content and hid the button from TalkBack. Here the trigger stays an ordinary view that opens
// the menu, and the host only anchors the menu, at the trigger's end. A long list opens as a dialog instead.
import {
  DropdownMenu,
  DropdownMenuItem,
  HorizontalDivider,
  Icon,
  SelectableDropdownMenuItem,
  Spacer,
  Text,
} from '@expo/ui/jetpack-compose';
import { size } from '@expo/ui/jetpack-compose/modifiers';
import { Fragment, type ReactNode, useState } from 'react';
import { Keyboard, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';

import { ChoiceDialog } from './ChoiceDialog.android';
import { MaterialHost } from './MaterialHost.android';
import type { MenuItem } from './Menu';
import { spacing, useTheme } from './theme';
import { useToolbarIcons } from './toolbarIcon.android';

/** The most items a menu holds. Material's menus are for short lists. */
const MENU_MAX = 10;

export function NativeMenu({
  items,
  title = '',
  light = false,
  style,
  children,
}: {
  items: readonly MenuItem[];
  /** What a row picks. Only a long list's dialog shows it: Material's menus have no title. */
  title?: string;
  /** Always light (Show code, which is white in every theme). */
  light?: boolean;
  style?: StyleProp<ViewStyle>;
  /** The trigger, which calls `open` when pressed. */
  children: (open?: () => void) => ReactNode;
}) {
  const { scheme, colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const icons = useToolbarIcons({ check: 'checkmark' }, colors.secondaryText);

  const open = () => {
    Keyboard.dismiss();
    setExpanded(true);
  };
  const pick = (item: MenuItem) => {
    setExpanded(false);
    item.onPress();
  };

  if (items.length > MENU_MAX) {
    return (
      <View style={style}>
        {children(open)}
        {expanded ? (
          <ChoiceDialog
            title={title}
            items={items}
            onPick={pick}
            onDismiss={() => setExpanded(false)}
          />
        ) : null}
      </View>
    );
  }
  return (
    <View style={style}>
      {children(open)}
      <View style={[styles.anchor, title ? styles.inRow : null]} pointerEvents="none">
        <MaterialHost colorScheme={light ? 'light' : scheme} style={styles.fill}>
          <DropdownMenu expanded={expanded} onDismissRequest={() => setExpanded(false)}>
            <DropdownMenu.Trigger>
              <Spacer modifiers={[size(1, 1)]} />
            </DropdownMenu.Trigger>
            <DropdownMenu.Items>
              {items.map((item, i) => (
                <Fragment key={i}>
                  {item.separated && i > 0 ? <HorizontalDivider /> : null}
                  {item.checked === undefined ? (
                    <DropdownMenuItem
                      elementColors={
                        item.destructive ? { textColor: colors.destructive } : undefined
                      }
                      onClick={() => pick(item)}
                    >
                      <DropdownMenuItem.Text>
                        <Text>{item.label}</Text>
                      </DropdownMenuItem.Text>
                    </DropdownMenuItem>
                  ) : (
                    <SelectableDropdownMenuItem selected={item.checked} onClick={() => pick(item)}>
                      <SelectableDropdownMenuItem.Text>
                        <Text>{item.label}</Text>
                      </SelectableDropdownMenuItem.Text>
                      <SelectableDropdownMenuItem.SelectedLeadingIcon>
                        {icons.check ? <Icon source={icons.check} size={20} /> : null}
                      </SelectableDropdownMenuItem.SelectedLeadingIcon>
                    </SelectableDropdownMenuItem>
                  )}
                </Fragment>
              ))}
            </DropdownMenu.Items>
          </DropdownMenu>
        </MaterialHost>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // At the trigger's bottom end: a menu that doesn't fit after its anchor lines up with its end.
  anchor: { position: 'absolute', right: 0, bottom: 0, width: 1, height: 1 },
  inRow: { right: spacing.rowPadding },
  fill: { width: 1, height: 1 },
});
