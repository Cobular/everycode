import { NativeModule, requireNativeModule } from 'expo';

import type { DecodeOptions, ScanResult } from '../../../src/core/scan-result';
import { settleReads } from '../../../src/core/settle-reads';
import type { NativeReaderOptions } from './specs/ZxingFrameReader.nitro';
import { resolveOptions, toScanResult, type RawBarcode } from './toScanResult';

declare class ZxingNativeModule extends NativeModule {
  readonly zxingVersion: string;
  imageSize(uri: string): Promise<[number, number]>;
  decodeImage(uri: string, options: NativeReaderOptions): Promise<RawBarcode[]>;
}

const Zxing = requireNativeModule<ZxingNativeModule>('Zxing');

/** The zxing-cpp version compiled into the app, e.g. "3.2.0". */
export const zxingVersion: string = Zxing.zxingVersion;

/** An image's size as displayed: what the positions of its codes refer to. Rejects if unreadable. */
export async function imageSize(uri: string): Promise<{ width: number; height: number }> {
  const [width, height] = await Zxing.imageSize(uri);
  return { width, height };
}

/**
 * Decodes every symbol in a still image (a `file://` URI on iOS; `file://` or `content://`
 * on Android). EXIF orientation is applied first, so positions are in the pixels of the
 * image as displayed. All readable formats and every "try" option are on by default.
 */
export async function decodeImage(uri: string, options?: DecodeOptions): Promise<ScanResult[]> {
  const raw = await Zxing.decodeImage(uri, resolveOptions(options));
  return settleReads(raw.map(toScanResult));
}
