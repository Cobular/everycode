// The Settings sheet's own stack: Settings, then its sub-screens.
import { Stack, useRouter } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';

import { radii, useTheme } from '@/ui/theme';

function DoneButton() {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.back()}
      hitSlop={6}
      style={({ pressed }) => [
        styles.done,
        { backgroundColor: colors.accent, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={[styles.doneText, { color: colors.onAccent }]}>Done</Text>
    </Pressable>
  );
}

// Opening a sub-screen directly (Scan's format filter) still puts Settings underneath it.
export const unstable_settings = { initialRouteName: 'index' };

export default function SettingsLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.accentText,
        headerTitleStyle: { color: colors.text, fontSize: 17, fontWeight: '600' },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen
        name="index"
        options={{ title: 'Settings', headerRight: () => <DoneButton /> }}
      />
      <Stack.Screen name="formats" options={{ title: 'Formats to look for' }} />
      <Stack.Screen name="licences" options={{ title: 'Open-source licences' }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  done: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: radii.capsule,
    alignItems: 'center',
    justifyContent: 'center',
    // The web header puts its right item flush against the edge.
    marginRight: Platform.OS === 'web' ? 16 : 0,
  },
  doneText: { fontSize: 15, fontWeight: '600' },
});
