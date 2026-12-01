/**
 * Create the Interview Portal's eight test topics (HTML, CSS, JavaScript,
 * Python, React, SQL, Java, Excel) as empty DRAFT assessments, with the
 * portal's instructions updated for how tests work now.
 *
 *   npx tsx scripts/etl/interview-portal/seed-topics.ts
 *
 * The portal's own questions are deliberately not copied: six of its seven
 * question banks had the wrong answer keys. HR or a subject expert adds
 * correct multiple-choice questions in the website admin (Assessments) and
 * publishes each one. Re-running leaves existing topics alone.
 */

import { closeDatabase, databaseLocation, db } from '../../../src/server/db';
import { runMigrations } from '../../../src/server/db/migrator';
import { seedPortalTopics } from '../../../src/server/modules/recruitment/legacyImport';

try {
  console.log(`Adding the Interview Portal topics to ${databaseLocation}`);
  await runMigrations(db);
  const r = await seedPortalTopics();
  console.log(`created ${r.created} draft assessments   already there ${r.existing}`);
  await closeDatabase();
} catch (error) {
  console.error(`Failed: ${error instanceof Error ? error.message : String(error)}`);
  await closeDatabase();
  process.exitCode = 1;
}
