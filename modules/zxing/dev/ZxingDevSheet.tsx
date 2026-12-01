// Dev-only entry point for the zxing test sheet: adds "zxing test sheet" to the Expo dev
// menu and shows ZxingTestScreen in a modal. Development builds only.
import { registerDevMenuItems } from 'expo-dev-menu';
import { useEffect, useState } from 'react';
import { Modal } from 'react-native';

import ZxingTestScreen from './ZxingTestScreen';

export default function ZxingDevSheet() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!__DEV__) return;
    void registerDevMenuItems([
      { name: 'zxing test sheet', callback: () => setOpen(true), shouldCollapse: true },
    ]);
  }, []);

  if (!__DEV__) return null;
  return (
    <Modal
      visible={open}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => setOpen(false)}
    >
      {open && <ZxingTestScreen />}
    </Modal>
  );
}
