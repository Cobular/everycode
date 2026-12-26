// One of a long list, on Android: Material 3's dialog with a scrolling list of radio buttons, open
// at the current choice. A dropdown menu composes every item before it shows (the 41 QR sizes held
// the app still for seconds) and opens at its top. Jetpack Compose's lazy list, as @expo/ui has
// it, can't start at an item either, so this one is a React Native list.
import { useMemo } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from './Button';
import { MaterialSymbol } from './MaterialSymbol';
import type { MenuItem } from './Menu';
import { font, rowPressFeedback, typography, useTheme } from './theme';

const ROW = 48;

export function ChoiceDialog({
  title,
  items,
  onPick,
  onDismiss,
}: {
  title: string;
  items: readonly MenuItem[];
  onPick(item: MenuItem): void;
  onDismiss(): void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const press = rowPressFeedback(colors);
  // Every row is one line, so the list can open anywhere without measuring the rows before.
  const row = Math.max(ROW, Math.ceil(28 * fontScale) + 12);
  const chosen = items.findIndex((i) => i.checked);
  const listHeight = Math.min(
    items.length * row,
    Math.max(row * 2, Math.min(row * 8.5, height - insets.top - insets.bottom - 220 * fontScale))
  );
  // The current choice in the middle of the list, as far as the list's ends allow.
  const offset = useMemo(
    () =>
      Math.max(0, Math.min(chosen * row - (listHeight - row) / 2, items.length * row - listHeight)),
    [chosen, row, listHeight, items.length]
  );

  return (
    <Modal
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onDismiss}
    >
      {/* Sized here: the modal's own first layout leaves out the navigation bar, so it would jump. */}
      <View style={[styles.scrim, { width, height }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onDismiss}
          accessible={false}
          importantForAccessibility="no"
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.dialog,
            // Material's dialogs are surface-container-high, which this colour is on Android.
            {
              width: Math.min(560, Math.max(280, width - 96)),
              backgroundColor: colors.searchField,
            },
          ]}
        >
          <Text
            accessibilityRole="header"
            style={[font('title2'), styles.title, { color: colors.text }]}
          >
            {title}
          </Text>
          <View style={[styles.divider, { backgroundColor: colors.separator }]} />
          <FlatList
            accessibilityRole="radiogroup"
            data={items}
            keyExtractor={(_, i) => `${i}`}
            style={{ height: listHeight, flexGrow: 0 }}
            contentOffset={{ x: 0, y: offset }}
            initialScrollIndex={Math.floor(offset / row)}
            getItemLayout={(_, index) => ({ length: row, offset: row * index, index })}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel={item.label}
                accessibilityState={{ checked: item.checked === true }}
                onPress={() => onPick(item)}
                {...press.ripple}
                style={[styles.row, { height: row }]}
              >
                <MaterialSymbol
                  name={item.checked ? 'radio_button_checked' : 'radio_button_unchecked'}
                  size={24}
                  color={item.checked ? colors.accentText : colors.secondaryText}
                />
                <Text
                  numberOfLines={1}
                  style={[typography.body, styles.label, { color: colors.text }]}
                >
                  {item.label}
                </Text>
              </Pressable>
            )}
          />
          <View style={[styles.divider, { backgroundColor: colors.separator }]} />
          <View style={[styles.actions, { height: 32 + Math.max(40, 20 * fontScale + 16) }]}>
            <Button label="Cancel" variant="plain" onPress={onDismiss} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.32)',
  },
  dialog: { borderRadius: 28, overflow: 'hidden' },
  title: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 16 },
  divider: { height: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 24 },
  label: { flex: 1 },
  // Its height is set, as the Compose button has none until it is measured.
  actions: { alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 24 },
});
