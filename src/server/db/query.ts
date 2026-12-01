/**
 * Small typed query helpers for Drizzle PostgreSQL (`node-postgres`).
 */

import type { SQL } from 'drizzle-orm';
import type { DbLike } from './types';

export function first<T>(rows: readonly T[]): T | undefined {
  return rows[0];
}

export function one<T>(rows: readonly T[]): T {
  const row = rows[0];
  if (row === undefined) {
    throw new Error('Expected query to return a row');
  }
  return row;
}

export async function rawAll<T extends Record<string, unknown>>(database: DbLike, query: SQL): Promise<T[]> {
  const result = await database.execute(query);
  return result.rows as T[];
}

export async function rawOne<T extends Record<string, unknown>>(database: DbLike, query: SQL): Promise<T | undefined> {
  const result = await database.execute(query);
  return result.rows[0] as T | undefined;
}

export function affected(result: { rowCount?: number | null }): number {
  return result.rowCount ?? 0;
}
