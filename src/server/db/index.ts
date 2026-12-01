/**
 * Database connection: PostgreSQL via node-postgres (`pg`) + Drizzle ORM.
 */

import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from '../config/env';
import { serverPath } from '../config/paths';
import * as schema from './schema';

/** Generated SQL migrations, committed to Git and applied in order. */
export const MIGRATIONS_FOLDER = serverPath('drizzle');

export type Db = NodePgDatabase<typeof schema>;

export interface DatabaseHandle {
  pool: Pool;
  db: Db;
  /** Host/database label safe to log -- contains no credentials. */
  location: string;
}

function safeLocation(connectionString: string): string {
  try {
    const parsed = new URL(connectionString);
    return `${parsed.host}${parsed.pathname}`;
  } catch {
    return 'postgresql';
  }
}

export function openDatabase(connectionString: string): DatabaseHandle {
  const pool = new Pool({ connectionString });
  return {
    pool,
    db: drizzle(pool, { schema }),
    location: safeLocation(connectionString),
  };
}

const handle = openDatabase(env.DATABASE_URL);

export const pool = handle.pool;
export const db = handle.db;
export const databaseLocation = handle.location;

export async function prepareDatabase(): Promise<void> {
  await pool.query('select 1');
}

export async function closeDatabase(): Promise<void> {
  await pool.end();
}
