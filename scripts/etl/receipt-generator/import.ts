/**
 * Import the receipts written with the old standalone receipt generator.
 *
 * That tool kept its receipts only in the browser it ran in. To copy them out,
 * on the computer (and browser) that issued the receipts:
 *
 *   1. open the receipt generator, press F12, and in the Console run
 *        copy(localStorage.getItem('digitalReceipt_receipts'))
 *   2. paste into a new file, e.g. .migration-data/receipts/receipts.json
 *      (.migration-data is git-ignored: it holds students' names and payments)
 *
 * Then:
 *
 *   npx tsx scripts/etl/receipt-generator/import.ts --file .migration-data/receipts/receipts.json
 *
 * It writes to the database in DATABASE_URL (default: the local development
 * database). Run it against production only deliberately, after a backup.
 * Drafts are left out; re-running skips receipts already imported. The
 * console shows counts only.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { closeDatabase, databaseLocation, db } from '../../../src/server/db';
import { runMigrations } from '../../../src/server/db/migrator';
import { importGeneratorReceipts } from '../../../src/server/modules/finance/legacyReceipts.service';

const i = process.argv.indexOf('--file');
const file = i > -1 ? process.argv[i + 1] : undefined;

try {
  if (!file) throw new Error('Pass the copied receipt list with --file <path>.');
  const path = resolve(file);
  console.log(`Importing ${path}\n     into ${databaseLocation}`);
  const list = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  await runMigrations(db);
  const r = await importGeneratorReceipts(list);
  console.log(`imported ${r.imported}   already there ${r.alreadyThere}   drafts left out ${r.drafts}   unreadable ${r.invalid}`);
  await closeDatabase();
} catch (error) {
  console.error(`Import failed: ${error instanceof Error ? error.message : String(error)}`);
  await closeDatabase();
  process.exitCode = 1;
}
