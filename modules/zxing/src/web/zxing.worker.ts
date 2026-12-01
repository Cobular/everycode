// The zxing-wasm Web Worker: every decode on web runs here, so the UI thread never blocks.
// Started by ./client.ts with `new Worker(new URL('./zxing.worker', location.href))`, which
// Metro bundles as a separate entry.
import { canDrawOffscreen, decodeBitmap, decodeBlob, decodeImageData } from './decode';
import type { FromWorker, ToWorker } from './protocol';
import { initZxingFromUrl } from './wasm';

// The project compiles against the DOM lib, not WebWorker; this is the slice we use.
const scope = self as unknown as {
  location: { origin: string };
  postMessage(message: FromWorker): void;
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
};

let ready: Promise<void> | null = null;

async function handle(message: ToWorker): Promise<void> {
  if (message.type === 'init') {
    ready = initZxingFromUrl(message.wasmUrl, scope.location.origin);
    try {
      await ready;
      scope.postMessage({ type: 'ready', offscreen: canDrawOffscreen() });
    } catch (e) {
      scope.postMessage({ type: 'init-error', message: String(e) });
    }
    return;
  }
  try {
    if (ready === null) throw new Error('zxing: the worker was not initialised.');
    await ready;
    let decoded;
    if (message.type === 'image') {
      decoded = await decodeBlob(message.blob, message.options, message.maxSide);
    } else if (message.type === 'bitmap') {
      try {
        decoded = await decodeBitmap(message.bitmap, message.options);
      } finally {
        message.bitmap.close();
      }
    } else {
      decoded = await decodeImageData(message.image, message.options);
    }
    scope.postMessage({ type: 'result', id: message.id, ...decoded });
  } catch (e) {
    scope.postMessage({ type: 'error', id: message.id, message: String(e) });
  }
}

scope.onmessage = (event) => {
  void handle(event.data);
};
