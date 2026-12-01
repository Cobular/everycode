// The web reader: zxing-wasm (zxing-cpp compiled to WebAssembly) in a Web Worker. The .wasm
// is one of the app's own assets; it is never fetched from a CDN. The native-only frame
// processor exports throw here.
import type { CameraFrameOutput } from 'react-native-vision-camera';
import { ZXING_CPP_COMMIT, ZXING_WASM_VERSION } from 'zxing-wasm/reader';

import type { DecodeOptions, ScanResult } from '../../src/core/scan-result';
import type { UseZxingFrameOutputProps } from './src/useZxingFrameOutput';
import { getZxingWebReader } from './src/web/client';
import type { Decoded } from './src/web/protocol';

export type { FrameSize, UseZxingFrameOutputProps } from './src/useZxingFrameOutput';
export { DEFAULT_DECODE_OPTIONS, resolveOptions, toScanResult } from './src/toScanResult';
export { fromReadResult, toWasmReaderOptions } from './src/web/fromReadResult';
export { getZxingWebReader, type ZxingWebReader } from './src/web/client';
export type { Decoded } from './src/web/protocol';

/** zxing-wasm's version and the zxing-cpp commit it was built from. */
export const zxingVersion = `${ZXING_WASM_VERSION} (zxing-cpp ${ZXING_CPP_COMMIT.slice(0, 7)})`;

const UNSUPPORTED = 'The native zxing frame reader is not available on web.';

async function loadLocalImage(uri: string): Promise<Blob> {
  const url = new URL(uri, location.href);
  // Only images already on the device: blob:, data: or this app's own files.
  if (url.protocol !== 'data:' && url.origin !== location.origin) {
    throw new Error('decodeImage reads local images only (blob:, data: or same-origin URLs).');
  }
  const response = await fetch(url.href);
  if (!response.ok) throw new Error(`Could not read ${uri} (${response.status})`);
  return response.blob();
}

/**
 * Decodes every symbol in an image, with the image's displayed size. Positions are in the
 * pixels of the image as displayed (EXIF orientation applied).
 */
export async function decodeImageWithSize(
  input: string | Blob,
  options?: DecodeOptions
): Promise<Decoded> {
  const blob = typeof input === 'string' ? await loadLocalImage(input) : input;
  const reader = await getZxingWebReader();
  return reader.readImage(blob, options);
}

/**
 * Decodes every symbol in an image: a File or Blob, or a blob:, data: or same-origin URL.
 * Same contract as the native decodeImage. All readable formats and every "try" option are
 * on by default.
 */
export async function decodeImage(
  input: string | Blob,
  options?: DecodeOptions
): Promise<ScanResult[]> {
  return (await decodeImageWithSize(input, options)).results;
}

export function createZxingFrameReader(): never {
  throw new Error(UNSUPPORTED);
}

export function uprightRotation(): number {
  return 0;
}

export function useZxingFrameOutput(_props: UseZxingFrameOutputProps): CameraFrameOutput {
  throw new Error(UNSUPPORTED);
}
