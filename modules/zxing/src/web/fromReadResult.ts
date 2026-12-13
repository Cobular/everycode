// zxing-wasm ReadResult → the shared ScanResult. Goes through the same toScanResult as the
// native readers, so web and native produce identical shapes field for field.
import type { ReaderOptions, ReadInputBarcodeFormat, ReadResult } from 'zxing-wasm/reader';

import type { DecodeOptions, ScanResult } from '../../../../src/core/scan-result';
import { resolveOptions, toScanResult, type RawBarcode } from '../toScanResult';

/** The fields of zxing-wasm's ReadResult that the mapping reads. */
export type WasmReadResult = Pick<
  ReadResult,
  | 'format'
  | 'symbology'
  | 'bytes'
  | 'bytesECI'
  | 'text'
  | 'contentType'
  | 'hasECI'
  | 'ecLevel'
  | 'version'
  | 'symbologyIdentifier'
  | 'sequenceSize'
  | 'sequenceIndex'
  | 'sequenceId'
  | 'isMirrored'
  | 'isInverted'
  | 'position'
  | 'rotation'
  | 'extra'
  | 'lineCount'
>;

/** The RawBarcode the native readers hand over, built from a zxing-wasm result. */
export function toRawBarcode(r: WasmReadResult): RawBarcode {
  const { topLeft, topRight, bottomRight, bottomLeft } = r.position;
  return {
    format: r.format,
    symbology: r.symbology,
    bytes: r.bytes,
    bytesECI: r.bytesECI,
    text: r.text,
    contentType: r.contentType,
    hasECI: r.hasECI,
    ecLevel: r.ecLevel,
    version: r.version,
    symbologyIdentifier: r.symbologyIdentifier,
    sequenceSize: r.sequenceSize,
    sequenceIndex: r.sequenceIndex,
    sequenceId: r.sequenceId,
    isMirrored: r.isMirrored,
    isInverted: r.isInverted,
    // Same order as the native readers: top-left, top-right, bottom-right, bottom-left.
    position: [
      topLeft.x,
      topLeft.y,
      topRight.x,
      topRight.y,
      bottomRight.x,
      bottomRight.y,
      bottomLeft.x,
      bottomLeft.y,
    ],
    orientation: r.rotation,
    extra: r.extra,
    lineCount: r.lineCount,
  };
}

export function fromReadResult(r: WasmReadResult): ScanResult {
  return toScanResult(toRawBarcode(r));
}

/**
 * zxing-wasm reader options with the same defaults as the native module: every readable
 * format, every "try" on, and zxing-cpp's own defaults for everything else (HRI text,
 * LocalAverage binarizer), plus EAN add-ons read. `maxSymbols` 0 means zxing's maximum (255).
 */
export function toWasmReaderOptions(options: DecodeOptions | undefined): ReaderOptions {
  const o = resolveOptions(options);
  return {
    formats: o.formats as ReadInputBarcodeFormat[],
    tryHarder: o.tryHarder,
    tryRotate: o.tryRotate,
    tryInvert: o.tryInvert,
    tryDownscale: o.tryDownscale,
    maxNumberOfSymbols: o.maxSymbols === 0 ? 255 : o.maxSymbols,
    eanAddOnSymbol: 'Read',
    returnErrors: false,
  };
}

/** Scales a result's corner points, for images decoded at a reduced size. */
export function scaleResult(result: ScanResult, factor: number): ScanResult {
  if (factor === 1) return result;
  const [a, b, c, d] = result.position;
  const s = (p: { x: number; y: number }) => ({ x: p.x * factor, y: p.y * factor });
  return { ...result, position: [s(a), s(b), s(c), s(d)] };
}
