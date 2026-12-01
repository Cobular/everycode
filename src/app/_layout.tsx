import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ComponentType } from 'react';

import { StoreProvider } from '@/data/StoreProvider';
import { LibraryLockProvider } from '@/lock/LibraryLock';
import { SettingsProvider } from '@/settings/SettingsProvider';
import { useTheme } from '@/ui/theme';

// Dev builds only: the zxing test sheet ("zxing test sheet" in the Expo dev menu; a corner
// button on web). Required lazily so production bundles leave out it and its fixture images.
const ZxingDevSheet: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('../../modules/zxing/dev/ZxingDevSheet') as { default: ComponentType }).default
  : null;

function RootStack() {
  const { scheme, colors } = useTheme();
  // Scan is dark in both modes, so its status bar is always light.
  const onScan = usePathname() === '/';
  return (
    <>
      <StatusBar style={onScan || scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="settings"
          options={{
            presentation: 'formSheet',
            sheetAllowedDetents: [1],
            sheetGrabberVisible: true,
            sheetCornerRadius: 34,
          }}
        />
        <Stack.Screen name="editor" options={{ presentation: 'modal' }} />
        <Stack.Screen
          name="code/[id]"
          options={{ headerShown: true, title: '', headerBackButtonDisplayMode: 'minimal' }}
        />
      </Stack>
      {ZxingDevSheet && <ZxingDevSheet />}
    </>
  );
}

export default function RootLayout() {
  return (
    <SettingsProvider>
      <StoreProvider>
        <LibraryLockProvider>
          <RootStack />
        </LibraryLockProvider>
      </StoreProvider>
    </SettingsProvider>
  );
}
