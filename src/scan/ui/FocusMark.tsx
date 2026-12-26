// Where a tap focused (DESIGN.md, "Scan"): a yellow square on iOS, a white circle on Android. It
// closes in on the point, waits for the camera, then fades. Under Reduce Motion it only appears
// and goes.
import { useEffect } from 'react';
import { Platform, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

const ANDROID = Platform.OS === 'android';
const SIZE = ANDROID ? 64 : 76;

export interface FocusPoint {
  /** New for each tap. */
  id: number;
  x: number;
  y: number;
  /** The camera has focused, or given up. */
  settled: boolean;
}

/** Render with `key={point.id}`: each tap gets a mark of its own. */
export function FocusMark({ point }: { point: FocusPoint }) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(reduceMotion ? 1 : 1.4);
  const opacity = useSharedValue(1);
  useEffect(() => {
    scale.set(withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }));
  }, [scale]);
  useEffect(() => {
    if (point.settled) opacity.set(withTiming(0, { duration: 300 }));
  }, [point.settled, opacity]);
  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: scale.get() }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      testID="focus-mark"
      style={[styles.mark, { left: point.x - SIZE / 2, top: point.y - SIZE / 2 }, style]}
    />
  );
}

const styles = StyleSheet.create({
  mark: {
    position: 'absolute',
    width: SIZE,
    height: SIZE,
    // Codes are mostly on white paper, where neither colour shows without a dark edge.
    boxShadow: '0 0 3px rgba(0,0,0,0.55), inset 0 0 3px rgba(0,0,0,0.55)',
    ...Platform.select({
      android: { borderRadius: SIZE / 2, borderWidth: 2, borderColor: '#FFFFFF' },
      default: { borderRadius: 2, borderWidth: 1.5, borderColor: '#FFD60A' },
    }),
  },
});
