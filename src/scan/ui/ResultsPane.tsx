// The results side of Scan's split view (DESIGN.md, "Scan" › Split view): the code just read,
// the numbered list or the batch, then Recent. It follows the theme, and it scrolls.
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyboardScrollView } from '@/ui/KeyboardScrollView';
import { spacing, useTheme } from '@/ui/theme';

import { SurfaceContext } from './ResultCard';

export function ResultsPane({
  half,
  children,
  recent,
}: {
  /** An unfolded phone: half the window, up to the fold. The wide layout gives it less. */
  half: boolean;
  /** What was read, if anything. */
  children: ReactNode;
  recent: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[half ? styles.half : styles.side, { backgroundColor: colors.background }]}>
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="never"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          paddingTop: Math.max(insets.top + 20, 24),
          paddingBottom: Math.max(insets.bottom, 20),
          // Up to the rail, which keeps its own distance: the rows' margin is part of it.
          paddingRight: Math.max(insets.right - spacing.screenMargin, 0),
        }}
      >
        <SurfaceContext value="pane">{children}</SurfaceContext>
        {recent}
      </KeyboardScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  half: { width: '50%' },
  side: { width: '38.5%', minWidth: 360, maxWidth: 440 },
});
