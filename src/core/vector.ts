/**
 * Reads the SVG that bwip-js `toSVG` writes back into shapes, so a code can be rasterised
 * (png.ts) or written as a PDF (pdf.ts) in plain TypeScript on every platform.
 *
 * bwip-js emits a small, fixed vocabulary: a background rect; stroked, unconnected lines for
 * bars (grouped by width); filled paths of M/L/C/Z for 2D modules, dots and rings (even-odd);
 * glyph outlines of M/L/Q/C/Z for text (non-zero, optionally rotated); and, for the Swiss QR
 * cross, clip paths. Anything else is ignored.
 */

export type Vec2 = readonly [number, number];

export type Segment =
  | { type: 'M'; to: Vec2 }
  | { type: 'L'; to: Vec2 }
  | { type: 'C'; c1: Vec2; c2: Vec2; to: Vec2 }
  | { type: 'Z' };

export type FillRule = 'nonzero' | 'evenodd';

export interface Shape {
  segments: Segment[];
  rule: FillRule;
  /** RRGGBB. */
  color: string;
  /** Only paint inside this outline (non-zero). */
  clip?: Segment[];
}

export interface VectorCode {
  width: number;
  height: number;
  /** RRGGBB, or null when the SVG has no background rect. */
  background: string | null;
  shapes: Shape[];
}

const NUMBER = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;

function attr(attrs: string, name: string): string | undefined {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(` ${attrs}`);
  return m ? m[1] : undefined;
}

function color(value: string | undefined, fallback: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(value ?? '');
  return m ? m[1].toUpperCase() : fallback;
}

type Transform = (p: Vec2) => Vec2;

const identity: Transform = (p) => p;

/** SVG `rotate(a cx cy)`: clockwise in y-down coordinates. */
function parseTransform(value: string | undefined): Transform {
  const m = /rotate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+)[\s,]+(-?[\d.]+))?\s*\)/.exec(value ?? '');
  if (!m) return identity;
  const a = (Number(m[1]) * Math.PI) / 180;
  const cx = Number(m[2] ?? 0);
  const cy = Number(m[3] ?? 0);
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return ([x, y]) => [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos];
}

/** Parses path data with absolute M, L, Q, C and Z (all bwip-js writes). Q becomes C. */
export function parsePathData(d: string, transform: Transform = identity): Segment[] {
  const out: Segment[] = [];
  const re = /([MLQCZ])([^MLQCZ]*)/gi;
  let m: RegExpExecArray | null;
  let current: Vec2 = [0, 0];
  while ((m = re.exec(d)) !== null) {
    const cmd = m[1].toUpperCase();
    const n = (m[2].match(NUMBER) ?? []).map(Number);
    const pt = (i: number): Vec2 => [n[i], n[i + 1]];
    if (cmd === 'Z') {
      out.push({ type: 'Z' });
    } else if (cmd === 'M' || cmd === 'L') {
      for (let i = 0; i + 1 < n.length; i += 2) {
        const type = cmd === 'M' && i === 0 ? 'M' : 'L';
        current = pt(i);
        out.push({ type, to: transform(current) });
      }
    } else if (cmd === 'C') {
      for (let i = 0; i + 5 < n.length; i += 6) {
        current = pt(i + 4);
        out.push({
          type: 'C',
          c1: transform(pt(i)),
          c2: transform(pt(i + 2)),
          to: transform(current),
        });
      }
    } else if (cmd === 'Q') {
      for (let i = 0; i + 3 < n.length; i += 4) {
        const [qx, qy] = pt(i);
        const [x, y] = pt(i + 2);
        const [x0, y0] = current;
        current = [x, y];
        out.push({
          type: 'C',
          c1: transform([x0 + (2 / 3) * (qx - x0), y0 + (2 / 3) * (qy - y0)]),
          c2: transform([x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y)]),
          to: transform([x, y]),
        });
      }
    }
  }
  return out;
}

/** Stroked lines (bars) as filled rectangles, all wound the same way so they union. */
function strokeToRects(d: string, width: number): Segment[] {
  const n = (d.match(NUMBER) ?? []).map(Number);
  const out: Segment[] = [];
  const h = width / 2;
  for (let i = 0; i + 3 < n.length; i += 4) {
    const [x0, y0, x1, y1] = [n[i], n[i + 1], n[i + 2], n[i + 3]];
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len === 0) continue;
    // Unit normal, oriented so every rectangle winds clockwise.
    const nx = -(y1 - y0) / len;
    const ny = (x1 - x0) / len;
    const a: Vec2 = [x0 + nx * h, y0 + ny * h];
    const b: Vec2 = [x1 + nx * h, y1 + ny * h];
    const c: Vec2 = [x1 - nx * h, y1 - ny * h];
    const e: Vec2 = [x0 - nx * h, y0 - ny * h];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    const pts = cross >= 0 ? [a, b, c, e] : [a, e, c, b];
    out.push({ type: 'M', to: pts[0] });
    for (const p of pts.slice(1)) out.push({ type: 'L', to: p });
    out.push({ type: 'Z' });
  }
  return out;
}

/** Reads a bwip-js SVG. `fallbackColor` paints shapes without a colour of their own. */
export function parseBwipSvg(svg: string, fallbackColor = '000000'): VectorCode {
  const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  const width = vb ? Number(vb[1]) : 0;
  const height = vb ? Number(vb[2]) : 0;
  const clips = new Map<string, Segment[]>();
  const clipRe = /<clipPath id="([^"]+)">([\s\S]*?)<\/clipPath>/g;
  let m: RegExpExecArray | null;
  while ((m = clipRe.exec(svg)) !== null) {
    const d = /\sd="([^"]*)"/.exec(m[2]);
    clips.set(m[1], d ? parsePathData(d[1]) : []);
  }
  const body = svg.replace(/<defs>[\s\S]*?<\/defs>/g, '');
  const rect = /<rect\b([^>]*)\/?>/.exec(body);
  const background = rect ? color(attr(rect[1], 'fill'), 'FFFFFF') : null;
  const shapes: Shape[] = [];
  const pathRe = /<path\b([^>]*?)\/?>/g;
  while ((m = pathRe.exec(body)) !== null) {
    const attrs = m[1];
    const d = attr(attrs, 'd') ?? '';
    const stroke = attr(attrs, 'stroke');
    if (stroke) {
      const w = Number(attr(attrs, 'stroke-width') ?? 1);
      shapes.push({
        segments: strokeToRects(d, w),
        rule: 'nonzero',
        color: color(stroke, fallbackColor),
      });
      continue;
    }
    const clipRef = /url\(#([^)]+)\)/.exec(attr(attrs, 'clip-path') ?? '');
    const clip = clipRef ? clips.get(clipRef[1]) : undefined;
    shapes.push({
      segments: parsePathData(d, parseTransform(attr(attrs, 'transform'))),
      rule: attr(attrs, 'fill-rule') === 'evenodd' ? 'evenodd' : 'nonzero',
      color: color(attr(attrs, 'fill'), fallbackColor),
      ...(clip ? { clip } : {}),
    });
  }
  return { width, height, background, shapes };
}

/** Flattens segments into closed polygons, splitting curves finely enough for `tolerance`. */
export function flatten(segments: readonly Segment[], tolerance = 0.25): Vec2[][] {
  const polys: Vec2[][] = [];
  let poly: Vec2[] = [];
  let current: Vec2 = [0, 0];
  const close = () => {
    if (poly.length > 1) polys.push(poly);
    poly = [];
  };
  for (const s of segments) {
    if (s.type === 'M') {
      close();
      poly = [s.to];
      current = s.to;
    } else if (s.type === 'L') {
      poly.push(s.to);
      current = s.to;
    } else if (s.type === 'C') {
      const [x0, y0] = current;
      const span =
        Math.hypot(s.c1[0] - x0, s.c1[1] - y0) +
        Math.hypot(s.c2[0] - s.c1[0], s.c2[1] - s.c1[1]) +
        Math.hypot(s.to[0] - s.c2[0], s.to[1] - s.c2[1]);
      const steps = Math.max(2, Math.min(64, Math.ceil(Math.sqrt(span / tolerance))));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const u = 1 - t;
        const a = u * u * u;
        const b = 3 * u * u * t;
        const c = 3 * u * t * t;
        const e = t * t * t;
        poly.push([
          a * x0 + b * s.c1[0] + c * s.c2[0] + e * s.to[0],
          a * y0 + b * s.c1[1] + c * s.c2[1] + e * s.to[1],
        ]);
      }
      current = s.to;
    } else {
      close();
    }
  }
  close();
  return polys;
}
