import type { ScanResult } from '@/core/scan-result';

import type { Size } from './geometry';

/** How long after the last code was seen before ScannerView reports an empty frame. */
export const CLEAR_AFTER_MS = 400;

/**
 * Passes every frame with codes straight through, and reports [] once when codes have
 * been gone for `clearAfterMs`. The native reader only reports frames with codes, so this
 * gives web and native the same "codes left the frame" signal.
 */
export function createResultGate(
  emit: (results: ScanResult[], frame: Size) => void,
  clearAfterMs = CLEAR_AFTER_MS
) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  return {
    push(results: ScanResult[], frame: Size) {
      if (results.length === 0) return;
      cancel();
      emit(results, frame);
      timer = setTimeout(() => {
        timer = null;
        emit([], frame);
      }, clearAfterMs);
    },
    /** Drops a pending clear (on pause or unmount). */
    cancel,
  };
}
