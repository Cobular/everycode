// A tab's own navigation stack with the native large-title header (DESIGN.md, "Native first"
// and "Layout and navigation"). iOS gets Liquid Glass and the scroll edge effect from the system;
// Android gets the Material top app bar. Web keeps each screen's own bar, since a phone-width
// browser has no native header.
import { type NativeStackNavigationOptions, Stack } from 'expo-router';
import { Platform } from 'react-native';

import { useTheme } from './theme';

export const NATIVE_HEADER = Platform.OS !== 'web';

/**
 * Options shared by every native header. Bar buttons take the label colour, as the system's own
 * apps do; iOS draws the bar's material (Liquid Glass and the scroll edge effect), and Android's
 * top app bar sits on the screen colour.
 */
export function useNativeHeaderOptions(): NativeStackNavigationOptions {
  const { colors } = useTheme();
  return {
    headerShadowVisible: false,
    headerTintColor: colors.text,
    headerTitleStyle: { color: colors.text },
    headerBackButtonDisplayMode: 'minimal',
    headerTransparent: Platform.OS === 'ios',
    headerStyle: Platform.OS === 'android' ? { backgroundColor: colors.background } : undefined,
  };
}

export function TabStack() {
  const { colors } = useTheme();
  const header = useNativeHeaderOptions();
  return (
    <Stack
      screenOptions={{
        ...header,
        headerShown: NATIVE_HEADER,
        headerLargeTitle: true,
        headerLargeTitleShadowVisible: false,
        headerLargeTitleStyle: { color: colors.text },
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
