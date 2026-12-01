/**
 * The library's JSON backup (Settings, "Export library…" / "Import…"). Versioned, pure, and
 * self-describing: bytes are Base64, times are ISO 8601.
 */
import { fromBase64, toBase64 } from './bytes';
import { codeIdentity } from './identity';
import type { Code, Quad, Scan, ScanSource, StoredContentType } from './model';
import { PARSED_TYPES, type ParsedType } from './parsers/types';

export const BACKUP_APP = 'everycode';
export const BACKUP_VERSION = 1;

export interface BackupCode {
  id: string;
  kind: Code['kind'];
  format: string;
  bytes: string;
  text: string;
  contentType: StoredContentType;
  eci: number | null;
  symbol: Code['symbol'];
  parsedType: ParsedType;
  name: string | null;
  autoName: string;
  notes: string;
  starred: boolean;
  renderOptions: Code['renderOptions'];
  copiedFromId: string | null;
  createdAt: string;
  updatedAt: string;
  lastUsedAt: string;
}

export interface BackupScan {
  id: string;
  codeId: string;
  at: string;
  source: ScanSource;
  quad: Quad | null;
}

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  codes: BackupCode[];
  scans: BackupScan[];
}

export class BackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupError';
  }
}

const iso = (ms: number) => new Date(ms).toISOString();

export function toBackup(
  codes: readonly Code[],
  scans: readonly Scan[],
  now = new Date()
): BackupFile {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    codes: codes.map((c) => ({
      id: c.id,
      kind: c.kind,
      format: c.format,
      bytes: toBase64(c.bytes),
      text: c.text,
      contentType: c.contentType,
      eci: c.eci,
      symbol: c.symbol,
      parsedType: c.parsedType,
      name: c.name,
      autoName: c.autoName,
      notes: c.notes,
      starred: c.starred,
      renderOptions: c.renderOptions,
      copiedFromId: c.copiedFromId,
      createdAt: iso(c.createdAt),
      updatedAt: iso(c.updatedAt),
      lastUsedAt: iso(c.lastUsedAt),
    })),
    scans: scans.map((s) => ({
      id: s.id,
      codeId: s.codeId,
      at: iso(s.at),
      source: s.source,
      quad: s.quad,
    })),
  };
}

export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2);
}

/** Suggested file name: "everycode-2026-11-30.json". */
export function backupFileName(now = new Date()): string {
  return `everycode-${now.toISOString().slice(0, 10)}.json`;
}

const KINDS = new Set(['scanned', 'created']);
const CONTENT_TYPES = new Set(['text', 'binary', 'gs1', 'iso15434', 'mixed']);
const SOURCES = new Set(['camera', 'photo', 'paste', 'share']);

function str(v: unknown, what: string): string {
  if (typeof v !== 'string') throw new BackupError(`${what} is missing`);
  return v;
}

function time(v: unknown, what: string): number {
  const t = Date.parse(str(v, what));
  if (Number.isNaN(t)) throw new BackupError(`${what} is not a date`);
  return t;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Reads a backup (a JSON string or an already-parsed object) into Codes and Scans, checking
 * every field. Scan counts and identities are recomputed rather than trusted.
 */
export function parseBackup(input: string | unknown): { codes: Code[]; scans: Scan[] } {
  let raw: unknown = input;
  if (typeof input === 'string') {
    try {
      raw = JSON.parse(input);
    } catch {
      throw new BackupError('Not a JSON file');
    }
  }
  if (!isRecord(raw) || raw.app !== BACKUP_APP) throw new BackupError('Not an Everycode backup');
  if (typeof raw.version !== 'number' || raw.version < 1)
    throw new BackupError('Unknown backup version');
  if (raw.version > BACKUP_VERSION) {
    throw new BackupError('This backup is from a newer version of Everycode');
  }
  if (!Array.isArray(raw.codes) || !Array.isArray(raw.scans))
    throw new BackupError('Backup is incomplete');

  const scans: Scan[] = raw.scans.map((s: unknown, i: number) => {
    if (!isRecord(s)) throw new BackupError(`Scan ${i + 1} is invalid`);
    const source = str(s.source, `Scan ${i + 1} source`);
    if (!SOURCES.has(source)) throw new BackupError(`Scan ${i + 1} source is invalid`);
    return {
      id: str(s.id, `Scan ${i + 1} id`),
      codeId: str(s.codeId, `Scan ${i + 1} code`),
      at: time(s.at, `Scan ${i + 1} time`),
      source: source as ScanSource,
      quad: Array.isArray(s.quad) && s.quad.length === 4 ? (s.quad as Quad) : null,
    };
  });
  const counts = new Map<string, { n: number; last: number }>();
  for (const s of scans) {
    const c = counts.get(s.codeId) ?? { n: 0, last: 0 };
    counts.set(s.codeId, { n: c.n + 1, last: Math.max(c.last, s.at) });
  }

  const codes: Code[] = raw.codes.map((c: unknown, i: number) => {
    const what = `Code ${i + 1}`;
    if (!isRecord(c)) throw new BackupError(`${what} is invalid`);
    const kind = str(c.kind, `${what} kind`);
    if (!KINDS.has(kind)) throw new BackupError(`${what} kind is invalid`);
    const contentType = str(c.contentType, `${what} content type`);
    if (!CONTENT_TYPES.has(contentType)) throw new BackupError(`${what} content type is invalid`);
    const parsedType = str(c.parsedType, `${what} type`) as ParsedType;
    if (!PARSED_TYPES.includes(parsedType)) throw new BackupError(`${what} type is invalid`);
    let bytes: Uint8Array;
    try {
      bytes = fromBase64(str(c.bytes, `${what} bytes`));
    } catch (e) {
      if (e instanceof BackupError) throw e;
      throw new BackupError(`${what} bytes are not Base64`);
    }
    const id = str(c.id, `${what} id`);
    const format = str(c.format, `${what} format`);
    const createdAt = time(c.createdAt, `${what} created time`);
    const count = counts.get(id);
    return {
      id,
      kind: kind as Code['kind'],
      format,
      bytes,
      text: str(c.text, `${what} text`),
      contentType: contentType as StoredContentType,
      eci: typeof c.eci === 'number' ? c.eci : null,
      symbol: isRecord(c.symbol) ? (c.symbol as Code['symbol']) : {},
      parsedType,
      name: typeof c.name === 'string' ? c.name : null,
      autoName: typeof c.autoName === 'string' ? c.autoName : '',
      notes: typeof c.notes === 'string' ? c.notes : '',
      starred: c.starred === true,
      renderOptions: isRecord(c.renderOptions) ? (c.renderOptions as Code['renderOptions']) : null,
      copiedFromId: typeof c.copiedFromId === 'string' ? c.copiedFromId : null,
      identity: codeIdentity(format, bytes),
      scanCount: count?.n ?? 0,
      lastScannedAt: count ? count.last : null,
      lastUsedAt: typeof c.lastUsedAt === 'string' ? time(c.lastUsedAt, `${what} time`) : createdAt,
      createdAt,
      updatedAt: typeof c.updatedAt === 'string' ? time(c.updatedAt, `${what} time`) : createdAt,
    };
  });
  const ids = new Set(codes.map((c) => c.id));
  const orphan = scans.find((s) => !ids.has(s.codeId));
  if (orphan) throw new BackupError('A scan refers to a missing code');
  return { codes, scans };
}
