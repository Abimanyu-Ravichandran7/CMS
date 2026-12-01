/**
 * The database dialect boundary (PostgreSQL via drizzle-orm/pg-core).
 *
 * Table files import ONLY from this module and describe columns semantically:
 * `money()`, `dateOnly()`, `instant()` -- never raw dialect builders.
 *
 * Representation choices in PostgreSQL:
 *   id        uuid
 *   money     bigint (mode: number) -- exact integer paise
 *   int       integer
 *   dateOnly  text 'YYYY-MM-DD'     -- timezone-invariant business dates
 *   instant   timestamptz (Date)
 *   bool      boolean
 *   json      jsonb
 */

import { newId } from '@ims/shared';
import { sql, type SQL } from 'drizzle-orm';
import {
  alias,
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

export { alias, check, index, primaryKey, sql, uniqueIndex };
export type { SQL };

/** Column type for self- and forward-references in `.references(() => x.id)`. */
export type AnyColumn = AnyPgColumn;

/** Table constructor for the active dialect. */
export const table = pgTable;

/* ------------------------------------------------------------------ *
 * Column helpers
 * ------------------------------------------------------------------ */

/** UUIDv7 primary key, generated in the application so it is known before insert. */
export const id = () => uuid('id').primaryKey().$defaultFn(newId);

/** A foreign-key column holding another row's UUID. Chain `.references()`. */
export const ref = (name: string) => uuid(name);

/** Exact money in integer minor units. See shared/src/money.ts. */
export const money = (name: string) => bigint(name, { mode: 'number' });

/** A plain integer count or ordinal. */
export const int = (name: string) => integer(name);

/**
 * A business calendar day stored as 'YYYY-MM-DD'. Kept as text so report
 * boundaries and prefix slices (`substr(..., 1, 7)`) never shift with server
 * time zones, while still sorting and indexing cleanly.
 */
export const dateOnly = (name: string) => text(name);

/** An exact instant, exposed to TypeScript as a Date. For audit and system times. */
export const instant = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const bool = (name: string) => boolean(name);

export const str = (name: string) => text(name);

/** Text restricted to a fixed vocabulary. Pair with `inList()` for a DB CHECK. */
export const enumStr = <const T extends readonly [string, ...string[]]>(name: string, values: T) =>
  text(name, { enum: values });

/** Structured data stored as JSONB. Keep it small and never query inside it in reports. */
export const json = <T>(name: string) => jsonb(name).$type<T>();

/** createdAt / updatedAt, as fresh builders for each table. */
export const timestamps = () => ({
  createdAt: instant('created_at')
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: instant('updated_at')
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date()),
});

/* ------------------------------------------------------------------ *
 * Constraint helpers
 * ------------------------------------------------------------------ */

function quoteLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/**
 * `column IN ('a', 'b', ...)` for a CHECK constraint.
 *
 * CHECK constraints cannot take bound parameters, so values are inlined as
 * literals. That is safe here only because the values come from the
 * compile-time constants in @ims/shared, never from user input.
 */
export function inList(column: AnyColumn, values: readonly string[]): SQL {
  return sql`${column} in (${sql.raw(values.map(quoteLiteral).join(', '))})`;
}

/**
 * An explicitly table-qualified column reference for CORRELATED SUBQUERIES.
 */
export function qualified(tableName: string, column: string): SQL {
  if (!/^[a-z_]+$/.test(tableName) || !/^[a-z_]+$/.test(column)) {
    throw new Error(`invalid identifier ${tableName}.${column}`);
  }
  return sql.raw(`"${tableName}"."${column}"`);
}

/** Enforce the YYYY-MM-DD shape at the database level for a dateOnly column. */
export function isDateOnly(column: AnyColumn): SQL {
  return sql`${column} ~ '^[0-9]{4}-[0-1][0-9]-[0-3][0-9]$'`;
}
