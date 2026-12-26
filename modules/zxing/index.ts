// Native zxing-cpp reader (iOS and Android). The web reader is zxing-wasm (Phase 3).
export { decodeImage, imageSize, zxingVersion } from './src/decodeImage';
export {
  createZxingFrameReader,
  uprightRotation,
  useZxingFrameOutput,
  type FrameSize,
  type UseZxingFrameOutputProps,
} from './src/useZxingFrameOutput';
export { DEFAULT_DECODE_OPTIONS, resolveOptions, toScanResult } from './src/toScanResult';
