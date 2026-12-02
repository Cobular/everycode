// Maps result positions (frame or image pixels) to the coordinates of the view showing that
// frame, for drawing outlines over the camera or a photo. Pure math, same on every platform.
import type { Point, ScanResult } from '@/core/scan-result';

export interface Size {
  width: number;
  height: number;
}

/** A result's four corners: top-left, top-right, bottom-right, bottom-left. */
export type Corners = [Point, Point, Point, Point];

/**
 * How the frame is fitted into the view. `cover` fills the view and crops (camera preview,
 * CSS `object-fit: cover`); `contain` shows the whole frame with bars (a photo).
 */
export type FitMode = 'cover' | 'contain';

export interface FrameToView {
  scale: number;
  offsetX: number;
  offsetY: number;
  /** The preview is flipped horizontally (a selfie camera shown as a mirror). */
  mirrored: boolean;
  viewWidth: number;
}

export function frameToView(
  frame: Size,
  view: Size,
  fit: FitMode = 'cover',
  mirrored = false
): FrameToView {
  if (frame.width <= 0 || frame.height <= 0) {
    return { scale: 0, offsetX: 0, offsetY: 0, mirrored, viewWidth: view.width };
  }
  const sx = view.width / frame.width;
  const sy = view.height / frame.height;
  const scale = fit === 'cover' ? Math.max(sx, sy) : Math.min(sx, sy);
  return {
    scale,
    offsetX: (view.width - frame.width * scale) / 2,
    offsetY: (view.height - frame.height * scale) / 2,
    mirrored,
    viewWidth: view.width,
  };
}

export function mapPoint(p: Point, t: FrameToView): Point {
  const x = p.x * t.scale + t.offsetX;
  return { x: t.mirrored ? t.viewWidth - x : x, y: p.y * t.scale + t.offsetY };
}

export function mapCorners(corners: readonly Point[], t: FrameToView): Corners {
  const at = (i: number) => mapPoint(corners[i] ?? { x: 0, y: 0 }, t);
  return [at(0), at(1), at(2), at(3)];
}

/** Every result's corners in view coordinates, in the same order as `results`. */
export function resultsToView(
  results: readonly ScanResult[],
  frame: Size,
  view: Size,
  fit: FitMode = 'cover',
  mirrored = false
): Corners[] {
  const t = frameToView(frame, view, fit, mirrored);
  return results.map((r) => mapCorners(r.position, t));
}

/**
 * Every result's corners in view coordinates, for a frame shown in `box`, a part of the view
 * (a photo fitted between the top bar and the card). Nothing when the frame's size is unknown.
 */
export function resultsToBox(
  results: readonly ScanResult[],
  frame: Size,
  box: Rect,
  fit: FitMode = 'contain'
): Corners[] {
  if (frame.width <= 0 || frame.height <= 0) return [];
  const t = frameToView(frame, box, fit);
  const inBox = { ...t, offsetX: t.offsetX + box.x, offsetY: t.offsetY + box.y };
  return results.map((r) => mapCorners(r.position, inBox));
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Axis-aligned bounds of a set of points, for chips and hit areas. */
export function boundsOf(points: readonly Point[]): Rect {
  if (points.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** True when `p` is inside the (convex or concave) polygon, e.g. a tap on an outline. */
export function containsPoint(polygon: readonly Point[], p: Point): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Corners pushed `by` outward from their centre, so an outline sits around a code rather than
 * on its edge.
 */
export function expandCorners(corners: Corners, by: number): Corners {
  const cx = (corners[0].x + corners[1].x + corners[2].x + corners[3].x) / 4;
  const cy = (corners[0].y + corners[1].y + corners[2].y + corners[3].y) / 4;
  const push = (p: Point): Point => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const d = Math.hypot(dx, dy);
    return d === 0 ? p : { x: p.x + (dx / d) * by, y: p.y + (dy / d) * by };
  };
  return [push(corners[0]), push(corners[1]), push(corners[2]), push(corners[3])];
}

/** The SVG `points` attribute for an outline. */
export function toSvgPoints(corners: readonly Point[]): string {
  return corners.map((p) => `${round(p.x)},${round(p.y)}`).join(' ');
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}
