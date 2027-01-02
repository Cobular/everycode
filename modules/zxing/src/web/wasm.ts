// Loads zxing-wasm's reader without ever touching its default CDN. zxing-wasm's own default
// `locateFile` points at jsDelivr; Everycode makes no third-party network calls, so the
// .wasm is shipped as one of the app's own assets and handed to Emscripten as bytes.
import {
  prepareZXingModule,
  readBarcodes,
  type ReaderOptions,
  type ReadResult,
} from 'zxing-wasm/reader';

import type { DecodeOptions, ScanResult } from '../../../../src/core/scan-result';
import { needsAddOnPass, settleReads } from '../../../../src/core/settle-reads';
import { resolveOptions } from '../toScanResult';
import { fromReadResult, toWasmReaderOptions } from './fromReadResult';
import { initJackalopeFromBinary, readJackalope, splitFormats } from './jackalope';

/** True when `url` is on `origin` (or is a data: URL, which never leaves the page). */
export function isOwnOrigin(url: string, origin: string): boolean {
  try {
    const parsed = new URL(url, origin);
    return parsed.protocol === 'data:' || parsed.origin === origin;
  } catch {
    return false;
  }
}

export function assertOwnOrigin(url: string, origin: string): void {
  if (!isOwnOrigin(url, origin)) {
    throw new Error(`zxing: refusing to load ${url}; only ${origin} is allowed.`);
  }
}

/**
 * Emscripten overrides for zxing-wasm. `wasmBinary` means Emscripten never fetches the
 * module itself; `locateFile` is replaced too, so no path can fall back to the CDN default.
 */
export function wasmOverrides(wasmUrl: string, wasmBinary: ArrayBuffer) {
  return {
    wasmBinary,
    locateFile: (path: string, prefix: string) =>
      path.endsWith('.wasm') ? wasmUrl : prefix + path,
  };
}

let ready: Promise<unknown> | null = null;

/** Loads the reader from bytes already in hand (tests, or after our own fetch). */
export function initZxingFromBinary(wasmBinary: ArrayBuffer, wasmUrl = 'zxing_reader.wasm') {
  ready = prepareZXingModule({
    overrides: wasmOverrides(wasmUrl, wasmBinary),
    fireImmediately: true,
  });
  return ready.then(() => undefined);
}

/** Where the two .wasm files are: zxing's reader, and Jackalope for what it can't read. */
export interface WasmUrls {
  zxing: string;
  jackalope: string;
}

/** Fetches both .wasm files from this origin and loads them. */
export async function initZxingFromUrl(urls: WasmUrls, origin: string): Promise<void> {
  const [zxing, jackalope] = await Promise.all([
    fetchWasm(urls.zxing, origin),
    fetchWasm(urls.jackalope, origin),
  ]);
  await Promise.all([initZxingFromBinary(zxing, urls.zxing), initJackalopeFromBinary(jackalope)]);
}

async function fetchWasm(url: string, origin: string): Promise<ArrayBuffer> {
  assertOwnOrigin(url, origin);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`zxing: ${url} answered ${response.status}`);
  return response.arrayBuffer();
}

// Every read goes through here, so zxing-wasm can never lazily instantiate itself with
// its CDN defaults.
async function whenReady(): Promise<void> {
  if (ready === null) throw new Error('zxing: the reader was used before it was loaded.');
  await ready;
}

/**
 * Decodes an encoded image file (PNG, JPEG, GIF, BMP…) with zxing-wasm's own decoder. Only for
 * files the browser can't decode: Jackalope needs pixels.
 */
export async function readEncoded(
  input: Blob | ArrayBuffer | Uint8Array,
  options?: DecodeOptions
): Promise<ScanResult[]> {
  await whenReady();
  const { zxing } = splitFormats(options?.formats ?? []);
  return settleReads(await readTwice((o) => readBarcodes(input, o), zxing, options));
}

/** Decodes RGBA pixels, with zxing and with Jackalope. */
export async function readPixels(image: ImageData, options?: DecodeOptions): Promise<ScanResult[]> {
  await whenReady();
  const { zxing, own } = splitFormats(options?.formats ?? []);
  const results = await readTwice((o) => readBarcodes(image, o), zxing, options);
  const resolved = resolveOptions(options);
  const left = resolved.maxSymbols - results.length;
  if (resolved.maxSymbols === 0 || left > 0) {
    results.push(...readJackalope(image, own, { ...resolved, maxSymbols: Math.max(0, left) }));
  }
  return settleReads(results);
}

/**
 * Reads `formats` (empty for all of zxing's, null for none) once, then again for a missing
 * book or periodical add-on (needsAddOnPass).
 */
async function readTwice(
  read: (options: ReaderOptions) => Promise<ReadResult[]>,
  formats: string[] | null,
  options: DecodeOptions | undefined
): Promise<ScanResult[]> {
  if (formats === null) return [];
  const wasmOptions = toWasmReaderOptions({ ...options, formats });
  const results = (await read(wasmOptions)).map(fromReadResult);
  if (needsAddOnPass(results)) {
    const more = await read({ ...wasmOptions, formats: ['EAN13'], eanAddOnSymbol: 'Require' });
    results.push(...more.map(fromReadResult));
  }
  return results;
}
