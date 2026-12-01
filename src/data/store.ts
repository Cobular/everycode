/**
 * The library repository: Codes and their Scans in SQLite. Every write goes through here.
 * Decisions (merging, naming, identity) come from src/core; this file only maps rows.
 */
import {
  type BackupFile,
  buildCreatedCode,
  type Code,
  type CodeGroup,
  type CreatedInput,
  groupByDate,
  identityForScan,
  type LibraryFilter,
  libraryFilter,
  type LibraryFilterId,
  type LibrarySort,
  newId as defaultNewId,
  parseBackup,
  planScan,
  type Scan,
  type ScanInput,
  toBackup,
  updateCreatedCode,
} from '../core';

import type { SqlDriver, SqlValue } from './driver';
import { migrate } from './schema';

interface CodeRow {
  id: string;
  kind: string;
  format: string;
  bytes: Uint8Array;
  text: string;
  content_type: string;
  eci: number | null;
  symbol: string;
  parsed_type: string;
  name: string | null;
  auto_name: string;
  notes: string;
  starred: number;
  render_options: string | null;
  copied_from_id: string | null;
  identity: string;
  scan_count: number;
  last_scanned_at: number | null;
  last_used_at: number;
  created_at: number;
  updated_at: number;
}

interface ScanRow {
  id: string;
  code_id: string;
  at: number;
  source: string;
  quad: string | null;
}

const CODE_COLUMNS = [
  'id',
  'kind',
  'format',
  'bytes',
  'text',
  'content_type',
  'eci',
  'symbol',
  'parsed_type',
  'name',
  'auto_name',
  'notes',
  'starred',
  'render_options',
  'copied_from_id',
  'identity',
  'scan_count',
  'last_scanned_at',
  'last_used_at',
  'created_at',
  'updated_at',
] as const;

function toBytes(v: unknown): Uint8Array {
  if (v instanceof Uint8Array) return new Uint8Array(v);
  if (Array.isArray(v)) return Uint8Array.from(v as number[]);
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  return new Uint8Array();
}

function fromRow(r: CodeRow): Code {
  return {
    id: r.id,
    kind: r.kind as Code['kind'],
    format: r.format,
    bytes: toBytes(r.bytes),
    text: r.text,
    contentType: r.content_type as Code['contentType'],
    eci: r.eci,
    symbol: JSON.parse(r.symbol || '{}'),
    parsedType: r.parsed_type as Code['parsedType'],
    name: r.name,
    autoName: r.auto_name,
    notes: r.notes,
    starred: r.starred === 1,
    renderOptions: r.render_options ? JSON.parse(r.render_options) : null,
    copiedFromId: r.copied_from_id,
    identity: r.identity,
    scanCount: r.scan_count,
    lastScannedAt: r.last_scanned_at,
    lastUsedAt: r.last_used_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function toParams(c: Code): SqlValue[] {
  return [
    c.id,
    c.kind,
    c.format,
    c.bytes,
    c.text,
    c.contentType,
    c.eci,
    JSON.stringify(c.symbol ?? {}),
    c.parsedType,
    c.name,
    c.autoName,
    c.notes,
    c.starred ? 1 : 0,
    c.renderOptions ? JSON.stringify(c.renderOptions) : null,
    c.copiedFromId,
    c.identity,
    c.scanCount,
    c.lastScannedAt,
    c.lastUsedAt,
    c.createdAt,
    c.updatedAt,
  ];
}

function scanFromRow(r: ScanRow): Scan {
  return {
    id: r.id,
    codeId: r.code_id,
    at: r.at,
    source: r.source as Scan['source'],
    quad: r.quad ? JSON.parse(r.quad) : null,
  };
}

const INSERT_CODE = `INSERT INTO codes (${CODE_COLUMNS.join(', ')}) VALUES (${CODE_COLUMNS.map(() => '?').join(', ')})`;
const UPDATE_CODE = `UPDATE codes SET ${CODE_COLUMNS.slice(1)
  .map((c) => `${c} = ?`)
  .join(', ')} WHERE id = ?`;
const INSERT_SCAN = 'INSERT INTO scans (id, code_id, at, source, quad) VALUES (?, ?, ?, ?, ?)';

export interface ListOptions {
  search?: string;
  filter?: LibraryFilterId | LibraryFilter;
  sort?: LibrarySort;
  /** Reference time for the date groups. */
  now?: Date;
  limit?: number;
}

export interface ListResult {
  codes: Code[];
  /** Date groups for the recent/oldest sorts; one untitled group otherwise. */
  groups: CodeGroup<Code>[];
}

export type FilterCounts = Record<LibraryFilterId, number>;

export interface ScanOutcome {
  code: Code;
  scan: Scan;
  /** True when the scan was added to a code already in the library. */
  merged: boolean;
}

export interface ImportResult {
  codesAdded: number;
  codesUpdated: number;
  scansAdded: number;
}

export interface StoreOptions {
  newId?: () => string;
  /** Clock in epoch milliseconds (tests pin it). */
  now?: () => number;
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export class CodeStore {
  private readonly newId: () => string;
  private readonly now: () => number;

  private constructor(
    readonly db: SqlDriver,
    options: StoreOptions
  ) {
    this.newId = options.newId ?? defaultNewId;
    this.now = options.now ?? Date.now;
  }

  /** Opens the store, migrating the schema first. */
  static async open(db: SqlDriver, options: StoreOptions = {}): Promise<CodeStore> {
    await migrate(db);
    return new CodeStore(db, options);
  }

  // Reads ----------------------------------------------------------------------------------

  async getCode(id: string): Promise<Code | undefined> {
    const row = await this.db.get<CodeRow>('SELECT * FROM codes WHERE id = ?', [id]);
    return row ? fromRow(row) : undefined;
  }

  /** The library's code with this identity: a scanned one first, else the latest created. */
  async findByIdentity(identity: string): Promise<Code | undefined> {
    const row = await this.db.get<CodeRow>(
      `SELECT * FROM codes WHERE identity = ?
       ORDER BY kind = 'scanned' DESC, last_used_at DESC LIMIT 1`,
      [identity]
    );
    return row ? fromRow(row) : undefined;
  }

  /** A code's scan history, newest first. */
  async getScans(codeId: string): Promise<Scan[]> {
    const rows = await this.db.all<ScanRow>(
      'SELECT * FROM scans WHERE code_id = ? ORDER BY at DESC, rowid DESC',
      [codeId]
    );
    return rows.map(scanFromRow);
  }

  async listCodes(options: ListOptions = {}): Promise<ListResult> {
    const filter =
      typeof options.filter === 'object' ? options.filter : libraryFilter(options.filter ?? 'all');
    const where: string[] = [];
    const params: SqlValue[] = [];
    if (filter.kind) {
      where.push('kind = ?');
      params.push(filter.kind);
    }
    if (filter.starred) where.push('starred = 1');
    if (filter.types?.length) {
      where.push(`parsed_type IN (${filter.types.map(() => '?').join(', ')})`);
      params.push(...filter.types);
    }
    const q = options.search?.trim();
    if (q) {
      const like = `%${escapeLike(q)}%`;
      where.push(
        `(text LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\' OR auto_name LIKE ? ESCAPE '\\' OR notes LIKE ? ESCAPE '\\')`
      );
      params.push(like, like, like, like);
    }
    const sort = options.sort ?? 'recent';
    const order = {
      recent: 'last_used_at DESC, created_at DESC',
      oldest: 'last_used_at ASC, created_at ASC',
      name: "COALESCE(NULLIF(TRIM(name), ''), auto_name) COLLATE NOCASE ASC, last_used_at DESC",
      'most-scanned': 'scan_count DESC, last_used_at DESC',
    }[sort];
    let sql = `SELECT * FROM codes${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order}`;
    if (options.limit !== undefined) {
      sql += ' LIMIT ?';
      params.push(options.limit);
    }
    const codes = (await this.db.all<CodeRow>(sql, params)).map(fromRow);
    const groups =
      sort === 'recent' || sort === 'oldest'
        ? groupByDate(codes, (c) => c.lastUsedAt, options.now ?? new Date(this.now()))
        : codes.length
          ? [{ title: '', items: codes }]
          : [];
    return { codes, groups };
  }

  /** Counts for the filter chips and the wide layout's sidebar. */
  async counts(): Promise<FilterCounts> {
    const row = await this.db.get<Record<string, number | null>>(
      `SELECT COUNT(*) AS all_count,
        SUM(kind = 'scanned') AS scanned, SUM(kind = 'created') AS created,
        SUM(starred = 1) AS starred, SUM(parsed_type = 'wifi') AS wifi,
        SUM(parsed_type = 'url') AS links, SUM(parsed_type IN ('gs1', 'isbn')) AS products
       FROM codes`
    );
    const n = (k: string) => Number(row?.[k] ?? 0);
    return {
      all: n('all_count'),
      scanned: n('scanned'),
      created: n('created'),
      starred: n('starred'),
      wifi: n('wifi'),
      links: n('links'),
      products: n('products'),
    };
  }

  // Writes ---------------------------------------------------------------------------------

  /**
   * Saves a scan (DESIGN.md, "Auto-save" and "Merge repeats"): a code already in the library
   * gains a Scan and a higher count; otherwise a new scanned code is added.
   */
  async insertScan(input: ScanInput, options: { merge?: boolean } = {}): Promise<ScanOutcome> {
    const at = input.at ?? this.now();
    return this.db.transaction(async () => {
      const merge = options.merge !== false;
      const existing = merge ? await this.findByIdentity(identityForScan(input.result)) : undefined;
      const plan = planScan({ ...input, at }, existing, { merge, newId: this.newId });
      if (plan.action === 'merge') {
        await this.writeCode(plan.code, 'update');
      } else {
        await this.writeCode(plan.code, 'insert');
      }
      await this.writeScan(plan.scan);
      return { code: plan.code, scan: plan.scan, merged: plan.action === 'merge' };
    });
  }

  /**
   * Saves from the Editor. With `id`, updates that created code in place; without, adds a new
   * one. Scanned codes are immutable: editing one must use `saveAsCopy`.
   */
  async saveCreated(input: CreatedInput & { id?: string }): Promise<Code> {
    const at = this.now();
    return this.db.transaction(async () => {
      if (input.id) {
        const existing = await this.getCode(input.id);
        if (!existing) throw new Error('Code not found');
        const code = updateCreatedCode(existing, input, at);
        await this.writeCode(code, 'update');
        return code;
      }
      const code = buildCreatedCode(input, { id: this.newId(), at });
      await this.writeCode(code, 'insert');
      return code;
    });
  }

  /** Editor "Save as copy": a new created code that remembers its source. */
  async saveAsCopy(sourceId: string, input: CreatedInput): Promise<Code> {
    const at = this.now();
    return this.db.transaction(async () => {
      const source = await this.getCode(sourceId);
      if (!source) throw new Error('Code not found');
      const code = buildCreatedCode(
        { ...input, notes: input.notes ?? source.notes },
        { id: this.newId(), at, copiedFromId: source.id }
      );
      await this.writeCode(code, 'insert');
      return code;
    });
  }

  /** Renames a code; null or blank returns it to its automatic name. */
  async rename(id: string, name: string | null): Promise<void> {
    const value = name !== null && name.trim() !== '' ? name.trim() : null;
    await this.db.run('UPDATE codes SET name = ?, updated_at = ? WHERE id = ?', [
      value,
      this.now(),
      id,
    ]);
  }

  async setNotes(id: string, notes: string): Promise<void> {
    await this.db.run('UPDATE codes SET notes = ?, updated_at = ? WHERE id = ?', [
      notes,
      this.now(),
      id,
    ]);
  }

  async setStarred(id: string, starred: boolean): Promise<void> {
    await this.db.run('UPDATE codes SET starred = ?, updated_at = ? WHERE id = ?', [
      starred ? 1 : 0,
      this.now(),
      id,
    ]);
  }

  /** Deletes a code and its scan history. */
  async deleteCode(id: string): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.run('DELETE FROM scans WHERE code_id = ?', [id]);
      await this.db.run('DELETE FROM codes WHERE id = ?', [id]);
    });
  }

  /** Settings, "Delete all codes…". */
  async deleteAll(): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.run('DELETE FROM scans');
      await this.db.run('DELETE FROM codes');
    });
  }

  // Backup ---------------------------------------------------------------------------------

  /** The whole library as a backup, or only the codes in `ids` (Library, Select → Export). */
  async exportBackup(now = new Date(this.now()), ids?: readonly string[]): Promise<BackupFile> {
    const only = ids
      ? ` WHERE ${ids.length ? `id IN (${ids.map(() => '?').join(', ')})` : '0'}`
      : '';
    const onlyScans = ids
      ? ` WHERE ${ids.length ? `code_id IN (${ids.map(() => '?').join(', ')})` : '0'}`
      : '';
    const codes = (
      await this.db.all<CodeRow>(`SELECT * FROM codes${only} ORDER BY created_at, id`, [
        ...(ids ?? []),
      ])
    ).map(fromRow);
    const scans = (
      await this.db.all<ScanRow>(`SELECT * FROM scans${onlyScans} ORDER BY at, id`, [
        ...(ids ?? []),
      ])
    ).map(scanFromRow);
    return toBackup(codes, scans, now);
  }

  /**
   * Imports a backup. 'merge' keeps the library, adding codes it lacks, updating codes the
   * backup has newer copies of, and adding missing scans; 'replace' empties the library first.
   */
  async importBackup(
    input: string | unknown,
    mode: 'merge' | 'replace' = 'merge'
  ): Promise<ImportResult> {
    const backup = parseBackup(input);
    return this.db.transaction(async () => {
      if (mode === 'replace') {
        await this.db.run('DELETE FROM scans');
        await this.db.run('DELETE FROM codes');
      }
      const result: ImportResult = { codesAdded: 0, codesUpdated: 0, scansAdded: 0 };
      // Parents before copies, so copied_from_id references resolve.
      const ordered = [...backup.codes].sort((a, b) => a.createdAt - b.createdAt);
      const ids = new Set(ordered.map((c) => c.id));
      for (const code of ordered) {
        const local = await this.getCode(code.id);
        const row = {
          ...code,
          copiedFromId:
            code.copiedFromId &&
            (ids.has(code.copiedFromId) || (await this.getCode(code.copiedFromId)))
              ? code.copiedFromId
              : null,
        };
        if (!local) {
          await this.writeCode(row, 'insert');
          result.codesAdded++;
        } else if (code.updatedAt > local.updatedAt) {
          await this.writeCode(row, 'update');
          result.codesUpdated++;
        }
      }
      for (const scan of backup.scans) {
        const r = await this.db.run(
          'INSERT OR IGNORE INTO scans (id, code_id, at, source, quad) VALUES (?, ?, ?, ?, ?)',
          [scan.id, scan.codeId, scan.at, scan.source, scan.quad ? JSON.stringify(scan.quad) : null]
        );
        result.scansAdded += r.changes;
      }
      await this.db.run(
        `UPDATE codes SET
           scan_count = (SELECT COUNT(*) FROM scans WHERE scans.code_id = codes.id),
           last_scanned_at = (SELECT MAX(at) FROM scans WHERE scans.code_id = codes.id)`
      );
      return result;
    });
  }

  // Internals ------------------------------------------------------------------------------

  private async writeCode(code: Code, mode: 'insert' | 'update'): Promise<void> {
    const params = toParams(code);
    if (mode === 'insert') await this.db.run(INSERT_CODE, params);
    else await this.db.run(UPDATE_CODE, [...params.slice(1), code.id]);
  }

  private async writeScan(scan: Scan): Promise<void> {
    await this.db.run(INSERT_SCAN, [
      scan.id,
      scan.codeId,
      scan.at,
      scan.source,
      scan.quad ? JSON.stringify(scan.quad) : null,
    ]);
  }
}
