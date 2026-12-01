import { NativeTabs } from 'expo-router/native-tabs';
import { StatusBar } from 'expo-status-bar';

import { useTheme } from '@/ui/theme';

import ZxingDevSheet from '../../modules/zxing/dev/ZxingDevSheet';

export default function RootLayout() {
  const { colors } = useTheme();
  return (
    <>
      <StatusBar style="auto" />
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
      {/* Dev builds: "zxing test sheet" in the Expo dev menu. */}
      {__DEV__ && <ZxingDevSheet />}
    </>
  );
}
