// Dev-only entry point for the web zxing test sheet. The web has no Expo dev menu, so a
// small "zxing" button in the corner opens it. Development only.
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/ui/theme';

import ZxingTestScreen from './ZxingTestScreen';

export default function ZxingDevSheet() {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  if (!__DEV__) return null;
  return (
    <>
      <Pressable
        testID="dev-zxing-open"
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={[styles.fab, { backgroundColor: colors.accent }]}
      >
        <Text style={styles.fabText}>zxing</Text>
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <Pressable testID="dev-zxing-close" onPress={() => setOpen(false)} style={styles.close}>
            <Text style={{ color: colors.accentText }}>Close</Text>
          </Pressable>
          {open && <ZxingTestScreen />}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 12,
    bottom: 72,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    opacity: 0.85,
  },
  fabText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  close: { alignSelf: 'flex-end', padding: 16 },
});
