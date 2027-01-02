// Runs Jackalope (packages/jackalope), which reads the codes zxing cannot, on web. It is C++,
// compiled to packages/jackalope/wasm/jackalope.wasm by `bun run build:jackalope`.
// ../../cpp/JackalopeBridge.cpp is the native counterpart of this file.
import type { ScanResult } from '../../../../src/core/scan-result';
import type { NativeReaderOptions } from '../specs/ZxingFrameReader.nitro';
import { toScanResult } from '../toScanResult';
import { readContent, type EncodingSpan } from './content';

/** Format names and their bits in the .wasm (Format in its src/Jackalope.hpp). */
export const JACKALOPE_FORMATS = {
  DotCode: 1,
  HanXin: 2,
  USPSIMb: 4,
  RM4SCC: 8,
  KIX: 16,
  AusPost: 32,
  JapanPost: 64,
} as const;

type JackalopeFormat = keyof typeof JACKALOPE_FORMATS;

const isJackalopeFormat = (name: string): name is JackalopeFormat => name in JACKALOPE_FORMATS;
const ALL_FORMATS = Object.values(JACKALOPE_FORMATS).reduce((all, bit) => all | bit, 0);

/** Splits requested format names into zxing's and a bit set of Jackalope's. No names means all. */
export function splitFormats(names: readonly string[]): { zxing: string[] | null; own: number } {
  if (names.length === 0) return { zxing: [], own: ALL_FORMATS };
  const zxing = names.filter((n) => !isJackalopeFormat(n));
  const own = names.filter(isJackalopeFormat).reduce((bits, n) => bits | JACKALOPE_FORMATS[n], 0);
  // null: nothing for zxing to do. An empty list would mean every format to it.
  return { zxing: zxing.length > 0 ? zxing : null, own };
}

interface Exports {
  memory: WebAssembly.Memory;
  recordSize(): number;
  records(): number;
  pixels(size: number): number;
  read(width: number, height: number, formats: number, flags: number, maxSymbols: number): number;
}

/** Fields per Record in packages/jackalope/wasm/exports.cpp, four bytes each. */
const RECORD_FIELDS = 23;
/** Images larger than this (px) get an instance of their own: a .wasm's memory never shrinks. */
const LARGE_IMAGE = 1 << 21;

let module: WebAssembly.Module | null = null;
let shared: Exports | null = null;

function instantiate(from: WebAssembly.Module): Exports {
  const exports = new WebAssembly.Instance(from).exports as unknown as Exports;
  if (exports.recordSize() !== RECORD_FIELDS * 4) {
    throw new Error('zxing: jackalope.wasm does not match this version of the app.');
  }
  return exports;
}

/**
 * Loads Jackalope from bytes already in hand. A browser without WebAssembly SIMD (Safari
 * before 16.4) goes without them; zxing still reads everything else.
 */
export async function initJackalopeFromBinary(bytes: BufferSource): Promise<void> {
  if (!WebAssembly.validate(bytes)) {
    console.warn('[zxing] no WebAssembly SIMD: DotCode, Han Xin and postal codes are not read.');
    return;
  }
  module = await WebAssembly.compile(bytes);
  shared = instantiate(module);
}

/** Reads the formats in the bit set `formats` from RGBA pixels. */
export function readJackalope(
  image: Pick<ImageData, 'data' | 'width' | 'height'>,
  formats: number,
  options: Pick<NativeReaderOptions, 'tryInvert' | 'tryDownscale' | 'maxSymbols'>
): ScanResult[] {
  if (module === null || shared === null || formats === 0) return [];
  const { width, height, data } = image;
  const wasm = width * height > LARGE_IMAGE ? instantiate(module) : shared;
  const pixels = wasm.pixels(data.length);
  new Uint8Array(wasm.memory.buffer, pixels, data.length).set(data);
  const flags = (options.tryInvert ? 1 : 0) | (options.tryDownscale ? 2 : 0);
  const count = wasm.read(width, height, formats, flags, options.maxSymbols);
  const results: ScanResult[] = [];
  for (let i = 0; i < count; i++) {
    results.push(readRecord(wasm.memory.buffer, wasm.records() + i * RECORD_FIELDS * 4));
  }
  return results;
}

function readRecord(memory: ArrayBuffer, offset: number): ScanResult {
  const view = new DataView(memory, offset, RECORD_FIELDS * 4);
  const int = (field: number) => view.getInt32(field * 4, true);
  const format = (Object.keys(JACKALOPE_FORMATS) as JackalopeFormat[]).find(
    (name) => JACKALOPE_FORMATS[name] === int(0)
  )!;
  const corners = Array.from({ length: 8 }, (_, i) => view.getFloat32((i + 1) * 4, true));
  const [bytesAt, numBytes, spansAt, numSpans, flags] = [
    int(9),
    int(10),
    int(11),
    int(12),
    int(13),
  ];
  const spanFields = new Int32Array(memory, spansAt, numSpans * 3);
  const spans = Array.from({ length: numSpans }, (_, i): EncodingSpan => ({
    eci: spanFields[i * 3]!,
    start: spanFields[i * 3 + 1]!,
    explicit: spanFields[i * 3 + 2] === 1,
  }));
  const [rows, columns, version, ecLevel, mask] = [int(16), int(17), int(18), int(19), int(20)];
  const [sequenceIndex, sequenceSize] = [int(21), int(22)];

  const isGs1 = (flags & 1) !== 0;
  const identifier = (modifier: number) => `]${String.fromCharCode(int(14), modifier)}`;
  // AIM's "with ECI" variants: ]J3 and ]J4 for DotCode, ]h1 for Han Xin.
  const eciOffset = format === 'DotCode' ? 3 : format === 'HanXin' && !isGs1 ? 1 : 0;
  // A copy: the next read overwrites the memory.
  const bytes = new Uint8Array(memory, bytesAt, numBytes).slice();
  const content = readContent({
    bytes,
    spans,
    isGs1,
    identifier: identifier(int(15)),
    identifierWithEci: identifier(int(15) + eciOffset),
  });

  // DotCode has sizes, not versions, like Data Matrix; Han Xin has both versions and levels.
  const versionText = format === 'DotCode' ? `${rows}x${columns}` : version > 0 ? `${version}` : '';
  const ecText = ecLevel > 0 ? `L${ecLevel}` : '';
  const [x0, y0, x1, y1, x2, y2, x3, y3] = corners as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  return toScanResult({
    format,
    symbology: format,
    bytes,
    bytesECI: content.bytesECI,
    text: content.text,
    contentType: content.contentType,
    hasECI: content.hasECI,
    ecLevel: ecText,
    version: versionText,
    symbologyIdentifier: identifier(int(15)),
    sequenceSize: sequenceSize > 0 ? sequenceSize : -1,
    sequenceIndex: sequenceSize > 0 ? sequenceIndex : -1,
    sequenceId: '',
    isMirrored: (flags & 4) !== 0,
    isInverted: (flags & 2) !== 0,
    position: corners.map(Math.round),
    orientation: Math.round((Math.atan2(y1 + y2 - y0 - y3, x1 + x2 - x0 - x3) * 180) / Math.PI),
    extra: JSON.stringify({
      ...(mask >= 0 && { DataMask: mask }),
      ...(versionText && { Version: versionText }),
      ...(ecText && { ECLevel: ecText }),
      ...((flags & 8) !== 0 && { ReaderInit: true }),
    }),
  });
}
