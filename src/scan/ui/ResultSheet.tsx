// The result sheet on Android (DESIGN.md, "Scan" › Result sheet): a Material 3 bottom sheet sized
// to its content. The camera keeps scanning behind it.
import { BottomSheet } from '@expo/ui/community/bottom-sheet';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { lightColors } from '@/ui/theme';

import { InSheetContext } from './ResultCard';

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
      backgroundStyle={{ backgroundColor: lightColors.card }}
    >
      <View onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)}>
        <InSheetContext value>{children}</InSheetContext>
      </View>
    </BottomSheet>
  );
}
