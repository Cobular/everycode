// The result sheet on iOS (DESIGN.md, "Scan" › Result sheet): a native SwiftUI sheet sized to its
// content. The camera keeps scanning behind it, and the frame stays tappable (to pick one of
// several codes). On iOS 26 it is the system's Liquid Glass and follows the theme; before that it
// is opaque white.
import { BottomSheet } from '@expo/ui/community/bottom-sheet';
import { presentationBackgroundInteraction } from '@expo/ui/swift-ui/modifiers';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { lightColors } from '@/ui/theme';

import { InSheetContext } from './ResultCard';

const GLASS = isLiquidGlassAvailable();

const MODIFIERS = [presentationBackgroundInteraction('enabled')];

export function ResultSheet({
  open,
  onDismiss,
  onHeight,
  children,
}: {
  open: boolean;
  /** The sheet finished closing: swiped away, or closed by `open` turning false. */
  onDismiss(): void;
  /** The content's height, so controls on the camera can sit above the sheet. */
  onHeight?(height: number): void;
  children: ReactNode;
}) {
  return (
    <BottomSheet
      index={open ? 0 : -1}
      enablePanDownToClose
      onClose={onDismiss}
      // iOS 26 draws the sheet in Liquid Glass; before it, an opaque white card.
      backgroundStyle={GLASS ? undefined : { backgroundColor: lightColors.card }}
      modifiers={MODIFIERS}
    >
      <View onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)}>
        <InSheetContext value>{children}</InSheetContext>
      </View>
    </BottomSheet>
  );
}
