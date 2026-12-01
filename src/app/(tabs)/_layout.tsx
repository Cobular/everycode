import { usePathname } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useEffect, useRef } from 'react';

import { useTheme } from '@/ui/theme';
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
  return (
    <NativeTabs tintColor={colors.accentText}>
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
