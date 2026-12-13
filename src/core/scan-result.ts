/**
 * The one result shape every reader produces: zxing-wasm on web and the native
 * zxing-cpp module on iOS/Android. Field names follow zxing-cpp's Barcode API so both
 * readers map 1:1. Everything downstream (parsers, store, Detail screen) consumes this.
 */

export interface Point {
  x: number;
  y: number;
}

export type ContentType = 'Text' | 'Binary' | 'Mixed' | 'GS1' | 'ISO15434' | 'UnknownECI';

export interface StructuredAppend {
  /** Total symbols in the sequence. */
  size: number;
  /** Zero-based index of this symbol. */
  index: number;
  /** Sequence id shared by all symbols ('' if the format has none). */
  id: string;
}

export interface ScanResult {
  /** zxing format name, e.g. "QRCode", "MicroQRCode", "RMQRCode", "EAN13", "DataBarExp". */
  format: string;
  /** zxing symbology root, e.g. "QRCode", "EANUPC", "DataBar". */
  symbology: string;
  /** Raw payload bytes, without ECI designators. */
  bytes: Uint8Array;
  /**
   * zxing's `bytesECI`: the symbology identifier (e.g. "]Q1") followed by the payload with any
   * ECI designators kept. It always carries that prefix, even when there is no ECI.
   */
  bytesECI: Uint8Array;
  /** zxing's decoded text (its own charset handling applied). */
  text: string;
  contentType: ContentType;
  hasECI: boolean;
  /** Error-correction level as zxing reports it ("M", "16%", "5"…); '' when not applicable. */
  ecLevel: string;
  /** Symbol version / size as zxing reports it ("4", "M2", "R11x43", "20x20"); '' when not applicable. */
  version: string;
  /** AIM symbology identifier, e.g. "]Q1", "]C1", "]d2". */
  symbologyIdentifier: string;
  /** Structured append info, or null when the symbol is not part of a sequence. */
  sequence: StructuredAppend | null;
  isMirrored: boolean;
  isInverted: boolean;
  /** Corner points in source-image pixels: top-left, top-right, bottom-right, bottom-left. */
  position: [Point, Point, Point, Point];
  /** Rotation of the symbol in degrees. */
  orientation: number;
  /** zxing's per-format `extra` JSON, parsed (e.g. { DataMask: 5, ECLevel: "M", Version: "4" }). */
  extra: Record<string, unknown>;
  /**
   * How many scan lines agreed on a linear (1D) read; 0 for matrix codes. Missing on results
   * saved before readers reported it.
   */
  lineCount?: number;
}

export interface DecodeOptions {
  /** zxing format names to look for; empty or undefined means all readable formats. */
  formats?: string[];
  tryHarder?: boolean;
  tryRotate?: boolean;
  tryInvert?: boolean;
  tryDownscale?: boolean;
  /** Maximum symbols to return per image or frame. */
  maxSymbols?: number;
}
