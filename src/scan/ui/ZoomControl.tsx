// Zoom on Scan (DESIGN.md, "Scan"): a button for each lens, with the live value on the one in use.
// Touch and hold, or drag sideways, and a fine scale opens above the buttons, clear of the finger.
// Each platform's own direction: on iOS and web the scale slides under a fixed mark, so dragging
// left zooms in; on Android the mark follows the finger, so dragging right does.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  GestureDetector,
  useLongPressGesture,
  usePanGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedReaction, useAnimatedStyle } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { GlassSurface } from '@/ui/GlassButton';
import { font } from '@/ui/theme';

import { hapticSegment } from '../haptics';
import type { ZoomHandle } from '../useZoom';
import {
  activeStop,
  scaleTicks,
  spokenZoom,
  toOctaves,
  toTenths,
  zoomLabel,
  type ZoomRange,
} from '../zoom';

const ANDROID = Platform.OS === 'android';
/** The control's height, and each button's touch target: 44 pt on iOS, 48 dp on Android. */
export const CONTROL_SIZE = ANDROID ? 48 : 44;
const PILL = ANDROID ? 40 : 36;

/** iOS and web: how far the scale slides for each doubling. */
const SLIDE_PER_OCTAVE = 84;
/** Android: the scale's ends, inside its surface. */
const SCALE_INSET = 24;
/** The scale stays this long after the finger lifts, so the value can be read. */
const LINGER_MS = 600;
/** Text grows with the user's setting up to this; past it the buttons leave the screen. */
const MAX_TEXT_SCALE = 1.6;

const DECIMAL = (1.1).toLocaleString().replace(/\d/g, '').charAt(0) || '.';

export function ZoomControl({ zoom }: { zoom: ZoomHandle }) {
  const { shown, octaves, range, stops, moveBy, rampTo, step } = zoom;
  // Tenths, as shown: this small control renders when the label changes, not on every frame. A
  // tapped button has its value at once, while the camera glides there.
  const [tenths, setTenths] = useState(() => toTenths(shown.get()));
  useAnimatedReaction(
    () => toTenths(shown.get()),
    (now, before) => {
      if (now !== before) scheduleOnRN(setTenths, now);
    }
  );

  const [scaleOpen, setScaleOpen] = useState(false);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openScale = () => {
    if (closing.current) clearTimeout(closing.current);
    setScaleOpen(true);
  };
  const closeScale = () => {
    if (closing.current) clearTimeout(closing.current);
    closing.current = setTimeout(() => setScaleOpen(false), LINGER_MS);
  };
  useEffect(
    () => () => {
      if (closing.current) clearTimeout(closing.current);
    },
    []
  );

  /** Points of drag for each octave: the finger and the scale (or its mark) move as one. */
  const [width, setWidth] = useState(0);
  const spacing =
    ANDROID && range && width > 0
      ? (width - 2 * SCALE_INSET) / (toOctaves(range.max) - toOctaves(range.min))
      : SLIDE_PER_OCTAVE;
  const drag = usePanGesture({
    activeOffsetX: [-8, 8],
    onActivate: () => {
      scheduleOnRN(openScale);
    },
    onUpdate: (e) => {
      const by = e.changeX / spacing;
      moveBy(ANDROID ? by : -by);
    },
    onDeactivate: () => {
      scheduleOnRN(closeScale);
    },
  });
  const hold = useLongPressGesture({
    minDuration: 300,
    maxDistance: 10000,
    onActivate: () => {
      scheduleOnRN(openScale);
    },
    onDeactivate: () => {
      scheduleOnRN(closeScale);
    },
  });
  const gesture = useSimultaneousGestures(drag, hold);

  if (!range || stops.length < 2) return null;
  const active = activeStop(stops, tenths);

  return (
    <>
      <GestureDetector gesture={gesture}>
        <View
          // One adjustable control to a screen reader, with each lens as an action. On web the
          // buttons stay separate, for the keyboard.
          {...(Platform.OS !== 'web' && {
            accessible: true,
            accessibilityRole: 'adjustable' as const,
            accessibilityLabel: 'Zoom',
            accessibilityValue: { text: spokenZoom(tenths, DECIMAL) },
            accessibilityActions: [
              { name: 'increment', label: 'Zoom in' },
              { name: 'decrement', label: 'Zoom out' },
              ...stops.map((z) => ({
                name: `stop-${z}`,
                label: `Zoom to ${spokenZoom(toTenths(z), DECIMAL)}`,
              })),
            ],
            onAccessibilityAction: (e: { nativeEvent: { actionName: string } }) => {
              const { actionName } = e.nativeEvent;
              if (actionName === 'increment') step(1);
              else if (actionName === 'decrement') step(-1);
              else {
                const stop = stops.find((z) => `stop-${z}` === actionName);
                if (stop !== undefined) rampTo(stop);
              }
            },
          })}
        >
          {/* TalkBack would otherwise stop on every button inside the one control. */}
          <View importantForAccessibility={ANDROID ? 'no-hide-descendants' : 'auto'}>
            <GlassSurface style={styles.bar}>
              {stops.map((z, i) => {
                const on = i === active;
                return (
                  <Pressable
                    key={z}
                    accessibilityRole="button"
                    accessibilityLabel={`Zoom ${zoomLabel(toTenths(z), DECIMAL)}×`}
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      if (toTenths(z) !== tenths) hapticSegment();
                      rampTo(z);
                    }}
                    style={({ pressed }) => [styles.stop, pressed && styles.pressed]}
                  >
                    <View style={styles.pill}>
                      {/* Shown by opacity: Android squares off a background that is added later. */}
                      <View style={[styles.pillOn, !on && styles.pillOff]} />
                      <Text
                        maxFontSizeMultiplier={MAX_TEXT_SCALE}
                        numberOfLines={1}
                        style={[styles.text, on && styles.textOn]}
                      >
                        {on ? `${zoomLabel(tenths, DECIMAL)}×` : zoomLabel(toTenths(z), DECIMAL)}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </GlassSurface>
          </View>
        </View>
      </GestureDetector>
      {/* Measured before the scale opens, so it never opens empty. */}
      <View
        pointerEvents="none"
        style={styles.scale}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      />
      {scaleOpen && width > 0 && (
        <ZoomScale
          octaves={octaves}
          range={range}
          stops={stops}
          label={`${zoomLabel(tenths, DECIMAL)}×`}
          width={width}
          spacing={spacing}
        />
      )}
    </>
  );
}

/** The fine scale: marks on a doubling scale, the live value, and a mark for where zoom is. */
function ZoomScale({
  octaves,
  range,
  stops,
  label,
  width,
  spacing,
}: {
  octaves: ZoomHandle['octaves'];
  range: ZoomRange;
  stops: number[];
  label: string;
  width: number;
  /** Points for each octave. */
  spacing: number;
}) {
  const low = toOctaves(range.min);
  const marks = useAnimatedStyle(() => ({
    transform: [
      { translateX: ANDROID ? SCALE_INSET : width / 2 - (octaves.get() - low) * spacing },
    ],
  }));
  const pointer = useAnimatedStyle(() => ({
    transform: [
      { translateX: ANDROID ? SCALE_INSET + (octaves.get() - low) * spacing : width / 2 },
    ],
  }));
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.scale}
    >
      <GlassSurface style={styles.scaleSurface}>
        <Text maxFontSizeMultiplier={MAX_TEXT_SCALE} style={[styles.scaleLabel, styles.textOn]}>
          {label}
        </Text>
        <Animated.View style={[styles.marks, marks]}>
          {scaleTicks(range, stops).map(({ zoom: z, major }) => (
            <View
              key={z}
              style={[
                styles.mark,
                major && styles.markMajor,
                { left: (toOctaves(z) - low) * spacing - 1 },
              ]}
            />
          ))}
        </Animated.View>
        <Animated.View style={[styles.marks, pointer]}>
          <View style={styles.pointer} />
        </Animated.View>
      </GlassSurface>
    </View>
  );
}

const ACTIVE = '#FFD60A';

const styles = StyleSheet.create({
  bar: { height: CONTROL_SIZE, borderRadius: CONTROL_SIZE / 2, paddingHorizontal: 4 },
  stop: {
    minWidth: PILL + 4,
    height: CONTROL_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  pill: {
    minWidth: PILL,
    height: PILL,
    borderRadius: PILL / 2,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillOn: {
    ...StyleSheet.absoluteFill,
    borderRadius: PILL / 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  pillOff: { opacity: 0 },
  text: { ...font('footnote', 'emphasized'), color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  textOn: { color: ACTIVE },
  scale: { position: 'absolute', left: 6, right: 6, bottom: CONTROL_SIZE + 10 },
  scaleSurface: { height: 64, borderRadius: 24, width: '100%' },
  scaleLabel: {
    ...font('subheadline', 'emphasized'),
    position: 'absolute',
    top: 6,
    left: 0,
    right: 0,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  marks: { position: 'absolute', left: 0, bottom: 10, width: 1, height: 20 },
  mark: {
    position: 'absolute',
    bottom: 0,
    width: 2,
    height: 9,
    borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
  markMajor: { height: 15, backgroundColor: '#FFFFFF' },
  pointer: {
    position: 'absolute',
    bottom: -2,
    left: -1.5,
    width: 3,
    height: 23,
    borderRadius: 1.5,
    backgroundColor: ACTIVE,
  },
});
