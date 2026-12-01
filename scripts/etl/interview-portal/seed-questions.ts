/**
 * Populate the eight Interview Portal topic assessments (HTML, CSS, JavaScript,
 * Python, React, SQL, Java, Excel) with verified multiple-choice questions
 * derived from the Interview Portal question banks and code-snippet images.
 *
 *   npx tsx scripts/etl/interview-portal/seed-questions.ts [--refresh]
 *
 * - Creates any missing topic assessment as a `draft`.
 * - Populates any existing `draft` with 0 questions (or all 8 `draft`s when
 *   `--refresh` is passed).
 * - Never overwrites `published` or `archived` assessments.
 */

import { eq } from 'drizzle-orm';
import { closeDatabase, databaseLocation, db } from '../../../src/server/db';
import { first } from '../../../src/server/db/query';
import { runMigrations } from '../../../src/server/db/migrator';
import { assessments } from '../../../src/server/db/schema';
import { PORTAL_INSTRUCTIONS, PORTAL_TOPICS } from '../../../src/server/modules/recruitment/legacyImport';
import { portalQuestionsFor } from '../../../src/server/modules/recruitment/portalQuestionBank';

const refresh = process.argv.includes('--refresh');

try {
  console.log(`Seeding assessment question banks into ${databaseLocation}${refresh ? ' (--refresh)' : ''}`);
  await runMigrations(db);

  let created = 0;
  let updated = 0;
  let unchanged = 0;

  for (const topic of PORTAL_TOPICS) {
    const title = `${topic} assessment`;
    const questions = portalQuestionsFor(topic);
    const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0);
    const existing = first(await db.select().from(assessments).where(eq(assessments.title, title)));

    if (!existing) {
      await db.insert(assessments).values({
        title,
        topic,
        instructions: PORTAL_INSTRUCTIONS,
        durationMinutes: 20,
        passPercent: 60,
        status: 'draft',
        totalMarks,
        questions,
      });
      created += 1;
    } else if (existing.status === 'draft' && (refresh || existing.questions.length === 0)) {
      await db
        .update(assessments)
        .set({ questions, totalMarks, updatedAt: new Date() })
        .where(eq(assessments.id, existing.id));
      updated += 1;
    } else {
      unchanged += 1;
    }
  }

  console.log(`created ${created}   updated drafts ${updated}   unchanged ${unchanged}`);
  await closeDatabase();
} catch (error) {
  console.error(`Failed: ${error instanceof Error ? error.message : String(error)}`);
  await closeDatabase();
  process.exitCode = 1;
}
