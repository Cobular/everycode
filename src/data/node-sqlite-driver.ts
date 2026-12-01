/**
 * An in-memory SQLite driver on Node's built-in `node:sqlite`, for tests. It runs the same SQL
 * as the app, so the schema, migrations and queries are tested against a real SQLite.
 * Never imported by the app.
 */
import { DatabaseSync } from 'node:sqlite';

import type { SqlDriver, SqlValue } from './driver';

export function nodeSqliteDriver(path = ':memory:'): SqlDriver {
  const db = new DatabaseSync(path);
  const args = (params: readonly SqlValue[] = []) => params as SqlValue[];
  return {
    exec: async (sql) => {
      db.exec(sql);
    },
    run: async (sql, params) => {
      const r = db.prepare(sql).run(...args(params));
      return { changes: Number(r.changes) };
    },
    all: async <T>(sql: string, params?: readonly SqlValue[]) =>
      db.prepare(sql).all(...args(params)) as T[],
    get: async <T>(sql: string, params?: readonly SqlValue[]) =>
      db.prepare(sql).get(...args(params)) as T | undefined,
    transaction: async <T>(fn: () => Promise<T>) => {
      db.exec('BEGIN');
      try {
        const result = await fn();
        db.exec('COMMIT');
        return result;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    close: async () => {
      db.close();
    },
  };
}
