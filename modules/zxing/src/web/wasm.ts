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
import { fromReadResult, toWasmReaderOptions } from './fromReadResult';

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

/** Fetches the reader .wasm from this origin and loads it. */
export async function initZxingFromUrl(wasmUrl: string, origin: string): Promise<void> {
  assertOwnOrigin(wasmUrl, origin);
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error(`zxing: ${wasmUrl} answered ${response.status}`);
  await initZxingFromBinary(await response.arrayBuffer(), wasmUrl);
}

// Every read goes through here, so zxing-wasm can never lazily instantiate itself with
// its CDN defaults.
async function whenReady(): Promise<void> {
  if (ready === null) throw new Error('zxing: the reader was used before it was loaded.');
  await ready;
}

/** Decodes an encoded image file (PNG, JPEG, GIF, BMP…) with zxing-wasm's own decoder. */
export async function readEncoded(
  input: Blob | ArrayBuffer | Uint8Array,
  options?: DecodeOptions
): Promise<ScanResult[]> {
  await whenReady();
  return readTwice((o) => readBarcodes(input, o), options);
}

/** Decodes RGBA pixels. */
export async function readPixels(image: ImageData, options?: DecodeOptions): Promise<ScanResult[]> {
  await whenReady();
  return readTwice((o) => readBarcodes(image, o), options);
}

/** Reads once, then again for a missing book or periodical add-on (needsAddOnPass). */
async function readTwice(
  read: (options: ReaderOptions) => Promise<ReadResult[]>,
  options: DecodeOptions | undefined
): Promise<ScanResult[]> {
  const wasmOptions = toWasmReaderOptions(options);
  const results = (await read(wasmOptions)).map(fromReadResult);
  if (needsAddOnPass(results)) {
    const more = await read({ ...wasmOptions, formats: ['EAN13'], eanAddOnSymbol: 'Require' });
    results.push(...more.map(fromReadResult));
  }
  return settleReads(results);
}
