// The scanner every platform shares: a live camera view, camera permission, and decoding
// codes from a photo (and, on web, from a pasted or dropped image). Platform files
// (*.web.ts[x]) implement the same exports for the browser.
export { ScannerView } from './ScannerView';
export { useCameraPermission } from './useCameraPermission';
export { pickAndDecodeImage } from './pickImage';
export { useImagePasteAndDrop, type ImagePasteAndDropOptions } from './useImagePasteAndDrop';
export {
  boundsOf,
  containsPoint,
  frameToView,
  mapCorners,
  mapPoint,
  resultsToBox,
  resultsToView,
  toSvgPoints,
  type Corners,
  type FitMode,
  type FrameToView,
  type Rect,
  type Size,
} from './geometry';
export type {
  CameraInfo,
  CameraPermission,
  CameraPermissionStatus,
  CodeInView,
  DecodedImage,
  OpenedImage,
  ScannerHandle,
  ScannerViewProps,
} from './types';
