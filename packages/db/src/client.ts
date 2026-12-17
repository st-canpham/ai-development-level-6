import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export type Database = NodePgDatabase<typeof schema>;

/** The `tx` handed to a `db.transaction()` callback. */
export type DbTransaction = Parameters<
  Parameters<Database['transaction']>[0]
>[0];

/** Runs queries either directly or inside a transaction. */
export type DbExecutor = Database | DbTransaction;

export interface DbConnection {
  db: Database;
  pool: Pool;
}

export interface CreateDbOptions {
  /** Called when an idle client loses its connection (e.g. the DB restarts). */
  onPoolError?: (error: Error) => void;
  connectionTimeoutMillis?: number;
}

/** Creates a pooled connection. The caller owns the pool and must close it. */
export const createDb = (
  connectionString: string,
  options: CreateDbOptions = {},
): DbConnection => {
  const pool = new Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: options.connectionTimeoutMillis ?? 2000,
  });
  // Without an 'error' listener, a dropped idle connection crashes the process.
  pool.on('error', (error) => options.onPoolError?.(error));
  return { db: drizzle(pool, { schema }), pool };
};
