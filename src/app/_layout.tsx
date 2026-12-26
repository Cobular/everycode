import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ComponentType } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { StoreProvider } from '@/data/StoreProvider';
import { LibraryLockProvider } from '@/lock/LibraryLock';
import { SettingsProvider } from '@/settings/SettingsProvider';
import '@/ui/deviceClock';
import { DialogHost } from '@/ui/DialogHost';
import { NATIVE_HEADER, useNativeHeaderOptions } from '@/ui/TabStack';
import { useTheme } from '@/ui/theme';
import { ThemeProvider } from '@/ui/ThemeProvider';
import { useIsWide } from '@/wide/useIsWide';

// Dev builds only: the zxing test sheet ("zxing test sheet" in the Expo dev menu; a corner
// button on web). Required lazily so production bundles leave out it and its fixture images.
const ZxingDevSheet: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('../../modules/zxing/dev/ZxingDevSheet') as { default: ComponentType }).default
  : null;

function RootStack() {
  const { scheme, colors } = useTheme();
  const header = useNativeHeaderOptions();
  // Scan is dark in both modes, so its status bar is always light.
  // Show code is white in both modes, so its status bar is always dark.
  const pathname = usePathname();
  // The wide layout keeps its light sidebar under the status bar, even while scanning.
  const wide = useIsWide();
  const onScan = pathname === '/' && !wide;
  const onShow = pathname.startsWith('/show/');
  return (
    <>
      <StatusBar style={onShow ? 'dark' : onScan || scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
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
        <Stack.Screen
          name="settings"
          // iOS: a page sheet. A formSheet sizes its first ScrollView to the whole sheet, ignoring
          // the nested stack's header, so the bottom of Settings could not be scrolled into view.
          options={
            Platform.OS === 'ios'
              ? { presentation: 'modal' }
              : {
                  presentation: 'formSheet',
                  sheetAllowedDetents: [1],
                  sheetGrabberVisible: true,
                  sheetCornerRadius: 34,
                }
          }
        />
        <Stack.Screen
          name="code/[id]"
          // The header is part of the screen from its first frame, not added once Detail renders.
          options={NATIVE_HEADER ? { ...header, headerShown: true, title: '' } : undefined}
        />
        <Stack.Screen name="editor" options={{ presentation: 'modal' }} />
        <Stack.Screen
          name="show/[id]"
          options={{
            presentation: 'fullScreenModal',
            contentStyle: { backgroundColor: '#FFFFFF' },
          }}
        />
      </Stack>
      <DialogHost />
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
