// "Scan from a photo" on iOS and Android: the system photo picker (no library permission
// needed), then the native zxing reader. Web: pickImage.web.ts.
import { File } from 'expo-file-system';
import { launchImageLibraryAsync } from 'expo-image-picker';

import type { DecodeOptions, ScanResult } from '@/core/scan-result';

import { decodeImage } from '../../modules/zxing';
import { SHARED_COPY } from './sharedImages';
import type { DecodedImage, OpenedImage } from './types';

/**
 * Lets the user pick a photo and decodes every code in it; null if they cancel. `onOpened`
 * gets the photo as soon as it is picked, so it can be shown while it is read.
 */
export async function pickAndDecodeImage(
  options?: DecodeOptions,
  onOpened?: (image: OpenedImage) => void
): Promise<DecodedImage | null> {
  const picked = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return null;
  // The picker reports the size with EXIF orientation applied, as the reader's positions are.
  const image: OpenedImage = { uri: asset.uri, width: asset.width, height: asset.height };
  onOpened?.(image);
  const results = await decodeImage(asset.uri, options);
  return { ...image, results };
}

/** Every code in an image shared into the app. */
export function decodeSharedImage(
  image: OpenedImage,
  options?: DecodeOptions
): Promise<ScanResult[]> {
  return decodeImage(image.uri, options);
}

/** Lets go of an image once it is off screen. The picker's copy stays in the cache directory. */
export function releaseImage(uri: string): void {
  if (!uri.includes(SHARED_COPY)) return;
  try {
    new File(uri).delete();
  } catch {
    // The system clears caches itself.
  }
}
