import { Tabs, usePathname } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useEffect, useRef } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/ui/Icon';
import { scanTheme, useTheme } from '@/ui/theme';
import { useIsWide } from '@/wide/useIsWide';
import { WideShell } from '@/wide/WideShell';

export default function TabsLayout() {
  const { colors } = useTheme();
  const wide = useIsWide();
  // The tab showing when the window last went wide, so the shell opens the same section.
  const pathname = usePathname();
  const lastTab = useRef(pathname);
  useEffect(() => {
    if (!wide) lastTab.current = pathname;
  }, [wide, pathname]);
  // iPad landscape and browsers 1024 px and wider: three panes instead of tabs.
  // eslint-disable-next-line react-hooks/refs -- read once, as the shell mounts
  if (wide) return <WideShell initialPath={lastTab.current} />;
  if (Platform.OS === 'web') return <WebTabs scanning={pathname === '/'} />;
  return (
    <NativeTabs tintColor={colors.accentText} minimizeBehavior="onScrollDown">
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Scan</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="barcode.viewfinder" md="qr_code_scanner" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="library">
        <NativeTabs.Trigger.Label>Library</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'books.vertical', selected: 'books.vertical.fill' }}
          md="library_books"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="create">
        <NativeTabs.Trigger.Label>Create</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'plus.square', selected: 'plus.square.fill' }}
          md="add_box"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function tabIcon(name: IconName) {
  return function TabIcon({ color }: { color: unknown }) {
    return <Icon name={name} size={25} color={String(color)} weight={1.6} />;
  };
}

/**
 * Phone-width browsers: an iOS-style tab bar along the bottom, clear of the home indicator.
 * Expo Router's web NativeTabs floats a pill over the top of the content instead.
 */
function WebTabs({ scanning }: { scanning: boolean }) {
  const theme = useTheme();
  // Scan is dark in both modes, and so is its tab bar.
  const { colors } = scanning ? scanTheme : theme;
  return (
    <Tabs
      // Each tab measures its own insets, so the bottom inset stops at the tab bar.
      screenLayout={({ children }) => <SafeAreaProvider>{children}</SafeAreaProvider>}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accentText,
        tabBarInactiveTintColor: colors.secondaryText,
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: {
          backgroundColor: scanning ? '#000000' : colors.card,
          borderTopColor: colors.separator,
          borderTopWidth: StyleSheet.hairlineWidth,
        },
        tabBarLabelStyle: { fontSize: 10, lineHeight: 13, fontWeight: '500', flexShrink: 0 },
        sceneStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Scan', tabBarIcon: tabIcon('viewfinder') }} />
      <Tabs.Screen name="library" options={{ title: 'Library', tabBarIcon: tabIcon('books') }} />
      <Tabs.Screen
        name="create"
        options={{ title: 'Create', tabBarIcon: tabIcon('plus-square') }}
      />
    </Tabs>
  );
}
