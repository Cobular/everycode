// The camera's zoom on Scan. One value on the UI thread drives the camera, the zoom buttons and
// the scale, so a pinch, a drag and a tapped button can take over from each other at any moment,
// and Scan itself does not render while zoom moves.
import {
  Easing,
  type SharedValue,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { hapticSegment } from './haptics';
import type { CameraInfo } from './types';
import {
  clamp,
  detentTick,
  fromOctaves,
  rampDuration,
  stepZoom,
  toOctaves,
  usableRange,
  type ZoomRange,
  zoomStops,
} from './zoom';

export interface ZoomHandle {
  /** The zoom now, in lens units (1 = the main lens). */
  value: Readonly<SharedValue<number>>;
  /** The same in octaves from 1×. */
  octaves: Readonly<SharedValue<number>>;
  /** What the camera can usefully do; null until it is known, or if it cannot zoom. */
  range: ZoomRange | null;
  /** The zoom buttons' values. */
  stops: number[];
  /** Worklet: moves with a finger, from wherever zoom is now, within the range. */
  moveBy(octaves: number): void;
  /** Ramps to a value (jumps under Reduce Motion). */
  rampTo(zoom: number): void;
  /** One screen-reader step in or out. */
  step(direction: 1 | -1): void;
}

export function useZoom(camera: CameraInfo['zoom']): ZoomHandle {
  const octaves = useSharedValue(0);
  const lastDetent = useSharedValue<number | null>(null);
  const value = useDerivedValue(() => fromOctaves(octaves.get()));

  const range = camera ? usableRange(camera) : null;
  const stops = camera && range ? zoomStops(range, camera.lenses) : [];
  const low = range ? toOctaves(range.min) : 0;
  const high = range ? toOctaves(range.max) : 0;
  const detents = range ? [...stops.map(toOctaves), high] : [];

  const moveBy = (delta: number) => {
    'worklet';
    const from = octaves.get();
    const to = clamp(from + delta, low, high);
    const { tick, last } = detentTick(from, to, detents, lastDetent.get());
    lastDetent.set(last);
    // Setting the value also stops a ramp that is still running.
    octaves.set(to);
    if (tick) scheduleOnRN(hapticSegment);
  };

  const rampTo = (zoom: number) => {
    const to = clamp(toOctaves(zoom), low, high);
    lastDetent.set(to);
    octaves.set(
      withTiming(to, {
        duration: rampDuration(octaves.get(), to),
        easing: Easing.inOut(Easing.quad),
      })
    );
  };

  const step = (direction: 1 | -1) => {
    if (range) rampTo(stepZoom(value.get(), direction, range));
  };

  return { value, octaves, range, stops, moveBy, rampTo, step };
}
