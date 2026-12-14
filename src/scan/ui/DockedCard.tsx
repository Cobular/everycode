// The result card on Android (DESIGN.md, "Scan" › Result card): docked above the tab bar, with
// the camera and its controls still in reach around it. It slides up when a code is read; pull it
// down and it leaves, for the pill that brings it back.
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** Pulled this far, or flicked this fast, the card goes. */
const PULL_DISTANCE = 56;
const FLICK_SPEED = 700;

export function DockedCard({
  canPullDown,
  onPullDown,
  children,
}: {
  /** A photo's card and a batch's tray stay put. */
  canPullDown: boolean;
  onPullDown(): void;
  children: ReactNode;
}) {
  const offset = useSharedValue(0);
  const pan = Gesture.Pan()
    .enabled(canPullDown)
    .activeOffsetY(10)
    .failOffsetY(-10)
    .onUpdate((e) => {
      offset.value = Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      if (offset.value > PULL_DISTANCE || e.velocityY > FLICK_SPEED) {
        offset.value = withTiming(offset.value + 240, { duration: 160 }, (finished) => {
          if (finished) scheduleOnRN(onPullDown);
        });
      } else {
        offset.value = withSpring(0, { damping: 22, stiffness: 260 });
      }
    });
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.value }],
    opacity: 1 - Math.min(1, offset.value / 300),
  }));
  return (
    <GestureDetector gesture={pan}>
      <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOutDown.duration(140)}>
        <Animated.View style={style}>
          {children}
          {canPullDown ? <View pointerEvents="none" style={styles.handle} /> : null}
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  handle: {
    position: 'absolute',
    top: 6,
    alignSelf: 'center',
    width: 32,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(60,60,67,0.3)',
  },
});
