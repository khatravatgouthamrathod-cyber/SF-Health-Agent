import { rename } from 'node:fs/promises';
import { DuckDBInstance, type DuckDBConnection } from '@duckdb/node-api';

export type { DuckDBConnection };

export interface Database {
  conn: DuckDBConnection;
  /** Closes the connection and the instance, releasing the database file. */
  close(): void;
}

export async function openDatabase(
  file: string,
  options: { readOnly?: boolean } = {},
): Promise<Database> {
  const instance = await DuckDBInstance.create(
    file,
    options.readOnly ? { access_mode: 'READ_ONLY' } : {},
  );
  const conn = await instance.connect();
  return {
    conn,
    close() {
      conn.closeSync();
      instance.closeSync();
    },
  };
}

export async function queryRows<T = Record<string, unknown>>(
  conn: DuckDBConnection,
  sql: string,
): Promise<T[]> {
  const reader = await conn.runAndReadAll(sql);
  return reader.getRowObjectsJS() as T[];
}

/** A SQL string literal. DuckDB is happiest with forward slashes in file paths. */
export const sqlString = (value: string) => `'${value.replace(/\\/g, '/').replace(/'/g, "''")}'`;

/** A quoted SQL identifier. */
export const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;

/** Converts a CSV (all columns kept as text) to Parquet, writing via a temp file. */
export async function csvToParquet(conn: DuckDBConnection, csvFile: string, parquetFile: string) {
  const tmp = `${parquetFile}.tmp`;
  await conn.run(
    `COPY (SELECT * FROM read_csv(${sqlString(csvFile)}, header = true, all_varchar = true, ` +
      `quote = '"', escape = '"')) TO ${sqlString(tmp)} (FORMAT parquet)`,
  );
  await rename(tmp, parquetFile);
}
