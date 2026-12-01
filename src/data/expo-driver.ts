/**
 * The app's driver: expo-sqlite's async API. On web expo-sqlite runs wa-sqlite in a worker on
 * an OPFS file and talks to it through SharedArrayBuffer, so the page must be cross-origin
 * isolated (COOP `same-origin`, COEP `credentialless`) and Metro must serve `.wasm` assets.
 */
import * as SQLite from 'expo-sqlite';

import type { SqlDriver, SqlValue } from './driver';

export const DATABASE_NAME = 'everycode.db';

const bind = (params: readonly SqlValue[] = []) => [...params] as SQLite.SQLiteBindValue[];

export function expoDriver(db: SQLite.SQLiteDatabase): SqlDriver {
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params) => {
      const r = await db.runAsync(sql, bind(params));
      return { changes: r.changes };
    },
    all: <T>(sql: string, params?: readonly SqlValue[]) => db.getAllAsync<T>(sql, bind(params)),
    get: async <T>(sql: string, params?: readonly SqlValue[]) =>
      (await db.getFirstAsync<T>(sql, bind(params))) ?? undefined,
    transaction: async <T>(fn: () => Promise<T>) => {
      let result: T | undefined;
      await db.withTransactionAsync(async () => {
        result = await fn();
      });
      return result as T;
    },
    close: () => db.closeAsync(),
  };
}

/** Opens (creating if needed) the library database. */
export async function openExpoDriver(name = DATABASE_NAME): Promise<SqlDriver> {
  return expoDriver(await SQLite.openDatabaseAsync(name));
}
