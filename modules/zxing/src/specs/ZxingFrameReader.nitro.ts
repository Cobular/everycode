import type { HybridObject } from 'react-native-nitro-modules';

/** Reader options as the native side receives them (every field set). */
export interface NativeReaderOptions {
  formats: string[];
  tryHarder: boolean;
  tryRotate: boolean;
  tryInvert: boolean;
  tryDownscale: boolean;
  /** 0 keeps zxing's default. */
  maxSymbols: number;
}

/**
 * One decoded symbol as it crosses the worklet boundary. Byte arrays are plain number
 * arrays so the result can be handed from the frame-processor thread to React.
 */
export interface NativeBarcode {
  format: string;
  symbology: string;
  bytes: number[];
  bytesECI: number[];
  text: string;
  contentType: string;
  hasECI: boolean;
  ecLevel: string;
  version: string;
  symbologyIdentifier: string;
  /** -1 when the symbol is not part of a structured append sequence. */
  sequenceSize: number;
  sequenceIndex: number;
  sequenceId: string;
  isMirrored: boolean;
  isInverted: boolean;
  /** x/y pairs: top-left, top-right, bottom-right, bottom-left. */
  position: number[];
  orientation: number;
  /** zxing's `extra()` JSON object. */
  extra: string;
  /** Scan lines that agreed on a linear read; 0 for matrix codes. */
  lineCount: number;
}

/**
 * A zxing-cpp reader that runs synchronously inside a VisionCamera frame processor.
 * Pure C++ on both platforms: it reads the frame's luma plane straight from the
 * ArrayBuffer VisionCamera hands out, without copying it.
 */
export interface ZxingFrameReader extends HybridObject<{ ios: 'c++'; android: 'c++' }> {
  readonly zxingVersion: string;
  /**
   * Decodes an 8-bit luminance plane. `rotation` (0, 90, 180 or 270, clockwise) turns the
   * plane upright first, so positions come back in upright frame pixels.
   */
  readLuminance(
    plane: ArrayBuffer,
    width: number,
    height: number,
    bytesPerRow: number,
    rotation: number,
    options: NativeReaderOptions
  ): NativeBarcode[];
}
