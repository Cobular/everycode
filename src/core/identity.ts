/**
 * Code identity and repeat-scan merging (DESIGN.md, "Merge repeats"): "same code" means the
 * same format and the same bytes. Rescanning one adds a Scan to it instead of a new Code.
 */
import { isValidUtf8, latin1Decode, utf8Encode } from './bytes';
import { code39Basic, encodedText, expandUpce, formatIdForScan, getFormat } from './formats';
import { sha256Hex } from './hash';
import type { Code, Quad, RenderOptions, Scan, ScanSource, StoredContentType } from './model';
import { scannedCodeFields } from './model';
import { autoName } from './naming';
import { parseContent } from './parsers';
import type { ScanResult } from './scan-result';

/**
 * The bytes that decide identity. EAN/UPC payloads are normalised to their 13-digit GTIN so a
 * UPC-A read as "036000291452" by one reader and "0036000291452" by another is one code.
 */
export function identityBytes(format: string, bytes: Uint8Array): Uint8Array {
  if (format !== 'upca' && format !== 'upce' && format !== 'hibc-code39') return bytes;
  const s = latin1Decode(bytes);
  // zxing decodes HIBC's "+A…" as Code 39 Full ASCII ("a…"): compare the basic characters.
  if (format === 'hibc-code39') return utf8Encode(code39Basic(s));
  if (format === 'upca' && /^\d{12}$/.test(s)) return utf8Encode(`0${s}`);
  if (format === 'upce' && /^\d{8}$/.test(s)) return utf8Encode(`0${expandUpce(s)}`);
  return bytes;
}

/** Stable key: "<format>:<sha256 of the identity bytes>". */
export function codeIdentity(format: string, bytes: Uint8Array): string {
  return `${format}:${sha256Hex(identityBytes(format, bytes))}`;
}

export interface ScanInput {
  result: ScanResult;
  source: ScanSource;
  /** Epoch milliseconds; defaults to now. */
  at?: number;
}

export type ScanPlan =
  { action: 'insert'; code: Code; scan: Scan } | { action: 'merge'; code: Code; scan: Scan };

export interface PlanOptions {
  /** The "Merge repeat scans" setting (default on). */
  merge?: boolean;
  newId: () => string;
}

function quadOf(result: ScanResult): Quad | null {
  const p = result.position;
  return Array.isArray(p) && p.length === 4
    ? (p.map((pt) => ({ x: pt.x, y: pt.y })) as Quad)
    : null;
}

/** The identity a scan will have once stored: look it up to find a code to merge into. */
export function identityForScan(result: ScanResult): string {
  return codeIdentity(formatIdForScan(result), result.bytes);
}

/**
 * Decides what a scan does to the library and returns the rows to write. `existing` is the
 * library's code with the scan's identity (see `identityForScan`), if any; it is merged into
 * unless merging is off.
 */
export function planScan(
  input: ScanInput,
  existing: Code | undefined,
  options: PlanOptions
): ScanPlan {
  const at = input.at ?? Date.now();
  const fields = scannedCodeFields(input.result, new Date(at));
  const identity = codeIdentity(fields.format, fields.bytes);
  if (existing && existing.identity !== identity) {
    throw new Error('planScan: existing code has a different identity');
  }
  if (existing && options.merge !== false) {
    const code: Code = {
      ...existing,
      scanCount: existing.scanCount + 1,
      lastScannedAt: at,
      lastUsedAt: Math.max(existing.lastUsedAt, at),
    };
    const scan: Scan = {
      id: options.newId(),
      codeId: existing.id,
      at,
      source: input.source,
      quad: quadOf(input.result),
    };
    return { action: 'merge', code, scan };
  }
  const id = options.newId();
  const code: Code = {
    id,
    kind: 'scanned',
    ...fields,
    name: null,
    notes: '',
    starred: false,
    renderOptions: null,
    copiedFromId: null,
    identity,
    scanCount: 1,
    lastScannedAt: at,
    lastUsedAt: at,
    createdAt: at,
    updatedAt: at,
  };
  const scan: Scan = {
    id: options.newId(),
    codeId: id,
    at,
    source: input.source,
    quad: quadOf(input.result),
  };
  return { action: 'insert', code, scan };
}

export interface CreatedInput {
  /** Registry format id. */
  format: string;
  /** The payload as the user edits it (GS1 in "(01)…" form, ISBN with or without dashes). */
  text: string;
  /** Raw bytes for the Raw bytes data type; otherwise derived from the text. */
  bytes?: Uint8Array;
  renderOptions?: RenderOptions | null;
  name?: string | null;
  notes?: string;
}

/** Content fields of a created code: what its symbol encodes, parsed and named. */
export function createdCodeFields(
  input: CreatedInput,
  now: Date
): Pick<
  Code,
  'format' | 'bytes' | 'text' | 'contentType' | 'parsedType' | 'autoName' | 'identity'
> {
  const entry = getFormat(input.format);
  const gs1 = entry?.input.syntax === 'gs1';
  const binary = input.bytes !== undefined && !isValidUtf8(input.bytes);
  const bytes = input.bytes ?? utf8Encode(entry ? encodedText(entry, input.text) : input.text);
  const contentType: StoredContentType = gs1 ? 'gs1' : binary ? 'binary' : 'text';
  const parsed = parseContent({ text: input.text, bytes, contentType, format: input.format, now });
  return {
    format: input.format,
    bytes,
    text: input.text,
    contentType,
    parsedType: parsed.type,
    autoName: autoName(parsed, input.text, input.format),
    identity: codeIdentity(input.format, bytes),
  };
}

/** A new created code (Editor: Save, or Save as copy with `copiedFromId`). */
export function buildCreatedCode(
  input: CreatedInput,
  opts: { id: string; at: number; copiedFromId?: string | null }
): Code {
  return {
    id: opts.id,
    kind: 'created',
    ...createdCodeFields(input, new Date(opts.at)),
    eci: null,
    symbol: {},
    name: input.name?.trim() ? input.name.trim() : null,
    notes: input.notes ?? '',
    starred: false,
    renderOptions: input.renderOptions ?? null,
    copiedFromId: opts.copiedFromId ?? null,
    scanCount: 0,
    lastScannedAt: null,
    lastUsedAt: opts.at,
    createdAt: opts.at,
    updatedAt: opts.at,
  };
}

/** A created code saved in place. Scanned codes are immutable and cannot be updated. */
export function updateCreatedCode(existing: Code, input: CreatedInput, at: number): Code {
  if (existing.kind !== 'created') throw new Error('Scanned codes cannot be edited in place');
  const fields = createdCodeFields(input, new Date(at));
  const contentChanged = fields.identity !== existing.identity || fields.text !== existing.text;
  return {
    ...existing,
    ...fields,
    name: input.name === undefined ? existing.name : input.name?.trim() ? input.name.trim() : null,
    notes: input.notes ?? existing.notes,
    renderOptions: input.renderOptions === undefined ? existing.renderOptions : input.renderOptions,
    lastUsedAt: contentChanged ? at : existing.lastUsedAt,
    updatedAt: at,
  };
}

/** Random RFC 4122 v4 id, using crypto.getRandomValues when the platform has it. */
export function newId(): string {
  const bytes = new Uint8Array(16);
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
