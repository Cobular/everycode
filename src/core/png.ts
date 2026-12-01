/**
 * PNG export without a canvas: bwip-js draws the code at a whole-number pixel scale, the SVG
 * is filled scanline by scanline (pixel centres, so bars and modules stay crisp), and the
 * result is written as a two-colour palette PNG. Pure TypeScript, so it runs the same in
 * Hermes, on the web and in Jest, where tests read the PNGs back with zxing.
 */
import type { RenderOptions } from './model';
import { codeColors, renderCode, type RenderFailure, type RenderInput } from './render';
import { flatten, parseBwipSvg, type FillRule, type Vec2, type Segment } from './vector';

/** A one-bit image: 1 is ink (bars, modules, text), 0 is background. */
export interface Bitmap {
  width: number;
  height: number;
  data: Uint8Array;
}

function fillPolys(
  target: Uint8Array,
  width: number,
  height: number,
  polys: Vec2[][],
  rule: FillRule,
  mask?: Uint8Array
): void {
  // Crossings per row, as [x, direction] pairs, sampled at pixel centres.
  const rows: number[][] = [];
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const [x0, y0] = poly[i];
      const [x1, y1] = poly[(i + 1) % poly.length];
      if (y0 === y1) continue;
      const dir = y1 > y0 ? 1 : -1;
      const ya = Math.min(y0, y1);
      const yb = Math.max(y0, y1);
      const first = Math.max(0, Math.ceil(ya - 0.5));
      const last = Math.min(height, Math.ceil(yb - 0.5));
      for (let r = first; r < last; r++) {
        const cy = r + 0.5;
        const x = x0 + ((cy - y0) * (x1 - x0)) / (y1 - y0);
        (rows[r] ??= []).push(x, dir);
      }
    }
  }
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    if (!row) continue;
    const order = Array.from({ length: row.length / 2 }, (_, i) => i).sort(
      (a, b) => row[a * 2] - row[b * 2]
    );
    let winding = 0;
    for (let k = 0; k < order.length - 1; k++) {
      const i = order[k];
      winding = rule === 'evenodd' ? winding ^ 1 : winding + row[i * 2 + 1];
      if (winding === 0) continue;
      const xa = row[i * 2];
      const xb = row[order[k + 1] * 2];
      const start = Math.max(0, Math.ceil(xa - 0.5));
      const end = Math.min(width, Math.ceil(xb - 0.5));
      const base = r * width;
      for (let x = start; x < end; x++) {
        if (!mask || mask[base + x]) target[base + x] = 1;
      }
    }
  }
}

/** Fills a bwip-js SVG into a bitmap, one SVG unit per pixel. */
export function rasterizeSvg(svg: string): Bitmap {
  const code = parseBwipSvg(svg);
  const width = Math.ceil(code.width);
  const height = Math.ceil(code.height);
  const data = new Uint8Array(width * height);
  const clipCache = new Map<Segment[], Uint8Array>();
  for (const shape of code.shapes) {
    let mask: Uint8Array | undefined;
    if (shape.clip) {
      mask = clipCache.get(shape.clip);
      if (!mask) {
        mask = new Uint8Array(width * height);
        fillPolys(mask, width, height, flatten(shape.clip), 'nonzero');
        clipCache.set(shape.clip, mask);
      }
    }
    fillPolys(data, width, height, flatten(shape.segments), shape.rule, mask);
  }
  return { width, height, data };
}

// ---------------------------------------------------------------------------------------------
// PNG encoding

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array, start: number, end: number): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

/** A zlib stream of stored (uncompressed) deflate blocks. */
function zlibStored(data: Uint8Array): Uint8Array {
  const blocks = Math.max(1, Math.ceil(data.length / 65535));
  const out = new Uint8Array(2 + data.length + blocks * 5 + 4);
  out[0] = 0x78;
  out[1] = 0x01;
  let o = 2;
  for (let b = 0; b < blocks; b++) {
    const start = b * 65535;
    const len = Math.min(65535, data.length - start);
    out[o++] = b === blocks - 1 ? 1 : 0;
    out[o++] = len & 0xff;
    out[o++] = len >>> 8;
    out[o++] = ~len & 0xff;
    out[o++] = (~len >>> 8) & 0xff;
    out.set(data.subarray(start, start + len), o);
    o += len;
  }
  const a = adler32(data);
  out[o++] = a >>> 24;
  out[o++] = (a >>> 16) & 0xff;
  out[o++] = (a >>> 8) & 0xff;
  out[o++] = a & 0xff;
  return out;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out, 4, 8 + data.length));
  return out;
}

const hexBytes = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** A one-bit palette PNG: index 0 is `background`, 1 is `ink` (both RRGGBB). */
export function encodePng(
  bitmap: Bitmap,
  colors: { ink: string; background: string },
  dpi?: number
): Uint8Array {
  const { width, height, data } = bitmap;
  const stride = Math.ceil(width / 8);
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (stride + 1);
    raw[row] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      if (data[y * width + x]) raw[row + 1 + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr[8] = 1; // bit depth
  ihdr[9] = 3; // palette
  const plte = new Uint8Array([...hexBytes(colors.background), ...hexBytes(colors.ink)]);
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('PLTE', plte),
  ];
  if (dpi) {
    const phys = new Uint8Array(9);
    const pv = new DataView(phys.buffer);
    const ppm = Math.round(dpi / 0.0254);
    pv.setUint32(0, ppm);
    pv.setUint32(4, ppm);
    phys[8] = 1; // metres
    parts.push(chunk('pHYs', phys));
  }
  parts.push(chunk('IDAT', zlibStored(raw)), chunk('IEND', new Uint8Array(0)));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Codes as PNG

/** The default target: the longer side of an exported PNG is at least this many pixels. */
export const PNG_TARGET_SIZE = 1024;

/**
 * The whole-number bwip-js scale that makes a code at least `target` pixels on its longer
 * side (bwip-js points at scale 1 are one pixel), capped so huge symbols stay reasonable.
 */
export function pngScale(pointsWidth: number, pointsHeight: number, target = PNG_TARGET_SIZE) {
  const longer = Math.max(pointsWidth, pointsHeight, 1);
  return Math.max(1, Math.min(32, Math.ceil(target / longer)));
}

export interface CodePng {
  ok: true;
  png: Uint8Array;
  width: number;
  height: number;
}

/** Draws a code as a PNG at least `target` pixels on its longer side. */
export function codePng(input: RenderInput, target = PNG_TARGET_SIZE): CodePng | RenderFailure {
  const options: RenderOptions = { ...(input.options ?? {}), scale: 1 };
  const probe = renderCode({ ...input, options });
  if (!probe.ok) return probe;
  const scale = pngScale(probe.width, probe.height, target);
  const rendered =
    scale === 1
      ? probe
      : renderCode({
          ...input,
          options: { ...options, scale, ...(probe.version ? { version: probe.version } : {}) },
        });
  if (!rendered.ok) return rendered;
  const bitmap = rasterizeSvg(rendered.svg);
  const { bar, background } = codeColors(input.options);
  // bwip-js points are 1/72 inch, so the image prints at the symbol's nominal size.
  const png = encodePng(bitmap, { ink: bar, background }, 72 * scale);
  return { ok: true, png, width: bitmap.width, height: bitmap.height };
}
