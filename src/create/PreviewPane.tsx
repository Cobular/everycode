// The Editor's half with the code, beside the form (DESIGN.md, "Editor" › Side by side). The code
// is centred in what the header and the keyboard leave, so it stays in view while typing.
import { type ReactNode, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import type { EdgeInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

/** Kept clear above and below the code when the keyboard is up. */
const GAP = 12;

export interface PaneSize {
  width: number;
  height: number;
}

export function PreviewPane({
  insets,
  children,
}: {
  /** What covers this half: the header, the home indicator, and the side of the screen it is on. */
  insets: EdgeInsets;
  children(room: PaneSize): ReactNode;
}) {
  const window = useWindowDimensions();
  const [measured, setMeasured] = useState<PaneSize | null>(null);
  // Close enough for the first frame, until the pane is laid out.
  const room = measured ?? {
    width: window.width / 2 - insets.left - insets.right,
    height: window.height - insets.top - insets.bottom,
  };
  const keyboard = useReanimatedKeyboardAnimation();
  const roomHeight = room.height;
  const below = insets.bottom;
  const codeHeight = useSharedValue(0);
  const aboveKeyboard = useAnimatedStyle(() => {
    // The keyboard's height is negative: how far it moves up what is over it.
    const covered = Math.max(0, -keyboard.height.value - below);
    const free = roomHeight - covered - 2 * GAP;
    const scale = codeHeight.value > 0 ? Math.min(1, Math.max(0.3, free / codeHeight.value)) : 1;
    return { transform: [{ translateY: -covered / 2 }, { scale }] };
  });

  return (
    <View
      style={[
        styles.pane,
        {
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <View
        style={styles.centred}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setMeasured((m) => (m?.width === width && m.height === height ? m : { width, height }));
        }}
      >
        <Animated.View
          style={aboveKeyboard}
          onLayout={(e) => {
            codeHeight.value = e.nativeEvent.layout.height;
          }}
        >
          {children(room)}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pane: { flex: 1, minWidth: 0 },
  centred: { flex: 1, justifyContent: 'center' },
});
