import { Stack, usePathname, useRootNavigationState } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ComponentType } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { StoreProvider } from '@/data/StoreProvider';
import { LibraryLockProvider } from '@/lock/LibraryLock';
import { ShareHost } from '@/share/ShareHost';
import { settingsPresentation } from '@/settings/presentation';
import { SettingsProvider } from '@/settings/SettingsProvider';
import '@/ui/deviceClock';
import { DialogHost } from '@/ui/DialogHost';
import { NATIVE_HEADER, useNativeHeaderOptions } from '@/ui/TabStack';
import { EDITOR_IS_PAGE, SHEETS } from '@/ui/sheets';
import { statusBarScreen } from '@/ui/statusBarScreen';
import { useTheme } from '@/ui/theme';
import { ThemeProvider } from '@/ui/ThemeProvider';
import { useIsSplit } from '@/wide/useIsSplit';
import { useIsWide } from '@/wide/useIsWide';

// A link that opens the app on another screen (a share: src/app/+native-intent.tsx) has the tabs
// under it to go back to. The browser has its own Back.
export const unstable_settings = Platform.OS === 'web' ? {} : { anchor: '(tabs)' };

// Dev builds only: the zxing test sheet ("zxing test sheet" in the Expo dev menu; a corner
// button on web). Required lazily so production bundles leave out it and its fixture images.
const ZxingDevSheet: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('../../modules/zxing/dev/ZxingDevSheet') as { default: ComponentType }).default
  : null;

function RootStack() {
  const { scheme, colors } = useTheme();
  const header = useNativeHeaderOptions();
  // Scan's camera is dark in both modes, so its status bar is always light.
  // Show code is white in both modes, so its status bar is always dark.
  const pathname = usePathname();
  const screen =
    statusBarScreen(useRootNavigationState(), Platform.OS, SHEETS) ??
    (pathname === '/' ? 'index' : null);
  // The wide layout keeps its light sidebar under the status bar, even while scanning.
  const wide = useIsWide();
  // On an unfolded phone the clock is over Scan's results, or above its camera: both follow the theme.
  const split = useIsSplit();
  const onScan = ((screen === 'index' && !wide) || screen === 'shared') && !split;
  const onShow = screen === 'show/[id]';
  const statusBar = onShow ? 'dark' : onScan || scheme === 'dark' ? 'light' : 'dark';
  return (
    <>
      <StatusBar style={statusBar} />
      <Stack
        screenOptions={{
          headerShown: false,
          // StatusBar has no say on iOS outside dev builds: the system asks the native screens.
          statusBarStyle: Platform.OS === 'ios' ? statusBar : undefined,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen
          name="(tabs)"
          // The tabs never show this stack's header, but on iOS a SwiftUI sheet (Scan's result
          // sheet, @expo/ui) can un-hide it, and its title would default to the route name,
          // "(tabs)". An empty title keeps that bar blank.
          options={Platform.OS === 'ios' ? { title: '' } : undefined}
        />
        <Stack.Screen name="settings" options={settingsPresentation(Platform.OS)} />
        <Stack.Screen
          name="code/[id]"
          // The header is part of the screen from its first frame, not added once Detail renders.
          options={NATIVE_HEADER ? { ...header, headerShown: true, title: '' } : undefined}
        />
        <Stack.Screen name="editor" options={{ presentation: EDITOR_IS_PAGE ? 'card' : 'modal' }} />
        {/* No swipe back: Scan's sheet would be left behind it. Close and swiping the sheet away go back. */}
        <Stack.Screen name="shared" options={{ gestureEnabled: false }} />
        <Stack.Screen
          name="show/[id]"
          options={{
            presentation: 'fullScreenModal',
            contentStyle: { backgroundColor: '#FFFFFF' },
          }}
        />
      </Stack>
      <DialogHost />
      <ShareHost />
      {ZxingDevSheet && <ZxingDevSheet />}
    </>
  );
}

export default function RootLayout() {
  const app = (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* Native keyboard tracking for the screens with text fields (KeyboardScrollView). */}
      <KeyboardProvider>
        <SettingsProvider>
          <ThemeProvider>
            <StoreProvider>
              <LibraryLockProvider>
                <RootStack />
              </LibraryLockProvider>
            </StoreProvider>
          </ThemeProvider>
        </SettingsProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
  // Expo Router's own provider reports zero insets on web, which put content under the notch
  // and the home indicator; this one reads them from env(safe-area-inset-*).
  return Platform.OS === 'web' ? <SafeAreaProvider>{app}</SafeAreaProvider> : app;
}
