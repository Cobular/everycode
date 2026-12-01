/**
 * The library schema (DESIGN.md, "Data model") and its migrations. `PRAGMA user_version` holds
 * the schema version; each migration moves it up by one, inside a transaction.
 */
import type { SqlDriver } from './driver';

export interface Migration {
  version: number;
  sql: string;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE codes (
        id TEXT PRIMARY KEY NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('scanned', 'created')),
        format TEXT NOT NULL,
        bytes BLOB NOT NULL,
        text TEXT NOT NULL,
        content_type TEXT NOT NULL
          CHECK (content_type IN ('text', 'binary', 'gs1', 'iso15434', 'mixed')),
        eci INTEGER,
        symbol TEXT NOT NULL DEFAULT '{}',
        parsed_type TEXT NOT NULL,
        name TEXT,
        auto_name TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        starred INTEGER NOT NULL DEFAULT 0,
        render_options TEXT,
        copied_from_id TEXT REFERENCES codes (id) ON DELETE SET NULL,
        identity TEXT NOT NULL,
        scan_count INTEGER NOT NULL DEFAULT 0,
        last_scanned_at INTEGER,
        last_used_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX codes_identity ON codes (identity);
      CREATE INDEX codes_last_used ON codes (last_used_at DESC);
      CREATE INDEX codes_parsed_type ON codes (parsed_type);
      CREATE TABLE scans (
        id TEXT PRIMARY KEY NOT NULL,
        code_id TEXT NOT NULL REFERENCES codes (id) ON DELETE CASCADE,
        at INTEGER NOT NULL,
        source TEXT NOT NULL CHECK (source IN ('camera', 'photo', 'paste', 'share')),
        quad TEXT
      );
      CREATE INDEX scans_code ON scans (code_id, at DESC);
    `,
  },
];

export const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

/** Brings the database up to SCHEMA_VERSION. Returns the versions it applied. */
export async function migrate(db: SqlDriver): Promise<number[]> {
  await db.exec('PRAGMA foreign_keys = ON;');
  const row = await db.get<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  if (current > SCHEMA_VERSION) {
    throw new Error(`The library was saved by a newer version of Everycode (schema ${current})`);
  }
  const applied: number[] = [];
  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    await db.transaction(async () => {
      await db.exec(m.sql);
      await db.exec(`PRAGMA user_version = ${m.version};`);
    });
    applied.push(m.version);
  }
  return applied;
}
