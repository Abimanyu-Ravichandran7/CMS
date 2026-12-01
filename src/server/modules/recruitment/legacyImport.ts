/**
 * One-off import of the Interview Portal's candidates (its MySQL table
 * `assessment_registration`), as job applications HR can follow up.
 *
 * Its recorded results (`assessment_assessmentresult`) are deliberately NOT
 * imported: that portal scored tests in the candidate's browser with wrong
 * answer keys and an unreachable pass mark, so every stored result is
 * unreliable (see the project analysis, INT-01..INT-05). Each imported
 * application says so in its notes; HR can send a proper assessment.
 *
 * Re-runnable: the portal's candidate id is kept as the legacy id.
 */

import { phoneSchema } from '@ims/shared';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db';
import { assessments, jobApplications } from '../../db/schema';
import { first } from '../../db/query';

const rowSchema = z.object({
  candidate_id: z.string().trim().min(1).max(100),
  first_name: z.string().trim().min(1).max(100),
  last_name: z.string().trim().max(100).nullish(),
  email: z.string().trim().max(200).pipe(z.email()),
  mobile: z.coerce.string().trim().max(40),
  qualification: z.string().trim().max(500).nullish(),
  assessment: z.string().trim().max(40).nullish(),
  created_at: z.union([z.string(), z.date()]).nullish(),
});

export interface PortalImportResult {
  imported: number;
  alreadyThere: number;
  invalid: number;
}

export async function importInterviewPortal(rows: unknown): Promise<PortalImportResult> {
  if (!Array.isArray(rows)) throw new Error('Expected the exported rows (a JSON array).');
  const result: PortalImportResult = { imported: 0, alreadyThere: 0, invalid: 0 };
  for (const raw of rows) {
    const parsed = rowSchema.safeParse(raw);
    const phone = parsed.success ? phoneSchema.safeParse(parsed.data.mobile) : null;
    if (!parsed.success || !phone?.success) {
      result.invalid += 1;
      continue;
    }
    const r = parsed.data;
    const legacyId = `interview-portal:${r.candidate_id}`;
    if (first(await db.select({ id: jobApplications.id }).from(jobApplications).where(eq(jobApplications.legacyId, legacyId)))) {
      result.alreadyThere += 1;
      continue;
    }
    const createdAt = r.created_at ? new Date(r.created_at) : new Date();
    await db
      .insert(jobApplications)
      .values({
        name: [r.first_name, r.last_name].filter(Boolean).join(' ').slice(0, 120),
        email: r.email,
        phone: phone.data,
        qualification: r.qualification || null,
        declaration: false,
        notes: `Registered on the old Interview Portal${r.assessment ? ` for the ${r.assessment} assessment` : ''} (${r.candidate_id}). That portal's results were unreliable and were not imported; send a new assessment if needed.`,
        legacyId,
        createdAt: Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
        updatedAt: new Date(),
      })
      ;
    result.imported += 1;
  }
  return result;
}

/* The Interview Portal's eight test topics, as empty drafts ------------------ */

/** The portal's topics; its questions are not copied (wrong answer keys). */
export const PORTAL_TOPICS = ['HTML', 'CSS', 'JavaScript', 'Python', 'React', 'SQL', 'Java', 'Excel'] as const;

/** The portal's instructions, updated for how tests work now (answers save; refresh is safe). */
export const PORTAL_INSTRUCTIONS = [
  'GENERAL GUIDELINES',
  '- This is a timed assessment. The timer starts when you press Start.',
  '- Your answers are saved as you choose them; if the page reloads, open the assessment again to continue.',
  '- Once submitted, answers cannot be changed.',
  '',
  'TEST RULES',
  '- Multiple-choice questions; no negative marking.',
  '- You may move between questions before you submit.',
  '- Submitting before the timer ends is allowed; when time is up, your saved answers are submitted.',
  '',
  'CODE OF CONDUCT',
  '- Attempt the test on your own, without outside help.',
  '- Do not copy answers from other sources, switch tabs or use several devices.',
  '- Any malpractice leads to disqualification.',
].join('\n');

/**
 * One draft assessment per portal topic, for HR (or a subject expert) to add
 * correct questions and publish. Existing titles are left alone.
 */
export async function seedPortalTopics(createdById: string | null = null): Promise<{ created: number; existing: number }> {
  const result = { created: 0, existing: 0 };
  for (const topic of PORTAL_TOPICS) {
    const title = `${topic} assessment`;
    if (first(await db.select({ id: assessments.id }).from(assessments).where(eq(assessments.title, title)))) {
      result.existing += 1;
      continue;
    }
    await db.insert(assessments).values({ title, topic, instructions: PORTAL_INSTRUCTIONS, durationMinutes: 20, passPercent: 60, status: 'draft', questions: [], createdById });
    result.created += 1;
  }
  return result;
}
