/**
 * Follows the codes in the camera frame from one read to the next (DESIGN.md, "Scan"). The
 * reader misses a code in a frame now and then, more often with several in view. The tracker
 * holds a code where it was last read through brief misses and tells copies of one code
 * apart, so each code arrives once, keeps one outline, and leaves once. A missed code is only
 * held while codes read together with it are still being read: once the camera has moved on
 * to other codes, it is gone. Pure: ScannerView pushes every frame that had codes in it.
 */
import type { Point, ScanResult } from '@/core/scan-result';
import { eanAddOn, mainDigits } from '@/core/settle-reads';

import { type Corners, frameToView, mapCorners, type Size } from './geometry';
import { resultKey } from './session';
import type { CodeInView } from './types';

/** A code being followed in the camera frame. */
export interface TrackedCode {
  /** Stable while the code stays in view. Two copies of one code have different ids. */
  id: string;
  /** Same format and same bytes: the same code (session `resultKey`). */
  key: string;
  /** The latest reading. */
  result: ScanResult;
  /** Its corners where it was last read, in frame pixels. */
  corners: Corners;
}

/** How long a code that has not been read again stays in view. */
export const HOLD_MS = 400;
/** On a slow device, how many frame intervals a code stays, when that is longer. */
export const HOLD_FRAMES = 2.5;
/** Never hold a code longer than this. */
export const MAX_HOLD_MS = 1500;

interface Track extends TrackedCode {
  lastSeen: number;
  /** Ids of the codes read in the same frame as this one. */
  companions: Set<string>;
}

const centre = (corners: readonly Point[]): Point => ({
  x: corners.reduce((s, p) => s + p.x, 0) / corners.length,
  y: corners.reduce((s, p) => s + p.y, 0) / corners.length,
});

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * What makes two readings the same code: its key, except that an EAN/UPC symbol read with and
 * without its add-on is one code (the add-on is often read in some frames only).
 */
const familyOf = (result: ScanResult): string =>
  result.symbology === 'EANUPC' || /^(EAN|UPC)/.test(result.format)
    ? `${result.format}:${mainDigits(result)}`
    : resultKey(result);

/** The newer reading, except that a code once read with its add-on keeps it. */
function latest(held: ScanResult, reading: ScanResult): ScanResult {
  if (eanAddOn(held) && !eanAddOn(reading)) return { ...held, position: reading.position };
  return reading;
}

const quad = (at: (i: number) => Point): Corners => [at(0), at(1), at(2), at(3)];

/** Reading order: top to bottom, and left to right for codes side by side. */
function readingOrder(a: Corners, b: Corners): number {
  const ca = centre(a);
  const cb = centre(b);
  const height = (corners: Corners) =>
    Math.max(...corners.map((p) => p.y)) - Math.min(...corners.map((p) => p.y));
  const sameRow = Math.abs(ca.y - cb.y) < Math.min(height(a), height(b)) / 2;
  return sameRow ? ca.x - cb.x : ca.y - cb.y;
}

export interface CodeTrackerOptions {
  /** Clock in ms; Date.now by default. */
  now?(): number;
}

/**
 * Feed it each frame's codes with `push`; it reports the codes in view, in a steady order
 * (oldest first), after every push and once more whenever a code leaves (with [] when the
 * last one goes). `cancel` drops a pending report (on pause or unmount).
 */
export function createCodeTracker(
  emit: (codes: TrackedCode[], frame: Size) => void,
  { now = Date.now }: CodeTrackerOptions = {}
) {
  let tracks: Track[] = [];
  let frame: Size = { width: 0, height: 0 };
  let lastPush: number | null = null;
  let frameInterval = 0;
  let nextId = 1;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const holdMs = () => Math.min(MAX_HOLD_MS, Math.max(HOLD_MS, HOLD_FRAMES * frameInterval));
  const report = () =>
    emit(
      tracks.map(({ id, key, result, corners }) => ({ id, key, result, corners })),
      frame
    );
  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  /** Drops codes not read within the hold; true if any left. */
  const expire = (at: number) => {
    const hold = holdMs();
    const kept = tracks.filter((t) => at - t.lastSeen < hold);
    const changed = kept.length !== tracks.length;
    tracks = kept;
    return changed;
  };
  const schedule = () => {
    cancel();
    if (tracks.length === 0) return;
    const due = Math.min(...tracks.map((t) => t.lastSeen)) + holdMs();
    timer = setTimeout(
      () => {
        timer = null;
        if (expire(now())) report();
        schedule();
      },
      Math.max(0, due - now())
    );
  };

  const follow = (results: readonly ScanResult[], at: number) => {
    const readings = results.map((result) => ({
      result,
      key: resultKey(result),
      family: familyOf(result),
      corners: quad((i) => result.position[i] ?? { x: 0, y: 0 }),
    }));
    // Each reading continues the nearest track of the same code (familyOf); copies of one code pair up
    // by distance.
    const pairs: { reading: number; track: Track; d: number }[] = [];
    readings.forEach((r, i) => {
      for (const track of tracks) {
        if (familyOf(track.result) === r.family) {
          pairs.push({ reading: i, track, d: distance(centre(r.corners), centre(track.corners)) });
        }
      }
    });
    pairs.sort((a, b) => a.d - b.d);
    const usedReadings = new Set<number>();
    const usedTracks = new Set<Track>();
    for (const { reading, track } of pairs) {
      if (usedReadings.has(reading) || usedTracks.has(track)) continue;
      usedReadings.add(reading);
      usedTracks.add(track);
      const r = readings[reading]!;
      track.corners = r.corners;
      track.result = latest(track.result, r.result);
      track.key = resultKey(track.result);
      track.lastSeen = at;
    }
    // A reading left over is a new code.
    const added: Track[] = [];
    readings.forEach((r, i) => {
      if (usedReadings.has(i)) return;
      added.push({
        id: `${nextId++}`,
        key: r.key,
        result: r.result,
        corners: r.corners,
        lastSeen: at,
        companions: new Set(),
      });
    });
    const read = [...usedTracks, ...added];
    for (const track of read) {
      for (const other of read) if (other !== track) track.companions.add(other.id);
    }
    const readIds = new Set(read.map((t) => t.id));
    tracks = [
      ...tracks.filter((t) => readIds.has(t.id) || [...t.companions].some((id) => readIds.has(id))),
      ...added.sort((a, b) => readingOrder(a.corners, b.corners)),
    ];
  };

  return {
    push(results: readonly ScanResult[], size: Size) {
      if (results.length === 0) return;
      const at = now();
      if (lastPush !== null) {
        const gap = at - lastPush;
        if (gap > 0 && gap < MAX_HOLD_MS) {
          frameInterval = frameInterval === 0 ? gap : frameInterval * 0.8 + gap * 0.2;
        }
      }
      lastPush = at;
      // Positions from a frame of another size (the UI turned) can't be matched up.
      if (size.width !== frame.width || size.height !== frame.height) tracks = [];
      frame = size;
      expire(at);
      follow(results, at);
      report();
      schedule();
    },
    cancel,
  };
}

/** The codes with their corners in a view that shows the frame filling it (`cover`). */
export function codesInView(
  codes: readonly TrackedCode[],
  frame: Size,
  view: Size,
  mirrored = false
): CodeInView[] {
  const t = frameToView(frame, view, 'cover', mirrored);
  return codes.map(({ id, result, corners }) => ({ id, result, corners: mapCorners(corners, t) }));
}
