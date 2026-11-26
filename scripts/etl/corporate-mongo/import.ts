/**
 * Import the old website's MongoDB export into this application's database.
 *
 *   npx tsx scripts/etl/corporate-mongo/import.ts [--dir <export folder>] [--resumes <folder>]
 *
 *   --dir      an export written by export.mjs (default: the newest one under
 *              .migration-data/mongo/). Every file is checked against the
 *              export's manifest (SHA-256) first; any mismatch stops the import.
 *   --resumes  the old website's uploads/resumes folder, to bring the resume
 *              files across with their applications (optional).
 *
 * It writes to the database in DATABASE_URL (default: the local development
 * database, ./data/institute.db) and the file store in STORAGE_DRIVER, exactly
 * as the server would. Run it against production only deliberately, with the
 * production variables set, after a backup (npm run db:backup).
 *
 * Safe to run more than once: records already imported are skipped. What is
 * imported, and what deliberately is not, is described in
 * src/server/modules/website/legacyImport.ts.
 *
 * The console shows counts and record ids only -- never personal data.
 */

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { BSON } from 'mongodb';
import { closeDatabase, databaseLocation, db } from '../../../src/server/db';
import { runMigrations } from '../../../src/server/db/migrator';
import { seedDatabase } from '../../../src/server/db/seeders';
import { importLegacyWebsite, type LegacyDoc, type LegacyExport } from '../../../src/server/modules/website/legacyImport';
import { loadSettings } from '../../../src/server/services/settings';

const COLLECTIONS = ['pagecontents', 'learningprograms', 'businesssolutions', 'jobpostings', 'mous', 'csrprojects', 'contactmessages', 'jobapplications', 'admins'] as const;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

function newestExport(): string {
  const root = resolve('.migration-data/mongo');
  if (!existsSync(root)) throw new Error('No export found. Run export.mjs first, or pass --dir.');
  const runs = readdirSync(root).filter((d) => existsSync(join(root, d, 'manifest.json'))).sort();
  if (runs.length === 0) throw new Error('No export with a manifest under .migration-data/mongo.');
  return join(root, runs.at(-1)!);
}

/** ObjectIds become hex strings; dates stay Dates; BSON numbers become numbers. */
function plain(value: unknown): unknown {
  if (value instanceof BSON.ObjectId) return value.toHexString();
  if (value instanceof Date) return value;
  if (value instanceof BSON.Long || value instanceof BSON.Double || value instanceof BSON.Int32 || value instanceof BSON.Decimal128) return Number(value.toString());
  if (value instanceof BSON.Binary) return null;
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)]));
  return value;
}

function readExport(dir: string): LegacyExport {
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as { collections: { name: string; file: string; sha256: string; count: number }[] };
  const data: LegacyExport = {};
  for (const name of COLLECTIONS) {
    const entry = manifest.collections.find((c) => c.name === name);
    if (!entry) continue;
    const bytes = readFileSync(join(dir, entry.file));
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (sha256 !== entry.sha256) throw new Error(`${entry.file} does not match the export manifest; refusing to import.`);
    const docs = BSON.EJSON.parse(bytes.toString('utf8'), { relaxed: true }) as unknown[];
    if (docs.length !== entry.count) throw new Error(`${entry.file} holds ${docs.length} records, the manifest says ${entry.count}.`);
    data[name] = docs.map(plain) as LegacyDoc[];
  }
  return data;
}

try {
  const dir = resolve(arg('dir') ?? newestExport());
  const resumeDir = arg('resumes') ? resolve(arg('resumes')!) : undefined;
  console.log(`Importing ${dir}\n     into ${databaseLocation}${resumeDir ? `\n  resumes from ${resumeDir}` : ''}`);

  const data = readExport(dir);
  await runMigrations(db);
  await seedDatabase(db); // inserts only what is missing (a fresh database); changes nothing else
  await loadSettings();

  const report = await importLegacyWebsite(data, { resumeDir });
  for (const [name, t] of Object.entries(report)) {
    console.log(`${name.padEnd(18)} imported ${String(t.imported).padStart(3)}   already there ${String(t.skipped).padStart(3)}${t.problems.length ? `   notes ${t.problems.length}` : ''}`);
    for (const p of t.problems) console.log(`    - ${p}`);
  }
  closeDatabase();
} catch (error) {
  console.error(`Import failed: ${error instanceof Error ? error.message : String(error)}`);
  closeDatabase();
  process.exitCode = 1;
}
