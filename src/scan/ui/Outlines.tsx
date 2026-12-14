// Outlines over the camera or a photo: a rounded outline around every code with a
// `<format> · <type>` chip above it, or a number when several codes are listed on the card.
//
// The reader reports a code's corners a few times a second, never in quite the same place, and
// not always starting from the same corner. Each outline eases toward the latest reading on
// every display frame, on the UI thread, so it follows the code instead of jumping; readings are
// matched corner to corner first, and ones that barely moved are ignored, so it does not twist or
// shimmer. It fades in when its code is first read.
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnUI } from 'react-native-worklets';

import { accent, font } from '@/ui/theme';

import { type Corners, expandCorners } from '../geometry';

export interface OutlineItem {
  /** Unique among the outlines, even for two copies of one code. */
  id: string;
  corners: Corners;
  /** `<format> · <type>`. */
  label: string;
  /** Shown instead of the chip when several codes are listed. */
  number: number | null;
  selected: boolean;
}

const MARGIN = 10;
/** How round the outline's corners are. */
const RADIUS = 9;
/** How quickly an outline closes on a new reading: it covers about two thirds of the way in this time. */
const FOLLOW_MS = 80;
/** A reading whose corners all moved less than this is the same place, read again. */
const STILL = 2.5;
const FADE_MS = 140;
/** The chip's row is this wide and centred on the code, so the chip centres whatever its text. */
const CHIP_ROW = 400;

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Corners as x0, y0 … x3, y3. */
type Quad = number[];

const flatten = (corners: Corners): Quad => corners.flatMap((p) => [p.x, p.y]);

/**
 * `next` with its corners in the order that lies nearest `current`: the reader may start from
 * another corner, or go round the other way, from one reading to the next.
 */
function matchCorners(current: Quad, next: Quad): Quad {
  'worklet';
  let best = next;
  let bestCost = Infinity;
  for (let turn = 0; turn < 8; turn++) {
    const candidate: Quad = [];
    for (let i = 0; i < 4; i++) {
      const from = turn < 4 ? (i + turn) % 4 : (turn - i + 4) % 4;
      candidate.push(next[from * 2] ?? 0, next[from * 2 + 1] ?? 0);
    }
    let cost = 0;
    for (let i = 0; i < 8; i++) cost += ((candidate[i] ?? 0) - (current[i] ?? 0)) ** 2;
    if (cost < bestCost) {
      bestCost = cost;
      best = candidate;
    }
  }
  return best;
}

/** The quadrilateral as a closed path with rounded corners. */
function roundedPath(q: Quad): string {
  'worklet';
  let d = '';
  for (let i = 0; i < 4; i++) {
    const x = q[i * 2] ?? 0;
    const y = q[i * 2 + 1] ?? 0;
    const px = q[((i + 3) % 4) * 2] ?? 0;
    const py = q[((i + 3) % 4) * 2 + 1] ?? 0;
    const nx = q[((i + 1) % 4) * 2] ?? 0;
    const ny = q[((i + 1) % 4) * 2 + 1] ?? 0;
    const before = Math.hypot(px - x, py - y) || 1;
    const after = Math.hypot(nx - x, ny - y) || 1;
    const r1 = Math.min(RADIUS, before / 2);
    const r2 = Math.min(RADIUS, after / 2);
    const ax = x + ((px - x) / before) * r1;
    const ay = y + ((py - y) / before) * r1;
    const bx = x + ((nx - x) / after) * r2;
    const by = y + ((ny - y) / after) * r2;
    d += `${i === 0 ? 'M' : 'L'}${ax.toFixed(1)} ${ay.toFixed(1)}Q${x.toFixed(1)} ${y.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
  }
  return `${d}Z`;
}

interface Motion {
  /** Where the outline is drawn now. */
  at: SharedValue<Quad>;
  opacity: SharedValue<number>;
}

/** Follows `corners`: starts there, then eases toward each new reading. */
function useMotion(corners: Corners): Motion {
  const reading = flatten(expandCorners(corners, MARGIN));
  const at = useSharedValue<Quad>(reading);
  const target = useSharedValue<Quad>(reading);
  const opacity = useSharedValue(0);
  const key = reading.map((n) => Math.round(n)).join(',');
  useEffect(() => {
    opacity.value = withTiming(1, { duration: FADE_MS });
  }, [opacity]);
  useEffect(() => {
    scheduleOnUI(() => {
      'worklet';
      const next = matchCorners(target.value, reading);
      let moved = 0;
      for (let i = 0; i < 8; i++) {
        moved = Math.max(moved, Math.abs((next[i] ?? 0) - (target.value[i] ?? 0)));
      }
      if (moved >= STILL) target.value = next;
    });
    // `key` is the corners, rounded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useFrameCallback((frame) => {
    'worklet';
    const from = at.value;
    const to = target.value;
    const step = 1 - Math.exp(-(frame.timeSincePreviousFrame ?? 16) / FOLLOW_MS);
    const next: Quad = [];
    let moving = false;
    for (let i = 0; i < 8; i++) {
      const gap = (to[i] ?? 0) - (from[i] ?? 0);
      if (Math.abs(gap) > 0.1) moving = true;
      next.push((from[i] ?? 0) + gap * step);
    }
    if (moving) at.value = next;
  });
  return { at, opacity };
}

function OutlineShape({ motion, stroke }: { motion: Motion; stroke: string }) {
  const animatedProps = useAnimatedProps(() => ({
    d: roundedPath(motion.at.value),
    opacity: motion.opacity.value,
  }));
  return (
    <>
      <AnimatedPath
        animatedProps={animatedProps}
        fill="none"
        stroke="rgba(255,255,255,0.35)"
        strokeWidth={9}
        strokeLinejoin="round"
      />
      <AnimatedPath
        animatedProps={animatedProps}
        fill="none"
        stroke={stroke}
        strokeWidth={3}
        strokeLinejoin="round"
      />
    </>
  );
}

/** The chip or number badge, riding above the outline's top edge. */
function OutlineTag({ motion, item }: { motion: Motion; item: OutlineItem }) {
  const numbered = item.number !== null;
  const style = useAnimatedStyle(() => {
    const q = motion.at.value;
    const xs = [q[0] ?? 0, q[2] ?? 0, q[4] ?? 0, q[6] ?? 0];
    const ys = [q[1] ?? 0, q[3] ?? 0, q[5] ?? 0, q[7] ?? 0];
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const centre = (left + Math.max(...xs)) / 2;
    return {
      opacity: motion.opacity.value,
      transform: numbered
        ? [{ translateX: left - 12 }, { translateY: top - 12 }]
        : [{ translateX: centre }, { translateY: top - 34 }],
    };
  });
  if (numbered) {
    return (
      <Animated.View
        style={[styles.badge, { backgroundColor: item.selected ? accent : '#FFFFFF' }, style]}
      >
        <Text style={[styles.badgeText, { color: item.selected ? '#FFFFFF' : '#000000' }]}>
          {item.number}
        </Text>
      </Animated.View>
    );
  }
  return (
    <Animated.View style={[styles.chipRow, style]}>
      <View style={styles.chip}>
        <Text numberOfLines={1} style={styles.chipText}>
          {item.label}
        </Text>
      </View>
    </Animated.View>
  );
}

/**
 * One half of a code's outline: its shape, drawn with the others, or its tag, laid over them.
 * Both halves follow the same corners with the same timing, so they move as one.
 */
function Outline({ item, part }: { item: OutlineItem; part: 'shape' | 'tag' }) {
  const motion = useMotion(item.corners);
  if (part === 'tag') return <OutlineTag motion={motion} item={item} />;
  const stroke = item.number === null || item.selected ? accent : '#FFFFFF';
  return <OutlineShape motion={motion} stroke={stroke} />;
}

export function Outlines({ items }: { items: readonly OutlineItem[] }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        {items.map((item) => (
          <Outline key={item.id} item={item} part="shape" />
        ))}
      </Svg>
      {items.map((item) => (
        <Outline key={item.id} item={item} part="tag" />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chipRow: {
    position: 'absolute',
    left: -CHIP_ROW / 2,
    top: 0,
    width: CHIP_ROW,
    alignItems: 'center',
  },
  chip: {
    backgroundColor: accent,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  chipText: { ...font('caption1', 'emphasized'), color: '#FFFFFF' },
  badge: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: font('footnote', 'bold'),
});
