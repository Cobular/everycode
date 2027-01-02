// The result sheet on iOS (DESIGN.md, "Scan" › Result sheet): a native SwiftUI sheet sized to its
// content. The camera keeps scanning behind it, and the frame stays tappable (to pick one of
// several codes). On iOS 26 it is the system's Liquid Glass and follows the theme; before that it
// is opaque white. Over a photo it is opaque: the black around the photo would turn light glass grey.
import { BottomSheet } from '@expo/ui/community/bottom-sheet';
import { ignoreSafeArea, presentationBackgroundInteraction } from '@expo/ui/swift-ui/modifiers';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { lightColors, useTheme } from '@/ui/theme';

import { SurfaceContext } from './ResultCard';

const GLASS = isLiquidGlassAvailable();

const MODIFIERS = [presentationBackgroundInteraction('enabled')];
// Upright, a folded iPhone Duo's side inset is its rail, which the sheet covers, so the content
// takes the sheet's full width. On its side the inset is the camera, which shows through the sheet.
const UPRIGHT_MODIFIERS = [
  ...MODIFIERS,
  ignoreSafeArea({ regions: 'container', edges: 'horizontal' }),
];

export function ResultSheet({
  open,
  onDismiss,
  onHeight,
  solid,
  children,
}: {
  open: boolean;
  /** The sheet finished closing: swiped away, or closed by `open` turning false. */
  onDismiss(): void;
  /** The content's height, so controls on the camera can sit above the sheet. */
  onHeight?(height: number): void;
  /** Opaque, for a sheet over black: its text would be lost on glass. */
  solid?: boolean;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const card = GLASS ? (solid ? colors.card : undefined) : lightColors.card;
  return (
    <BottomSheet
      index={open ? 0 : -1}
      enablePanDownToClose
      onClose={onDismiss}
      // iOS 26 draws the sheet in Liquid Glass; before it, an opaque white card.
      backgroundStyle={card ? { backgroundColor: card } : undefined}
      modifiers={height > width ? UPRIGHT_MODIFIERS : MODIFIERS}
    >
      <View onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)}>
        <SurfaceContext value="sheet">{children}</SurfaceContext>
      </View>
    </BottomSheet>
  );
}
