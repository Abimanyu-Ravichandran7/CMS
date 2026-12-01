/**
 * Copy all application data from an existing local SQLite database
 * (default: ./data/institute.db) into the PostgreSQL database configured by
 * DATABASE_URL.
 *
 *   npx tsx scripts/etl/sqlite-to-postgres/import.ts [--file ./data/institute.db]
 *
 * Safe to re-run: inserts use ON CONFLICT DO NOTHING, tables are ordered by
 * PostgreSQL foreign-key dependencies, and self-references/cycles retry in a
 * second pass. The console prints counts only -- never personal data.
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { closeDatabase, databaseLocation, db, pool } from '../../../src/server/db';
import { runMigrations } from '../../../src/server/db/migrator';

interface PgCol {
  name: string;
  dataType: string;
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

function convertValue(value: unknown, dataType: string): unknown {
  if (value === null || value === undefined) return null;
  if (dataType === 'boolean') return Boolean(Number(value));
  if (dataType === 'timestamp with time zone' || dataType === 'timestamp without time zone') {
    if (value instanceof Date) return value;
    if (typeof value === 'number' || typeof value === 'bigint') return new Date(Number(value));
    const num = Number(value);
    return Number.isFinite(num) && /^\d+$/.test(String(value)) ? new Date(num) : new Date(String(value));
  }
  if (dataType === 'jsonb' || dataType === 'json') {
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
  if (dataType === 'integer' || dataType === 'smallint') return Number(value);
  if (dataType === 'bigint') return String(value);
  return String(value);
}

function quoteIdent(ident: string): string {
  return `"${ident.replace(/"/g, '""')}"`;
}

function topoSort(tables: string[], edges: Map<string, Set<string>>): string[] {
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();
  for (const t of tables) {
    inDegree.set(t, 0);
    dependents.set(t, []);
  }
  for (const [child, parents] of edges) {
    if (!inDegree.has(child)) continue;
    for (const parent of parents) {
      if (parent === child || !inDegree.has(parent)) continue;
      inDegree.set(child, (inDegree.get(child) ?? 0) + 1);
      dependents.get(parent)!.push(child);
    }
  }
  const queue = tables.filter((t) => (inDegree.get(t) ?? 0) === 0);
  const ordered: string[] = [];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const t = queue.shift()!;
    ordered.push(t);
    seen.add(t);
    for (const next of dependents.get(t) ?? []) {
      const deg = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, deg);
      if (deg === 0) queue.push(next);
    }
  }
  for (const t of tables) {
    if (!seen.has(t)) ordered.push(t);
  }
  return ordered;
}

const file = resolve(arg('file') ?? 'data/institute.db');
if (!existsSync(file)) {
  console.error(`SQLite database not found: ${file}`);
  process.exit(1);
}

const sqlite = new DatabaseSync(file, { readOnly: true });

try {
  console.log(`Importing SQLite ${file}\n          into ${databaseLocation}`);
  await runMigrations(db);

  const pgColResult = await pool.query<{ table_name: string; column_name: string; data_type: string }>(`
    select table_name, column_name, data_type
    from information_schema.columns
    where table_schema = 'public'
    order by table_name, ordinal_position
  `);
  const pgCols = new Map<string, Map<string, PgCol>>();
  for (const r of pgColResult.rows) {
    if (!pgCols.has(r.table_name)) pgCols.set(r.table_name, new Map());
    pgCols.get(r.table_name)!.set(r.column_name, { name: r.column_name, dataType: r.data_type });
  }

  const fkResult = await pool.query<{ child_table: string; parent_table: string }>(`
    select tc.table_name as child_table, ccu.table_name as parent_table
    from information_schema.table_constraints tc
    join information_schema.constraint_column_usage ccu
      on tc.constraint_name = ccu.constraint_name
     and tc.table_schema = ccu.table_schema
    where tc.constraint_type = 'FOREIGN KEY'
      and tc.table_schema = 'public'
  `);
  const edges = new Map<string, Set<string>>();
  for (const r of fkResult.rows) {
    if (!edges.has(r.child_table)) edges.set(r.child_table, new Set());
    edges.get(r.child_table)!.add(r.parent_table);
  }

  const sqliteTables = sqlite
    .prepare(`select name from sqlite_master where type = 'table' order by name`)
    .all()
    .map((r) => String((r as { name: string }).name))
    .filter((name) => !name.startsWith('sqlite_') && name !== '__drizzle_migrations' && pgCols.has(name));

  const orderedTables = topoSort(sqliteTables, edges);

  const client = await pool.connect();
  const deferred: { table: string; sql: string; values: unknown[] }[] = [];
  let totalInserted = 0;

  try {
    for (const table of orderedTables) {
      const pragma = sqlite.prepare(`pragma table_info(${quoteIdent(table)})`).all() as { name: string }[];
      const targetCols = pgCols.get(table)!;
      const cols = pragma.map((c) => c.name).filter((c) => targetCols.has(c));
      if (cols.length === 0) continue;

      const orderCol = cols.includes('created_at') ? ' order by "created_at" asc' : '';
      const rows = sqlite.prepare(`select ${cols.map(quoteIdent).join(', ')} from ${quoteIdent(table)}${orderCol}`).all() as Record<string, unknown>[];
      if (rows.length === 0) continue;

      const placeholders = cols.map((col, idx) => {
        const dt = targetCols.get(col)!.dataType;
        return dt === 'jsonb' || dt === 'json' ? `$${idx + 1}::jsonb` : `$${idx + 1}`;
      });
      const insertSql = `insert into ${quoteIdent(table)} (${cols.map(quoteIdent).join(', ')}) values (${placeholders.join(', ')}) on conflict do nothing`;

      let inserted = 0;
      let skipped = 0;
      for (const row of rows) {
        const values = cols.map((col) => convertValue(row[col], targetCols.get(col)!.dataType));
        try {
          const res = await client.query(insertSql, values);
          const count = res.rowCount ?? 0;
          if (count > 0) inserted += count;
          else skipped += 1;
        } catch (err) {
          const pgCode = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
          if (pgCode === '23503') {
            deferred.push({ table, sql: insertSql, values });
          } else {
            throw err;
          }
        }
      }
      totalInserted += inserted;
      console.log(`${table.padEnd(28)} total ${String(rows.length).padStart(4)}   inserted ${String(inserted).padStart(4)}   skipped ${String(skipped).padStart(4)}`);
    }

    // Retry any rows deferred due to self-references or FK cycles.
    for (let pass = 0; pass < 3 && deferred.length > 0; pass++) {
      const remaining: typeof deferred = [];
      for (const item of deferred) {
        try {
          const res = await client.query(item.sql, item.values);
          totalInserted += res.rowCount ?? 0;
        } catch (err) {
          const pgCode = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
          if (pgCode === '23503' && pass < 2) remaining.push(item);
          else throw err;
        }
      }
      deferred.length = 0;
      deferred.push(...remaining);
    }

    console.log(`Done. Inserted ${totalInserted} row(s) into PostgreSQL.`);
  } finally {
    client.release();
  }
} finally {
  sqlite.close();
  await closeDatabase();
}
