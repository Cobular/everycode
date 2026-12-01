// "Scan from a photo" on web: a file input, then zxing-wasm in the reader's worker.
import type { DecodeOptions } from '@/core/scan-result';

import { decodeImageWithSize } from '../../modules/zxing/index.web';
import type { DecodedImage } from './types';

/** Decodes every code in an image file (picked, pasted or dropped). */
export async function decodeImageFile(file: Blob, options?: DecodeOptions): Promise<DecodedImage> {
  const { results, width, height } = await decodeImageWithSize(file, options);
  return { uri: URL.createObjectURL(file), width, height, results };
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

/** Lets the user pick an image and decodes every code in it; null if they cancel. */
export async function pickAndDecodeImage(options?: DecodeOptions): Promise<DecodedImage | null> {
  const file = await chooseImageFile();
  return file ? decodeImageFile(file, options) : null;
}
