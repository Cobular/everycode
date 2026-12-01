/**
 * A tiny key-value table for preferences that are not part of the library (they are left out
 * of backups). Values are JSON. The table is created on open with IF NOT EXISTS rather than
 * by a library migration, so it never changes the library's schema version.
 */
import {
  DATA_TYPES,
  type DataType,
  type FormatMemory,
  type FormatMemoryMap,
  getFormat,
} from '../core';
import type { SqlDriver } from './driver';

export class KeyValueStore {
  private constructor(private readonly db: SqlDriver) {}

  static async open(db: SqlDriver): Promise<KeyValueStore> {
    await db.exec(
      'CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);'
    );
    return new KeyValueStore(db);
  }

  async get<T>(key: string): Promise<T | undefined> {
    const row = await this.db.get<{ value: string }>('SELECT value FROM kv WHERE key = ?', [key]);
    if (!row) return undefined;
    try {
      return JSON.parse(row.value) as T;
    } catch {
      return undefined;
    }
  }

  async set(key: string, value: unknown): Promise<void> {
    await this.db.run(
      'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      [key, JSON.stringify(value)]
    );
  }

  async delete(key: string): Promise<void> {
    await this.db.run('DELETE FROM kv WHERE key = ?', [key]);
  }
}

const FORMAT_MEMORY_KEY = 'editor.lastFormats';

/** The last format picked per data type (DESIGN.md, Settings → Creating), kept in `kv`. */
export function formatMemory(kv: KeyValueStore): FormatMemory {
  const types = new Set<string>(DATA_TYPES.map((t) => t.id));
  const clean = (map: unknown): FormatMemoryMap => {
    const out: FormatMemoryMap = {};
    if (!map || typeof map !== 'object') return out;
    for (const [type, format] of Object.entries(map as Record<string, unknown>)) {
      if (types.has(type) && typeof format === 'string' && getFormat(format)?.creatable) {
        out[type as DataType] = format;
      }
    }
    return out;
  };
  return {
    load: async () => clean(await kv.get(FORMAT_MEMORY_KEY)),
    remember: async (type, format) => {
      const map = clean(await kv.get(FORMAT_MEMORY_KEY));
      await kv.set(FORMAT_MEMORY_KEY, { ...map, [type]: format });
    },
  };
}
