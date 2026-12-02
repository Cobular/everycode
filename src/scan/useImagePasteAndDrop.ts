// Paste and drop of images is a web (wide layout) feature; on iOS and Android this hook does
// nothing. Web: useImagePasteAndDrop.web.ts.
import type { DecodeOptions } from '@/core/scan-result';

import type { DecodedImage, OpenedImage } from './types';

export interface ImagePasteAndDropOptions {
  /**
   * A lone pasted or dropped image as soon as it is opened, before it is read. Images that
   * arrive several at once are only read.
   */
  onOpened?(image: OpenedImage): void;
  /** Called once per pasted or dropped image, with every code in it; `opened` if onOpened had it. */
  onDecoded(image: DecodedImage, opened: boolean): void;
  /** Reading an image failed; `image` is the one opened for it, if it got that far. */
  onError?(message: string, image?: OpenedImage): void;
  options?: DecodeOptions;
  /** Takes a paste or drop of this many images (default: any); others are left to other listeners. */
  accepts?(count: number): boolean;
  /** Listen while true (default). */
  enabled?: boolean;
}

export function useImagePasteAndDrop(_options: ImagePasteAndDropOptions): { dragging: boolean } {
  return { dragging: false };
}
