// Messages between the main thread and the zxing Web Worker.
import type { DecodeOptions, ScanResult } from '../../../../src/core/scan-result';
import type { WasmUrls } from './wasm';

/** Every symbol found, and the size (px) of the image their positions refer to. */
export interface Decoded {
  results: ScanResult[];
  /** 0 when the browser could not decode the image itself (zxing-wasm read the raw file). */
  width: number;
  height: number;
}

export type ToWorker =
  | { type: 'init'; urls: WasmUrls }
  | { type: 'image'; id: number; blob: Blob; options?: DecodeOptions; maxSide?: number }
  | { type: 'bitmap'; id: number; bitmap: ImageBitmap; options?: DecodeOptions }
  | { type: 'pixels'; id: number; image: ImageData; options?: DecodeOptions };

export type FromWorker =
  | { type: 'ready'; offscreen: boolean }
  | { type: 'init-error'; message: string }
  | ({ type: 'result'; id: number } & Decoded)
  | { type: 'error'; id: number; message: string };
