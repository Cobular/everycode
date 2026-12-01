// "Scan from a photo" on iOS and Android: the system photo picker (no library permission
// needed), then the native zxing reader. Web: pickImage.web.ts.
import { launchImageLibraryAsync } from 'expo-image-picker';

import type { DecodeOptions } from '@/core/scan-result';

import { decodeImage } from '../../modules/zxing';
import type { DecodedImage } from './types';

/** Lets the user pick a photo and decodes every code in it; null if they cancel. */
export async function pickAndDecodeImage(options?: DecodeOptions): Promise<DecodedImage | null> {
  const picked = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return null;
  const results = await decodeImage(asset.uri, options);
  return { uri: asset.uri, width: asset.width, height: asset.height, results };
}
