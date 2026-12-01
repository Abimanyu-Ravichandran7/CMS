/**
 * Import the Interview Portal's candidates as job applications.
 *
 * The portal's MySQL database (`CANDIDATE`) lives on the computer that ran it
 * and is not part of this workspace. On that computer, export the
 * registrations as a JSON array, for example with:
 *
 *   mysql -u <user> -p CANDIDATE -e "SELECT JSON_ARRAYAGG(JSON_OBJECT(
 *     'candidate_id', candidate_id, 'first_name', first_name, 'last_name', last_name,
 *     'email', email, 'mobile', mobile, 'qualification', qualification,
 *     'assessment', assessment, 'created_at', created_at))
 *     FROM assessment_registration" --raw --skip-column-names > registrations.json
 *
 * and copy the file into .migration-data/interview-portal/ (git-ignored: it
 * holds candidates' contact details). Then:
 *
 *   npx tsx scripts/etl/interview-portal/import.ts --file .migration-data/interview-portal/registrations.json
 *
 * Results are deliberately not imported (that portal's scoring was broken;
 * see src/server/modules/recruitment/legacyImport.ts). Re-running skips
 * candidates already imported. The console shows counts only.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { closeDatabase, databaseLocation, db } from '../../../src/server/db';
import { runMigrations } from '../../../src/server/db/migrator';
import { importInterviewPortal } from '../../../src/server/modules/recruitment/legacyImport';

const i = process.argv.indexOf('--file');
const file = i > -1 ? process.argv[i + 1] : undefined;

try {
  if (!file) throw new Error('Pass the exported registrations with --file <path>.');
  const path = resolve(file);
  console.log(`Importing ${path}\n     into ${databaseLocation}`);
  const rows = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  await runMigrations(db);
  const r = await importInterviewPortal(rows);
  console.log(`imported ${r.imported}   already there ${r.alreadyThere}   unreadable ${r.invalid}`);
  await closeDatabase();
} catch (error) {
  console.error(`Import failed: ${error instanceof Error ? error.message : String(error)}`);
  await closeDatabase();
  process.exitCode = 1;
}
