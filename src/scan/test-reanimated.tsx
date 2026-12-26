// Stands in for Reanimated in this folder's tests: its own mock loads the native module under
// jest-expo. Values are plain, derived ones are read when asked for, and animations end at once.
import { useState } from 'react';
import { View } from 'react-native';

function sharedValue<T>(initial: T) {
  let value = initial;
  return {
    get: () => value,
    set: (next: T) => {
      value = next;
    },
  };
}

export const useSharedValue = <T,>(initial: T) => useState(() => sharedValue(initial))[0];
export const useDerivedValue = <T,>(get: () => T) => ({ get });
export const useAnimatedStyle = <T,>(style: () => T) => style();
export const useAnimatedReaction = () => {};
export const useReducedMotion = () => false;
export const withTiming = <T,>(to: T) => to;
export const cancelAnimation = () => {};
export const Easing = {
  out: (e: unknown) => e,
  inOut: (e: unknown) => e,
  cubic: null,
  quad: null,
};
export default { View };
