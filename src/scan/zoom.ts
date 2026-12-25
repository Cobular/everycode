// Zoom maths for Scan (DESIGN.md, "Scan"). Zoom is in lens units everywhere: 1 is the main lens,
// 0.5 half of it. Movement is in octaves (doublings), as AVFoundation's own zoom ramps are, so a
// pinch, a drag and a ramp all look equally fast at 0.5× and at 8×. Worklets, so they run on the
// UI thread with the gestures.

export interface ZoomRange {
  min: number;
  max: number;
}

/** As far as Scan zooms in, whatever the camera allows: past this a code is only blur. */
export const MAX_ZOOM = 10;
/** Without lens factors from the camera (Android, web): Google's own stops above 1×. */
const DEFAULT_STOPS = [2, 5];
/** A lens closer than this makes a 2× button redundant. */
const NEAR_LENS = 3;
const EPSILON = 0.001;

export function toOctaves(zoom: number): number {
  'worklet';
  return Math.log2(zoom);
}

export function fromOctaves(octaves: number): number {
  'worklet';
  return Math.pow(2, octaves);
}

export function clamp(value: number, min: number, max: number): number {
  'worklet';
  return Math.min(max, Math.max(min, value));
}

/** Zoom in tenths, as it is shown: 1.44 is 14. */
export function toTenths(zoom: number): number {
  'worklet';
  return Math.round(zoom * 10);
}

/** The part of the camera's range that helps to read a code. */
export function usableRange(range: ZoomRange): ZoomRange {
  return { min: range.min, max: Math.max(range.min, Math.min(range.max, MAX_ZOOM)) };
}

/**
 * The zoom buttons for a camera: its widest view, 1×, and each longer lens. When no lens sits
 * close to the main one there is a 2× as well, since a small code needs a step closer.
 * `lenses` is where each lens takes over, or null where the platform does not say.
 */
export function zoomStops(range: ZoomRange, lenses: readonly number[] | null): number[] {
  const longer = lenses ? lenses.filter((z) => z > 1 + EPSILON) : DEFAULT_STOPS;
  const stops = [...(range.min < 1 ? [range.min] : []), 1, ...longer];
  if (!longer.some((z) => z < NEAR_LENS)) stops.push(2);
  return stops
    .filter((z) => z >= range.min - EPSILON && z <= range.max + EPSILON)
    .sort((a, b) => a - b)
    .filter((z, i, all) => i === 0 || toTenths(z) !== toTenths(all[i - 1]!));
}

/** The button that carries the live value: the last stop at or below the zoom shown. */
export function activeStop(stops: readonly number[], tenths: number): number {
  let active = 0;
  stops.forEach((stop, i) => {
    if (toTenths(stop) <= tenths) active = i;
  });
  return active;
}

/** ".5", "1", "2.5": as short as the system cameras write it. */
export function zoomLabel(tenths: number, decimal = '.'): string {
  const whole = Math.floor(tenths / 10);
  const rest = tenths % 10;
  if (rest === 0) return String(whole);
  return `${whole === 0 ? '' : whole}${decimal}${rest}`;
}

/** The same value for a screen reader: "0.5 times". */
export function spokenZoom(tenths: number, decimal = '.'): string {
  const label = zoomLabel(tenths, decimal);
  return `${label.startsWith(decimal) ? `0${label}` : label} times`;
}

const STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10];

/** One step in or out, for VoiceOver and TalkBack: round values, then the end of the range. */
export function stepZoom(zoom: number, direction: 1 | -1, range: ZoomRange): number {
  const steps = [range.min, ...STEPS.filter((z) => z > range.min && z < range.max), range.max];
  const next =
    direction === 1 ? steps.find((z) => z > zoom * 1.01) : steps.findLast((z) => z < zoom * 0.99);
  return next ?? (direction === 1 ? range.max : range.min);
}

/** How far (octaves) zoom must leave a detent before the same one ticks again. */
const DETENT_RELEASE = 0.08;

/**
 * Whether moving `from` → `to` (octaves) reaches or passes a detent, for one light tick.
 * `last` is the detent that ticked last: it stays quiet until zoom has clearly left it, so
 * fingers trembling on a lens button do not buzz.
 */
export function detentTick(
  from: number,
  to: number,
  detents: readonly number[],
  last: number | null
): { tick: boolean; last: number | null } {
  'worklet';
  const held = last !== null && Math.abs(from - last) <= DETENT_RELEASE ? last : null;
  for (const d of detents) {
    const reached = (from < d && to >= d) || (from > d && to <= d);
    if (reached && d !== held) return { tick: true, last: d };
  }
  return { tick: false, last: held };
}

/** How long (ms) a tapped lens button takes to get there: longer for a longer way, never slow. */
export function rampDuration(fromOctave: number, toOctave: number): number {
  return clamp(180 + 90 * Math.abs(toOctave - fromOctave), 200, 450);
}

export interface ScaleTick {
  zoom: number;
  /** Set on the lens buttons' own values, which are drawn longer. */
  major: boolean;
}

const MINOR = [
  0.6, 0.7, 0.8, 0.9, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10,
];

/** The marks on the fine zoom scale. */
export function scaleTicks(range: ZoomRange, stops: readonly number[]): ScaleTick[] {
  const major = new Set([...stops, range.max].map(toTenths));
  const between = MINOR.filter((z) => z > range.min && z < range.max && !major.has(toTenths(z)));
  return [
    ...stops.map((zoom) => ({ zoom, major: true })),
    ...(stops.some((z) => toTenths(z) === toTenths(range.max))
      ? []
      : [{ zoom: range.max, major: true }]),
    ...between.map((zoom) => ({ zoom, major: false })),
  ].sort((a, b) => a.zoom - b.zoom);
}
