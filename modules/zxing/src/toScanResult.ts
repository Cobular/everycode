import type { ContentType, DecodeOptions, Point, ScanResult } from '../../../src/core/scan-result';
import type { NativeReaderOptions } from './specs/ZxingFrameReader.nitro';

/**
 * A decoded symbol as either native side hands it over: the Expo module (bytes as
 * Uint8Array) or the Nitro frame reader (bytes as number arrays).
 */
export interface RawBarcode {
  format: string;
  symbology: string;
  bytes: Uint8Array | ArrayBuffer | readonly number[];
  bytesECI: Uint8Array | ArrayBuffer | readonly number[];
  text: string;
  contentType: string;
  hasECI: boolean;
  ecLevel: string;
  version: string;
  symbologyIdentifier: string;
  sequenceSize: number;
  sequenceIndex: number;
  sequenceId: string;
  isMirrored: boolean;
  isInverted: boolean;
  /** x/y pairs: top-left, top-right, bottom-right, bottom-left. */
  position: readonly number[];
  orientation: number;
  /** zxing's `extra()` JSON object, as a string. */
  extra: string;
  /** Scan lines that agreed on a linear read; 0 for matrix codes. */
  lineCount?: number;
}

const CONTENT_TYPES: readonly ContentType[] = [
  'Text',
  'Binary',
  'Mixed',
  'GS1',
  'ISO15434',
  'UnknownECI',
];

/** zxing's own defaults: every readable format, every "try" enabled. */
export const DEFAULT_DECODE_OPTIONS: NativeReaderOptions = {
  formats: [],
  tryHarder: true,
  tryRotate: true,
  tryInvert: true,
  tryDownscale: true,
  maxSymbols: 0,
};

export function resolveOptions(options: DecodeOptions | undefined): NativeReaderOptions {
  return {
    formats: options?.formats ?? DEFAULT_DECODE_OPTIONS.formats,
    tryHarder: options?.tryHarder ?? DEFAULT_DECODE_OPTIONS.tryHarder,
    tryRotate: options?.tryRotate ?? DEFAULT_DECODE_OPTIONS.tryRotate,
    tryInvert: options?.tryInvert ?? DEFAULT_DECODE_OPTIONS.tryInvert,
    tryDownscale: options?.tryDownscale ?? DEFAULT_DECODE_OPTIONS.tryDownscale,
    maxSymbols: Math.max(0, Math.min(255, Math.floor(options?.maxSymbols ?? 0))),
  };
}

function toBytes(value: RawBarcode['bytes']): Uint8Array {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return Uint8Array.from(value);
}

function toContentType(value: string): ContentType {
  return (CONTENT_TYPES as readonly string[]).includes(value) ? (value as ContentType) : 'Binary';
}

function toPosition(values: readonly number[]): [Point, Point, Point, Point] {
  const at = (i: number): Point => ({ x: values[i * 2] ?? 0, y: values[i * 2 + 1] ?? 0 });
  return [at(0), at(1), at(2), at(3)];
}

function toExtra(json: string): Record<string, unknown> {
  if (!json) return {};
  try {
    const parsed: unknown = JSON.parse(json);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/**
 * zxing appends an EAN-2/EAN-5 add-on to the digits with no separator ("978157145244390000").
 * The text keeps it apart, as printed under the code ("9781571452443 90000"), which is the form
 * the parsers and bwip-js read. The bytes stay as zxing gave them.
 */
function addOnText(text: string, extra: Record<string, unknown>): string {
  const addOn = extra.EanAddOn;
  if (typeof addOn !== 'string' || !addOn || !/^\d+$/.test(text)) return text;
  if (text.length <= addOn.length || !text.endsWith(addOn)) return text;
  return `${text.slice(0, -addOn.length)} ${addOn}`;
}

export function toScanResult(raw: RawBarcode): ScanResult {
  const inSequence = raw.sequenceSize > -1 && raw.sequenceIndex > -1;
  const extra = toExtra(raw.extra);
  return {
    format: raw.format,
    symbology: raw.symbology,
    bytes: toBytes(raw.bytes),
    bytesECI: toBytes(raw.bytesECI),
    text: addOnText(raw.text, extra),
    contentType: toContentType(raw.contentType),
    hasECI: raw.hasECI,
    ecLevel: raw.ecLevel,
    version: raw.version,
    symbologyIdentifier: raw.symbologyIdentifier,
    sequence: inSequence
      ? { size: raw.sequenceSize, index: raw.sequenceIndex, id: raw.sequenceId }
      : null,
    isMirrored: raw.isMirrored,
    isInverted: raw.isInverted,
    position: toPosition(raw.position),
    orientation: raw.orientation,
    extra,
    lineCount: raw.lineCount ?? 0,
  };
}
