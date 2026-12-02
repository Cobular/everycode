// "Scan from a photo" on iOS and Android: the system photo picker (no library permission
// needed), then the native zxing reader. Web: pickImage.web.ts.
import { launchImageLibraryAsync } from 'expo-image-picker';

import type { DecodeOptions } from '@/core/scan-result';

import { decodeImage } from '../../modules/zxing';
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

/** Lets go of an image once it is off screen. The picker's copy stays in the cache directory. */
export function releaseImage(_uri: string): void {}
