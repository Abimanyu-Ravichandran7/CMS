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
import { jobApplications } from '../../db/schema';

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
    if (await db.select({ id: jobApplications.id }).from(jobApplications).where(eq(jobApplications.legacyId, legacyId)).get()) {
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
      .run();
    result.imported += 1;
  }
  return result;
}
