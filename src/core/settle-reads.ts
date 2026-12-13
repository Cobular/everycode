/**
 * Cleans up one image's or one frame's worth of reader results before anything shows them.
 *
 * zxing-cpp reports every distinct read, and two reads of the same printed bars can differ:
 * - With add-ons enabled it returns an EAN/UPC symbol twice, once without the add-on and once
 *   with it ("9781571452443" and "9781571452443 90000").
 * - A blurred or low-resolution 1D code can yield a second, wrong payload from a few scan
 *   lines that happens to pass its check digit (a book's ISBN also read as 8782371452443).
 *
 * Two linear codes cannot occupy the same place, so when two linear reads overlap only one is
 * real: the one carrying an add-on if the other is its bare form, otherwise the one more scan
 * lines agreed on. Reads with equal support are both kept, since neither can be ruled out.
 */
import type { Point, ScanResult } from './scan-result';

interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function boxOf(position: readonly Point[]): Box {
  const xs = position.map((p) => p.x);
  const ys = position.map((p) => p.y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

function centre(b: Box): Point {
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
}

/** The box grown by a share of its larger side, so single-line reads (zero height) still land. */
function contains(b: Box, p: Point): boolean {
  const pad = Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.1 + 2;
  return p.x >= b.minX - pad && p.x <= b.maxX + pad && p.y >= b.minY - pad && p.y <= b.maxY + pad;
}

function isLinear(r: ScanResult): boolean {
  return (r.lineCount ?? 0) > 0;
}

/** The add-on zxing attached ('' when none). */
export function eanAddOn(r: Pick<ScanResult, 'extra'>): string {
  const addOn = r.extra?.EanAddOn;
  return typeof addOn === 'string' ? addOn : '';
}

/**
 * True when a book or periodical number (978/979/977) was read without an add-on. Their price
 * or issue add-on is often printed small or blurred, and zxing then drops the few scan lines
 * that read it in favour of the many that read the code alone; a second pass that requires the
 * add-on finds it. Products rarely carry one, so they don't pay for that pass.
 */
export function needsAddOnPass(results: readonly Pick<ScanResult, 'format' | 'text' | 'extra'>[]) {
  return results.some(
    (r) => r.format === 'EAN13' && /^97[789]\d{10}$/.test(r.text.trim()) && !eanAddOn(r)
  );
}

/** The payload without its add-on ("9781571452443 90000" or zxing's "978157145244390000"). */
export function mainDigits(r: Pick<ScanResult, 'text' | 'extra'>): string {
  const addOn = eanAddOn(r);
  const text = r.text.trim();
  return addOn && text.endsWith(addOn) ? text.slice(0, -addOn.length).trim() : text;
}

function overlaps(a: ScanResult, b: ScanResult): boolean {
  const ba = boxOf(a.position);
  const bb = boxOf(b.position);
  return contains(bb, centre(ba)) || contains(ba, centre(bb));
}

/** Which of two overlapping linear reads to drop, or null to keep both. */
function loser(a: ScanResult, b: ScanResult): ScanResult | null {
  const addA = eanAddOn(a);
  const addB = eanAddOn(b);
  if (mainDigits(a) === mainDigits(b)) {
    if (addA && !addB) return b;
    if (addB && !addA) return a;
    if (a.text === b.text) return (a.lineCount ?? 0) >= (b.lineCount ?? 0) ? b : a;
  }
  const la = a.lineCount ?? 0;
  const lb = b.lineCount ?? 0;
  if (la === lb) return null;
  return la > lb ? b : a;
}

/** Drops reads that are shadows of a better read of the same linear code. Order is kept. */
export function settleReads(results: readonly ScanResult[]): ScanResult[] {
  const dropped = new Set<ScanResult>();
  for (let i = 0; i < results.length; i++) {
    const a = results[i];
    if (!isLinear(a)) continue;
    for (let j = i + 1; j < results.length; j++) {
      const b = results[j];
      if (!isLinear(b) || dropped.has(a) || dropped.has(b) || !overlaps(a, b)) continue;
      const out = loser(a, b);
      if (out) dropped.add(out);
    }
  }
  return results.filter((r) => !dropped.has(r));
}
