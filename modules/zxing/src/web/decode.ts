// Image and frame decoding on top of zxing-wasm. Runs in the reader's Web Worker (or on the
// main thread when no worker can be started).
import type { DecodeOptions } from '../../../../src/core/scan-result';
import { scaleResult } from './fromReadResult';
import type { Decoded } from './protocol';
import { readEncoded, readPixels } from './wasm';

/** Still images larger than this (longest side, px) are scaled down before decoding. */
export const MAX_IMAGE_SIDE = 4096;

type Canvas2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

let canvas: OffscreenCanvas | HTMLCanvasElement | null = null;
let context: Canvas2D | null = null;

export function canDrawOffscreen(): boolean {
  return typeof OffscreenCanvas !== 'undefined';
}

function context2d(width: number, height: number): Canvas2D {
  if (canvas === null) {
    canvas =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(width, height)
        : document.createElement('canvas');
    context = canvas.getContext('2d', { willReadFrequently: true }) as Canvas2D | null;
  }
  if (context === null) throw new Error('zxing: no 2D canvas context');
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  return context;
}

/**
 * Decodes a bitmap. Positions are in the bitmap's pixels even when it is scaled down to
 * `maxSide` for decoding. The caller keeps ownership of the bitmap.
 */
export async function decodeBitmap(
  bitmap: ImageBitmap,
  options?: DecodeOptions,
  maxSide = Number.POSITIVE_INFINITY
): Promise<Decoded> {
  const { width, height } = bitmap;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const ctx = context2d(w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  const results = await readPixels(ctx.getImageData(0, 0, w, h), options);
  return {
    results: w === width ? results : results.map((r) => scaleResult(r, width / w)),
    width,
    height,
  };
}

/**
 * Decodes an image file. The browser decodes it first (EXIF orientation applied, so
 * positions match the image as displayed; WebP, AVIF and HEIC where the browser reads
 * them). If it can't, zxing-wasm's own decoder reads the bytes as they are.
 */
export async function decodeBlob(
  blob: Blob,
  options?: DecodeOptions,
  maxSide = MAX_IMAGE_SIDE
): Promise<Decoded> {
  let bitmap: ImageBitmap | null = null;
  if (typeof createImageBitmap === 'function' && (canDrawOffscreen() || hasDocument())) {
    bitmap = await createImageBitmap(blob).catch(() => null);
  }
  if (bitmap !== null) {
    try {
      return await decodeBitmap(bitmap, options, maxSide);
    } finally {
      bitmap.close();
    }
  }
  return { results: await readEncoded(blob, options), width: 0, height: 0 };
}

/** Decodes raw RGBA pixels (frames captured without OffscreenCanvas in the worker). */
export async function decodeImageData(image: ImageData, options?: DecodeOptions): Promise<Decoded> {
  return { results: await readPixels(image, options), width: image.width, height: image.height };
}

function hasDocument(): boolean {
  return typeof document !== 'undefined';
}
