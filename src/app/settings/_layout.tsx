// Settings' own stack: Settings, then its sub-screens.
import { Stack, useRouter } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SheetTheme } from '@/ui/SheetTheme';
import { NATIVE_HEADER, useNativeHeaderOptions } from '@/ui/TabStack';
import { radii, typography, useTheme } from '@/ui/theme';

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
      <Text style={[typography.primaryButton, { color: colors.onAccent }]}>Done</Text>
    </Pressable>
  );
}

// Opening a sub-screen directly (Scan's format filter) still puts Settings underneath it.
export const unstable_settings = { initialRouteName: 'index' };

export default function SettingsLayout() {
  return (
    // The sheet's own safe area, as in the Editor.
    <SafeAreaProvider>
      <SheetTheme>
        <SettingsStack />
      </SheetTheme>
    </SafeAreaProvider>
  );
}

function SettingsStack() {
  const { colors } = useTheme();
  const header = useNativeHeaderOptions();
  return (
    <Stack
      screenOptions={{
        ...header,
        // iOS draws no bar of its own: the list scrolls under the glass buttons.
        headerStyle: Platform.OS === 'ios' ? undefined : { backgroundColor: colors.background },
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          title: 'Settings',
          // Web has no native toolbar, so it keeps its own Done button.
          headerRight: NATIVE_HEADER ? undefined : () => <DoneButton />,
        }}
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
});
