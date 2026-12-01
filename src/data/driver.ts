/**
 * The SQL driver the store runs on. The app uses expo-sqlite (expo-driver.ts); tests use an
 * in-memory SQLite (node-sqlite-driver.ts). Both speak plain SQLite SQL with `?` parameters.
 */

export type SqlValue = string | number | null | Uint8Array;

export interface RunResult {
  changes: number;
}

export interface SqlDriver {
  /** Runs one or more statements without parameters (schema, PRAGMAs). */
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlValue[]): Promise<RunResult>;
  all<T>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  get<T>(sql: string, params?: readonly SqlValue[]): Promise<T | undefined>;
  /** Runs `fn` in a transaction, rolling back if it throws. Not re-entrant. */
  transaction<T>(fn: () => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
