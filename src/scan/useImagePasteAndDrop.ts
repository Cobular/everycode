// Paste and drop of images is a web (wide layout) feature; on iOS and Android this hook does
// nothing. Web: useImagePasteAndDrop.web.ts.
import type { DecodeOptions } from '@/core/scan-result';

import type { DecodedImage } from './types';

export interface ImagePasteAndDropOptions {
  /** Called once per pasted or dropped image, with every code in it. */
  onDecoded(image: DecodedImage): void;
  onError?(message: string): void;
  options?: DecodeOptions;
  /** Listen while true (default). */
  enabled?: boolean;
}

export function useImagePasteAndDrop(_options: ImagePasteAndDropOptions): { dragging: boolean } {
  return { dragging: false };
}
