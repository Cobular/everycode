/**
 * The library's data model (DESIGN.md, "Data model"): Code and Scan, plus helpers that build
 * them from a reader's ScanResult. Persistence lives in src/data; this file is pure.
 */
import { latin1Decode } from './bytes';
import { formatIdForScan, storedContentType } from './formats';
import { autoName } from './naming';
import { parseContent } from './parsers';
import type { ParsedType } from './parsers/types';
import type { Point, ScanResult, StructuredAppend } from './scan-result';

export type CodeKind = 'scanned' | 'created';
export type StoredContentType = 'text' | 'binary' | 'gs1' | 'iso15434' | 'mixed';
export type ScanSource = 'camera' | 'photo' | 'paste' | 'share';
export type Quad = [Point, Point, Point, Point];

/** Decoder metadata kept with a scanned code (Detail, "Symbol"). */
export interface SymbolMeta {
  /** The zxing format name the reader reported. */
  zxingFormat?: string;
  version?: string;
  ecLevel?: string;
  mask?: number | null;
  symbologyIdentifier?: string;
  sequence?: StructuredAppend | null;
  mirrored?: boolean;
  inverted?: boolean;
  hasECI?: boolean;
  extra?: Record<string, unknown>;
}

/** bwip-js options a created code was drawn with (Editor, "Symbol"). */
export interface RenderOptions {
  scale?: number;
  /** Error correction, e.g. "M" for QR. */
  eclevel?: string;
  /** Symbol version / size, e.g. "R11x43", "10"; absent for Auto. */
  version?: string;
  /** Bar and background colours as RRGGBB. Codes stay dark on light. */
  barcolor?: string;
  backgroundcolor?: string;
  quietZone?: boolean;
  includetext?: boolean;
  /** Any other bwip-js options the format needs. */
  extra?: Record<string, string | number | boolean>;
}

export interface Code {
  id: string;
  kind: CodeKind;
  /** Registry format id (formats.ts), or "zxing:<name>" for a format the registry lacks. */
  format: string;
  bytes: Uint8Array;
  text: string;
  contentType: StoredContentType;
  eci: number | null;
  symbol: SymbolMeta;
  parsedType: ParsedType;
  /** The user's name; null means use `autoName`. */
  name: string | null;
  /** The automatic name, stored so search and sort can use it. */
  autoName: string;
  notes: string;
  starred: boolean;
  renderOptions: RenderOptions | null;
  /** Set when this code was saved as a copy of another. */
  copiedFromId: string | null;
  /** format + SHA-256 of the bytes: "same code" for merging repeat scans. */
  identity: string;
  scanCount: number;
  lastScannedAt: number | null;
  /** When the code was created, last rescanned or last saved with new content (sorting). */
  lastUsedAt: number;
  createdAt: number;
  updatedAt: number;
}

export interface Scan {
  id: string;
  codeId: string;
  at: number;
  source: ScanSource;
  quad: Quad | null;
}

/** The name to show: the user's, else the automatic one. */
export function displayName(code: Pick<Code, 'name' | 'autoName'>): string {
  return code.name !== null && code.name.trim() !== '' ? code.name : code.autoName;
}

/**
 * The ECI number from zxing's `bytesECI`, where ECI designators appear as a backslash and six
 * digits (a literal backslash is doubled).
 */
export function eciFromBytes(bytesECI: Uint8Array): number | null {
  const s = latin1Decode(bytesECI);
  const m = /(?:^|[^\\])(?:\\\\)*\\(\d{6})/.exec(s);
  return m ? Number(m[1]) : null;
}

export function symbolFromScan(result: ScanResult): SymbolMeta {
  const mask = result.extra?.DataMask;
  return {
    zxingFormat: result.format,
    ...(result.version ? { version: result.version } : {}),
    ...(result.ecLevel ? { ecLevel: result.ecLevel } : {}),
    mask: typeof mask === 'number' ? mask : null,
    symbologyIdentifier: result.symbologyIdentifier,
    sequence: result.sequence,
    mirrored: result.isMirrored,
    inverted: result.isInverted,
    hasECI: result.hasECI,
    extra: result.extra ?? {},
  };
}

/** Parses a code's content: what the Detail screen and naming use. */
export function parseCode(
  code: Pick<Code, 'text' | 'bytes' | 'contentType' | 'format' | 'symbol'>,
  now?: Date
) {
  return parseContent({
    text: code.text,
    bytes: code.bytes,
    contentType: code.contentType,
    format: code.format,
    symbologyIdentifier: code.symbol.symbologyIdentifier,
    now,
  });
}

/** The fields of a new scanned Code (without id, identity and timestamps). */
export function scannedCodeFields(
  result: ScanResult,
  now: Date
): Pick<
  Code,
  'format' | 'bytes' | 'text' | 'contentType' | 'eci' | 'symbol' | 'parsedType' | 'autoName'
> {
  const format = formatIdForScan(result);
  const symbol = symbolFromScan(result);
  const contentType = storedContentType(result.contentType);
  const parsed = parseContent({
    text: result.text,
    bytes: result.bytes,
    contentType,
    format,
    symbologyIdentifier: result.symbologyIdentifier,
    now,
  });
  return {
    format,
    bytes: result.bytes,
    text: result.text,
    contentType,
    eci: result.hasECI ? eciFromBytes(result.bytesECI) : null,
    symbol,
    parsedType: parsed.type,
    autoName: autoName(parsed, result.text, format),
  };
}
