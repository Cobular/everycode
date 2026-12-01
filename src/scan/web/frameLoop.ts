// Feeds video frames to the zxing worker. One frame is in flight at a time, so the decode
// rate follows what the device can sustain; frames that arrive meanwhile are skipped.
import type { Decoded } from '../../../modules/zxing/src/web/protocol';

/** Frames are scaled so their longest side is at most this (720p, as on native). */
export const FRAME_MAX_SIDE = 1280;
/** Upper bound on decodes per second, to spare the battery when decoding is fast. */
export const MAX_DECODES_PER_SECOND = 15;

export interface FrameLoopOptions {
  video: HTMLVideoElement;
  read(frame: ImageBitmap | ImageData): Promise<Decoded>;
  /** False when the worker can't draw bitmaps; frames are then sent as ImageData. */
  acceptsBitmaps: boolean;
  isPaused(): boolean;
  onDecoded(decoded: Decoded): void;
  onError(message: string): void;
}

export function frameSizeFor(width: number, height: number, maxSide = FRAME_MAX_SIDE) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?(callback: () => void): number;
  cancelVideoFrameCallback?(handle: number): void;
};

export function startFrameLoop(options: FrameLoopOptions): () => void {
  const video = options.video as VideoWithFrameCallback;
  const minInterval = 1000 / MAX_DECODES_PER_SECOND;
  let stopped = false;
  let busy = false;
  let last = 0;
  let handle = 0;
  let usesFrameCallback = false;
  let canvas: HTMLCanvasElement | null = null;
  let bitmapResize = true;

  async function grab(): Promise<ImageBitmap | ImageData> {
    const size = frameSizeFor(video.videoWidth, video.videoHeight);
    if (options.acceptsBitmaps && typeof createImageBitmap === 'function') {
      const scaled = size.width !== video.videoWidth;
      if (scaled && bitmapResize) {
        try {
          return await createImageBitmap(video, {
            resizeWidth: size.width,
            resizeHeight: size.height,
            resizeQuality: 'medium',
          });
        } catch {
          bitmapResize = false; // Resize options unsupported: send full frames.
        }
      }
      return createImageBitmap(video);
    }
    canvas ??= document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('No 2D canvas context');
    ctx.drawImage(video, 0, 0, size.width, size.height);
    return ctx.getImageData(0, 0, size.width, size.height);
  }

  function tick() {
    if (stopped) return;
    const now = performance.now();
    const ready = video.readyState >= 2 && video.videoWidth > 0;
    if (!busy && ready && !document.hidden && !options.isPaused() && now - last >= minInterval) {
      busy = true;
      last = now;
      grab()
        .then((frame) => options.read(frame))
        .then(
          (decoded) => {
            if (!stopped && !options.isPaused()) options.onDecoded(decoded);
          },
          (e: unknown) => {
            if (!stopped) options.onError(String(e));
          }
        )
        .finally(() => {
          busy = false;
        });
    }
    schedule();
  }

  function schedule() {
    if (stopped) return;
    if (typeof video.requestVideoFrameCallback === 'function') {
      usesFrameCallback = true;
      handle = video.requestVideoFrameCallback(tick);
    } else {
      handle = requestAnimationFrame(tick);
    }
  }

  schedule();
  return () => {
    stopped = true;
    if (usesFrameCallback) video.cancelVideoFrameCallback?.(handle);
    else cancelAnimationFrame(handle);
  };
}
