// "Scan from a photo" on web: a file input, then zxing-wasm in the reader's worker.
import type { DecodeOptions, ScanResult } from '@/core/scan-result';

import { decodeImageWithSize } from '../../modules/zxing/index.web';
import type { DecodedImage, OpenedImage } from './types';

/**
 * Decodes every code in an image file (picked, pasted or dropped). `onOpened` gets the image
 * first, so it can be shown while it is read; its size is known once it has been read.
 */
export async function decodeImageFile(
  file: Blob,
  options?: DecodeOptions,
  onOpened?: (image: OpenedImage) => void
): Promise<DecodedImage> {
  const uri = URL.createObjectURL(file);
  onOpened?.({ uri, width: 0, height: 0 });
  const { results, width, height } = await decodeImageWithSize(file, options);
  return { uri, width, height, results };
}

/** Nothing is shared into the web app. */
export async function decodeSharedImage(
  _image: OpenedImage,
  _options?: DecodeOptions
): Promise<ScanResult[]> {
  return [];
}

/** Lets go of an image (its blob: URL) once it is off screen. */
export function releaseImage(uri: string): void {
  if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
}

function chooseImageFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    let settled = false;
    const done = (file: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(file);
    };
    input.addEventListener('change', () => done(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => done(null));
    // Safari on iOS only opens inputs that are in the document.
    document.body.appendChild(input);
    input.click();
  });
}

/**
 * Lets the user pick an image and decodes every code in it; null if they cancel. `onOpened`
 * gets the image as soon as it is picked, so it can be shown while it is read.
 */
export async function pickAndDecodeImage(
  options?: DecodeOptions,
  onOpened?: (image: OpenedImage) => void
): Promise<DecodedImage | null> {
  const file = await chooseImageFile();
  return file ? decodeImageFile(file, options, onOpened) : null;
}
