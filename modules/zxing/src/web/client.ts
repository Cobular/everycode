// Main-thread side of the web reader: starts the zxing Web Worker once and sends it images
// and camera frames. Falls back to decoding on the main thread if no worker can start.
import { Asset } from 'expo-asset';

import type { DecodeOptions } from '../../../../src/core/scan-result';
import { decodeBitmap, decodeBlob, decodeImageData } from './decode';
import type { Decoded, FromWorker, ToWorker } from './protocol';
import { assertOwnOrigin, initZxingFromUrl, type WasmUrls } from './wasm';

export interface ZxingWebReader {
  /** Decodes an image file; positions are in the image's displayed pixels. */
  readImage(blob: Blob, options?: DecodeOptions): Promise<Decoded>;
  /**
   * Decodes one camera frame. Takes ownership of an ImageBitmap (it is transferred to the
   * worker and closed there). Send ImageData when `acceptsBitmaps` is false.
   */
  readFrame(frame: ImageBitmap | ImageData, options?: DecodeOptions): Promise<Decoded>;
  /** False when the worker has no OffscreenCanvas (Safari before 16.4). */
  readonly acceptsBitmaps: boolean;
  /** True when decoding runs in a Web Worker. */
  readonly inWorker: boolean;
}

/**
 * URLs of the .wasm files, served by our own web server as hashed app assets (see
 * metro.config.js), never by a CDN.
 */
export function wasmUrls(): WasmUrls {
  const urlOf = (module: number) => new URL(Asset.fromModule(module).uri, location.href).href;
  return {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    zxing: urlOf(require('zxing-wasm/reader/zxing_reader.wasm') as number),
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    jackalope: urlOf(require('../../../../packages/jackalope/wasm/jackalope.wasm') as number),
  };
}

class WorkerReader implements ZxingWebReader {
  readonly inWorker = true;
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (d: Decoded) => void; reject: (e: Error) => void }
  >();

  constructor(
    private readonly worker: Worker,
    readonly acceptsBitmaps: boolean
  ) {
    worker.onmessage = (event: MessageEvent<FromWorker>) => {
      const message = event.data;
      if (message.type !== 'result' && message.type !== 'error') return;
      const waiter = this.pending.get(message.id);
      if (!waiter) return;
      this.pending.delete(message.id);
      if (message.type === 'result') {
        waiter.resolve({ results: message.results, width: message.width, height: message.height });
      } else {
        waiter.reject(new Error(message.message));
      }
    };
    worker.onerror = (event) => {
      // A crashed worker stays dead: fail fast, and let the next getZxingWebReader() start
      // a fresh one.
      this.broken = new Error(`zxing worker: ${event.message}`);
      for (const waiter of this.pending.values()) waiter.reject(this.broken);
      this.pending.clear();
      worker.terminate();
      shared = null;
    };
  }

  private broken: Error | null = null;

  private send(
    message: ToWorker & { id: number },
    transfer: Transferable[] = []
  ): Promise<Decoded> {
    return new Promise((resolve, reject) => {
      if (this.broken) {
        if (message.type === 'bitmap') message.bitmap.close();
        reject(this.broken);
        return;
      }
      this.pending.set(message.id, { resolve, reject });
      this.worker.postMessage(message, transfer);
    });
  }

  readImage(blob: Blob, options?: DecodeOptions): Promise<Decoded> {
    return this.send({ type: 'image', id: this.nextId++, blob, options });
  }

  readFrame(frame: ImageBitmap | ImageData, options?: DecodeOptions): Promise<Decoded> {
    const id = this.nextId++;
    return frame instanceof ImageData
      ? this.send({ type: 'pixels', id, image: frame, options }, [frame.data.buffer])
      : this.send({ type: 'bitmap', id, bitmap: frame, options }, [frame]);
  }
}

const mainThreadReader: ZxingWebReader = {
  inWorker: false,
  acceptsBitmaps: true,
  readImage: (blob, options) => decodeBlob(blob, options),
  async readFrame(frame, options) {
    if (frame instanceof ImageData) return decodeImageData(frame, options);
    try {
      return await decodeBitmap(frame, options);
    } finally {
      frame.close();
    }
  },
};

function startWorker(urls: WasmUrls): Promise<WorkerReader> {
  return new Promise((resolve, reject) => {
    // Metro bundles the worker as its own entry from this exact `new Worker(new URL(...))`.
    const worker = new Worker(new URL('./zxing.worker', location.href));
    const fail = (message: string) => {
      worker.terminate();
      reject(new Error(message));
    };
    worker.onmessage = (event: MessageEvent<FromWorker>) => {
      if (event.data.type === 'ready') resolve(new WorkerReader(worker, event.data.offscreen));
      else if (event.data.type === 'init-error') fail(event.data.message);
    };
    worker.onerror = (event) => fail(`zxing worker failed to start: ${event.message}`);
    worker.postMessage({ type: 'init', urls } satisfies ToWorker);
  });
}

async function createReader(): Promise<ZxingWebReader> {
  const urls = wasmUrls();
  for (const url of Object.values(urls)) assertOwnOrigin(url, location.origin);
  if (typeof Worker !== 'undefined') {
    try {
      return await startWorker(urls);
    } catch (e) {
      console.warn('[zxing] no worker; decoding on the main thread.', e);
    }
  }
  await initZxingFromUrl(urls, location.origin);
  return mainThreadReader;
}

let shared: Promise<ZxingWebReader> | null = null;

/** The app's one web reader, started on first use. */
export function getZxingWebReader(): Promise<ZxingWebReader> {
  if (shared === null) {
    shared = createReader().catch((e: unknown) => {
      shared = null;
      throw e;
    });
  }
  return shared;
}
