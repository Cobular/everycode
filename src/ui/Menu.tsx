// A small pull-down menu anchored under a top-bar button (Library's sort and export, Show
// code's menu). Drawn in React Native so it looks the same on iOS, Android and web.
import { type ComponentRef, type ReactNode, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Icon } from './Icon';
import { accent, font, useTheme } from './theme';

export interface MenuItem {
  label: string;
  onPress(): void;
  /** Shows a check mark (the current sort). */
  checked?: boolean;
  destructive?: boolean;
  /** Starts a new group: a thicker separator above this item. */
  separated?: boolean;
}

export function MenuButton({
  items,
  children,
  light = false,
}: {
  items: readonly MenuItem[];
  /** The trigger, e.g. a TopBarButton whose onPress is `open`. */
  children: (open: () => void) => ReactNode;
  /** Always light (Show code, which is white in every theme). */
  light?: boolean;
}) {
  const theme = useTheme();
  const scheme = light ? 'light' : theme.scheme;
  const colors = light ? { ...theme.colors, ...LIGHT } : theme.colors;
  const { width: windowWidth } = useWindowDimensions();
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [frame, setFrame] = useState<{ top: number; right: number } | null>(null);

  const open = () => {
    const el = anchor.current;
    if (!el) return;
    el.measureInWindow((x, y, w, h) => {
      setFrame({ top: y + h + 6, right: Math.max(8, windowWidth - (x + w)) });
    });
  };
  const close = () => setFrame(null);

  return (
    <View ref={anchor} collapsable={false}>
      {/* eslint-disable-next-line react-hooks/refs -- `open` reads the ref only when pressed. */}
      {children(open)}
      <Modal visible={frame !== null} transparent animationType="fade" onRequestClose={close}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Close menu"
        />
        {frame ? (
          <View
            accessibilityRole="menu"
            style={[
              styles.menu,
              {
                top: frame.top,
                right: frame.right,
                backgroundColor: scheme === 'dark' ? '#2C2C2E' : '#FFFFFF',
              },
            ]}
          >
            {items.map((item, i) => (
              <View key={item.label}>
                {i > 0 && (
                  <View
                    style={[
                      item.separated ? styles.groupSeparator : styles.separator,
                      { backgroundColor: item.separated ? colors.controlFill : colors.separator },
                    ]}
                  />
                )}
                <Pressable
                  accessibilityRole="menuitem"
                  accessibilityState={item.checked !== undefined ? { checked: item.checked } : {}}
                  onPress={() => {
                    close();
                    item.onPress();
                  }}
                  style={({ pressed }) => [
                    styles.item,
                    pressed && { backgroundColor: colors.controlFill },
                  ]}
                >
                  <View style={styles.check}>
                    {item.checked ? (
                      <Icon name="check" size={16} color={colors.accentText} weight={2.2} />
                    ) : null}
                  </View>
                  <Text
                    style={[
                      styles.label,
                      { color: item.destructive ? colors.destructive : colors.text },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const LIGHT = {
  text: '#000000',
  separator: '#E0E0E5',
  controlFill: '#EEEFF3',
  accentText: accent,
  destructive: '#D70015',
};

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    minWidth: 230,
    borderRadius: 14,
    overflow: 'hidden',
    boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
  },
  item: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 18,
  },
  check: { width: 38, alignItems: 'center' },
  label: font('body'),
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 38 },
  groupSeparator: { height: 7 },
});
