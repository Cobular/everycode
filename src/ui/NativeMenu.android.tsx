// A pull-down menu on its trigger, on Android: Material 3's dropdown menu from Jetpack Compose.
// @expo/ui's own MenuView puts the trigger inside a Compose host, which squeezed a row to its
// content and hid the button from TalkBack. Here the trigger stays an ordinary view that opens
// the menu, and the host only anchors the menu, at the trigger's end. A long list opens as a dialog instead.
import {
  Box,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuPopup,
  Icon,
  SelectableDropdownMenuItem,
  Spacer,
  Text,
} from '@expo/ui/jetpack-compose';
import { height as heightModifier, size, verticalScroll } from '@expo/ui/jetpack-compose/modifiers';
import { Fragment, type ReactNode, useState } from 'react';
import { Keyboard, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';

import { ChoiceDialog } from './ChoiceDialog.android';
import { MaterialHost } from './MaterialHost.android';
import type { MenuItem } from './Menu';
import { spacing, useTheme } from './theme';
import { useToolbarIcons } from './toolbarIcon.android';

/** The most items a menu holds. Material's menus are for short lists. */
const MENU_MAX = 10;
/** Material's gap between a menu's groups. */
const GROUP_GAP = 2;

function toGroups(items: readonly MenuItem[]): MenuItem[][] {
  const groups: MenuItem[][] = [];
  for (const item of items) {
    if (item.separated || groups.length === 0) groups.push([]);
    groups[groups.length - 1]!.push(item);
  }
  return groups;
}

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

  const groups = toGroups(items);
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
          <Box>
            <Spacer modifiers={[size(1, 1)]} />
            <DropdownMenuPopup
              expanded={expanded}
              onDismissRequest={() => setExpanded(false)}
              // Otherwise a menu near the bottom of an edge-to-edge screen comes off its anchor.
              properties={{ clippingEnabled: false }}
              modifiers={[verticalScroll()]}
            >
              {groups.map((group, g) => (
                <Fragment key={g}>
                  {g > 0 ? <Spacer modifiers={[heightModifier(GROUP_GAP)]} /> : null}
                  <DropdownMenuGroup shapes={{ index: g, count: groups.length }}>
                    {group.map((item, i) => {
                      const shape = { index: i, count: group.length };
                      return item.checked === undefined ? (
                        <DropdownMenuItem
                          key={i}
                          shape={shape}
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
                        <SelectableDropdownMenuItem
                          key={i}
                          shapes={shape}
                          selected={item.checked}
                          onClick={() => pick(item)}
                        >
                          <SelectableDropdownMenuItem.Text>
                            <Text>{item.label}</Text>
                          </SelectableDropdownMenuItem.Text>
                          <SelectableDropdownMenuItem.SelectedLeadingIcon>
                            {icons.check ? <Icon source={icons.check} size={20} /> : null}
                          </SelectableDropdownMenuItem.SelectedLeadingIcon>
                        </SelectableDropdownMenuItem>
                      );
                    })}
                  </DropdownMenuGroup>
                </Fragment>
              ))}
            </DropdownMenuPopup>
          </Box>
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
