/**
 * Migration helpers shared by the CLI (./migrate.ts), the test setup, and
 * the health check.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { Pool } from 'pg';
import { MIGRATIONS_FOLDER, type Db } from './index';

interface JournalEntry {
  idx: number;
  tag: string;
  when: number;
}

declare const __EMBEDDED_JOURNAL__: JournalEntry[] | undefined;

export async function runMigrations(database: Db, folder = MIGRATIONS_FOLDER): Promise<void> {
  await migrate(database, { migrationsFolder: folder });
}

function readJournal(folder: string): JournalEntry[] {
  if (folder === MIGRATIONS_FOLDER && typeof __EMBEDDED_JOURNAL__ !== 'undefined') return __EMBEDDED_JOURNAL__;
  const journalPath = join(folder, 'meta', '_journal.json');
  if (!existsSync(journalPath)) return [];
  const parsed = JSON.parse(readFileSync(journalPath, 'utf8')) as { entries?: JournalEntry[] };
  return parsed.entries ?? [];
}

export interface MigrationStatus {
  available: number;
  applied: number;
  pending: string[];
}

export async function getMigrationStatus(pool: Pool, folder = MIGRATIONS_FOLDER): Promise<MigrationStatus> {
  const journal = readJournal(folder);

  const table = await pool.query(
    "select 1 from information_schema.tables where table_schema = 'drizzle' and table_name = '__drizzle_migrations'",
  );
  if (table.rows.length === 0) {
    return { available: journal.length, applied: 0, pending: journal.map((e) => e.tag) };
  }

  const result = await pool.query<{ applied: number; latest: string | number | null }>(
    'select count(*)::int as applied, max(created_at) as latest from drizzle.__drizzle_migrations',
  );
  const row = result.rows[0];
  const latest = Number(row?.latest ?? 0);
  const pending = journal.filter((entry) => entry.when > latest).map((entry) => entry.tag);

  return { available: journal.length, applied: Number(row?.applied ?? 0), pending };
}
