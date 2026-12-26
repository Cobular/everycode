import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';

/** Over the Editor and the other modals, which iOS presents above the app's root view. */
export function OverEverything({ children }: { children: ReactNode }) {
  return (
    <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {children}
      </View>
    </FullWindowOverlay>
  );
}
