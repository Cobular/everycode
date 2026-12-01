// The native module does not exist on web, where the reader is zxing-wasm (Phase 3). These
// stubs keep shared screens bundling for web.
import type { CameraFrameOutput } from 'react-native-vision-camera';

import type { DecodeOptions, ScanResult } from '../../src/core/scan-result';
import type { UseZxingFrameOutputProps } from './src/useZxingFrameOutput';

export type { FrameSize, UseZxingFrameOutputProps } from './src/useZxingFrameOutput';
export { DEFAULT_DECODE_OPTIONS, resolveOptions, toScanResult } from './src/toScanResult';

const UNSUPPORTED = 'The native zxing module is not available on web.';

export const zxingVersion = '';

export async function decodeImage(_uri: string, _options?: DecodeOptions): Promise<ScanResult[]> {
  throw new Error(UNSUPPORTED);
}

export function createZxingFrameReader(): never {
  throw new Error(UNSUPPORTED);
}

export function uprightRotation(): number {
  return 0;
}

export function useZxingFrameOutput(_props: UseZxingFrameOutputProps): CameraFrameOutput {
  throw new Error(UNSUPPORTED);
}
