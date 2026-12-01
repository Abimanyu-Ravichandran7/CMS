/**
 * A candidate taking an assessment, reached two ways:
 *
 *   - signed in to the candidate portal (account type 'candidate'), for the
 *     assessments on their own applications; or
 *   - through a private link (for applicants without a candidate login); the
 *     link's token is the key and only its hash is stored.
 *
 * The correct answers never leave the server; answers are saved as the
 * candidate goes, so a refresh or a dropped connection loses nothing; the
 * clock is the server's, and an attempt past its deadline is graded with what
 * was saved by then.
 *
 * Results are NEVER shown to the candidate (the owner's decision): only office
 * logins with applications:read see scores, in the website admin.
 */

import { createHash, randomBytes } from 'node:crypto';
import { ASSESSMENT_LINK_DAYS, type AssessmentModuleOption } from '@ims/shared';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db';
import { assessments, candidateAssessments, hiringInterviews, jobApplications, type Assessment, type CandidateAssessment } from '../../db/schema';
import { ApiError } from '../../utils/ApiError';
import { notifyPermission, safely } from '../notifications/notifications.service';
import { hashToken } from './recruitment.service';
import { first, one } from '../../db/query';

/** Answers arriving this long after the deadline (network delay) still count. */
const GRACE_MS = 5_000;

interface Found {
  invite: CandidateAssessment;
  paper: Assessment;
}

const tokenSchema = z.object({ token: z.string().trim().min(20).max(100) });

async function byToken(raw: unknown): Promise<Found> {
  const { token } = tokenSchema.parse(raw ?? {});
  const row = first(await db
    .select({ invite: candidateAssessments, paper: assessments })
    .from(candidateAssessments)
    .innerJoin(assessments, eq(assessments.id, candidateAssessments.assessmentId))
    .where(eq(candidateAssessments.tokenHash, hashToken(token)))
    );
  if (!row) throw new ApiError(404, 'LINK_NOT_FOUND', 'This assessment link is not valid. Please check it, or ask the institute for a new one.');
  return row;
}

/** An assessment on one of this candidate's own applications -- nobody else's. */
async function forCandidate(userId: string, invitationId: string): Promise<Found> {
  const row = first(await db
    .select({ invite: candidateAssessments, paper: assessments })
    .from(candidateAssessments)
    .innerJoin(assessments, eq(assessments.id, candidateAssessments.assessmentId))
    .innerJoin(jobApplications, eq(jobApplications.id, candidateAssessments.applicationId))
    .where(and(eq(candidateAssessments.id, invitationId), eq(jobApplications.candidateUserId, userId)))
    );
  if (!row) throw ApiError.notFound('Assessment');
  return { invite: row.invite, paper: row.paper };
}

function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Grade against the published paper; idempotent once submitted. */
async function grade(invite: CandidateAssessment, paper: Assessment, auto: boolean): Promise<CandidateAssessment> {
  if (invite.status === 'submitted') return invite;
  // Re-read: answers may have been saved since this request loaded the row.
  const current = (first(await db.select().from(candidateAssessments).where(eq(candidateAssessments.id, invite.id)))) ?? invite;
  if (current.status === 'submitted') return current;
  const answers = current.answers ?? {};
  const score = paper.questions.reduce((sum, q) => sum + (answers[q.id] === q.correctOptionId ? q.marks : 0), 0);
  const total = paper.totalMarks || paper.questions.reduce((sum, q) => sum + q.marks, 0);
  const percentBps = total > 0 ? Math.round((score / total) * 10_000) : 0;
  const graded = one(await db
    .update(candidateAssessments)
    .set({ status: 'submitted', submittedAt: new Date(), autoSubmitted: auto, score, totalMarks: total, percentBps, passed: percentBps >= paper.passPercent * 100 })
    .where(eq(candidateAssessments.id, invite.id))
    .returning());
  const application = first(await db.select({ name: jobApplications.name }).from(jobApplications).where(eq(jobApplications.id, invite.applicationId)));
  await safely('assessment submitted', () =>
    notifyPermission('applications:read', {
      type: 'job_application',
      title: `${application?.name ?? 'A candidate'} finished "${paper.title}": ${score}/${total}`,
      link: '/admin/applications',
      entityType: 'candidate_assessment',
      entityId: invite.id,
      dedupeKey: `candidate-assessment:${invite.id}:submitted`,
    }),
  );
  return graded;
}

/** An attempt whose time is up is graded before anything else is answered. */
async function settle({ invite, paper }: Found): Promise<CandidateAssessment> {
  if (invite.status === 'in_progress' && invite.deadlineAt && Date.now() > invite.deadlineAt.getTime() + GRACE_MS) {
    return await grade(invite, paper, true);
  }
  return invite;
}

const statusOf = (invite: CandidateAssessment) => (invite.status === 'invited' && invite.expiresAt.getTime() < Date.now() ? 'expired' : invite.status);

/** What a candidate may know about an assessment: never its result. */
function summary(invite: CandidateAssessment, paper: Assessment) {
  return {
    id: invite.id,
    // An assessment withdrawn (archived) before it was started can no longer be taken.
    status: invite.status === 'invited' && paper.status !== 'published' ? 'expired' : statusOf(invite),
    title: paper.title,
    instructions: paper.instructions,
    durationMinutes: paper.durationMinutes,
    questionCount: paper.questions.length,
    expiresAt: invite.expiresAt.toISOString(),
    submittedAt: invite.submittedAt?.toISOString() ?? null,
  };
}

/** The paper as the candidate sees it: no correct answers, their own order, their saved choices. */
function paperFor(invite: CandidateAssessment, paper: Assessment) {
  const byId = new Map(paper.questions.map((q) => [q.id, q]));
  return {
    deadlineAt: invite.deadlineAt!.toISOString(),
    serverNow: new Date().toISOString(),
    questions: (invite.questionOrder ?? []).map((id) => byId.get(id)).filter((q) => q !== undefined).map((q) => ({ id: q.id, text: q.text, marks: q.marks, options: q.options })),
    answers: invite.answers ?? {},
  };
}

async function start(found: Found) {
  let invite = await settle(found);
  if (invite.status === 'submitted') throw new ApiError(409, 'ALREADY_SUBMITTED', 'This assessment has already been submitted.');
  if (invite.status === 'invited') {
    if (invite.expiresAt.getTime() < Date.now()) throw new ApiError(410, 'LINK_EXPIRED', 'This assessment has expired. Please contact the institute.');
    if (found.paper.status !== 'published') throw new ApiError(410, 'ASSESSMENT_CLOSED', 'This assessment is no longer open.');
    const now = new Date();
    invite = one(await db
      .update(candidateAssessments)
      .set({
        status: 'in_progress',
        startedAt: now,
        deadlineAt: new Date(now.getTime() + found.paper.durationMinutes * 60_000),
        questionOrder: shuffled(found.paper.questions.map((q) => q.id)),
        answers: {},
      })
      .where(eq(candidateAssessments.id, invite.id))
      .returning()
      );
  }
  return paperFor(invite, found.paper);
}

const answerSchema = z.object({ questionId: z.string().min(1).max(64), optionId: z.string().min(1).max(64) });

async function answer(found: Found, raw: unknown) {
  const { questionId, optionId } = answerSchema.parse(raw ?? {});
  const invite = await settle(found);
  if (invite.status === 'submitted') throw new ApiError(409, 'TIME_UP', invite.autoSubmitted ? 'Time is up: your saved answers were submitted.' : 'This assessment has already been submitted.');
  if (invite.status !== 'in_progress') throw new ApiError(409, 'NOT_STARTED', 'Start the assessment first.');
  const question = found.paper.questions.find((q) => q.id === questionId);
  if (!question || !question.options.some((o) => o.id === optionId)) throw ApiError.badRequest('That answer does not belong to this assessment.');
  // One key set in place, so answers saved in quick succession never overwrite
  // each other. The question id was checked against the paper above.
  await db
    .update(candidateAssessments)
    .set({ answers: sql`jsonb_set(coalesce(${candidateAssessments.answers}, '{}'::jsonb), ARRAY[${question.id}]::text[], to_jsonb(${optionId}::text), true)` })
    .where(eq(candidateAssessments.id, invite.id));
  return { saved: true };
}

async function submit(found: Found) {
  const invite = await settle(found);
  if (invite.status === 'invited') throw new ApiError(409, 'NOT_STARTED', 'Start the assessment first.');
  await grade(invite, found.paper, false);
  return { submitted: true };
}

/* Private link ------------------------------------------------------------------- */

/** What the landing page shows before the candidate starts. */
export async function openAssessment(raw: unknown) {
  const found = await byToken(raw);
  const invite = await settle(found);
  const application = first(await db.select({ name: jobApplications.name, jobTitle: jobApplications.jobTitle }).from(jobApplications).where(eq(jobApplications.id, invite.applicationId)));
  return { ...summary(invite, found.paper), candidate: application?.name.split(/\s+/)[0] ?? '', role: application?.jobTitle ?? null };
}

export const startAssessment = async (raw: unknown) => await start(await byToken(raw));
export const saveAnswer = async (raw: unknown) => await answer(await byToken(raw), raw);
export const submitAssessment = async (raw: unknown) => await submit(await byToken(raw));

/* Candidate portal (signed in) ---------------------------------------------------- */

/**
 * Applications are shown with a neutral status: whether a candidate was
 * selected is a result, and results stay with the office.
 */
const PORTAL_STATUS: Record<string, string> = {
  new: 'Received',
  reviewed: 'Under review',
  shortlisted: 'Under review',
  rejected: 'Under review',
  scheduled: 'Interview scheduled',
  // The outcome is the office's to tell; the portal never shows it.
  selected: 'Under review',
};

export async function candidateOverview(userId: string) {
  const apps = await db.select().from(jobApplications).where(eq(jobApplications.candidateUserId, userId)).orderBy(desc(jobApplications.createdAt));
  const ids = apps.map((a) => a.id);
  const interviews = ids.length
    ? await db.select().from(hiringInterviews).where(inArray(hiringInterviews.applicationId, ids)).orderBy(hiringInterviews.scheduledAt)
    : [];
  const invites = ids.length
    ? await db
        .select({ invite: candidateAssessments, paper: assessments })
        .from(candidateAssessments)
        .innerJoin(assessments, eq(assessments.id, candidateAssessments.assessmentId))
        .where(inArray(candidateAssessments.applicationId, ids))
        .orderBy(desc(candidateAssessments.createdAt))
        
    : [];
  const settled = await Promise.all(invites.map(async (r) => ({ invite: await settle(r), paper: r.paper })));
  return {
    applications: apps.map((a) => ({ id: a.id, jobTitle: a.jobTitle ?? 'General application', appliedOn: a.createdAt.toISOString(), status: PORTAL_STATUS[a.status] ?? 'Under review' })),
    // When, how and where -- never the interviewer's rating or feedback.
    interviews: interviews.map((i) => ({
      id: i.id,
      applicationId: i.applicationId,
      roundName: i.roundName,
      scheduledAt: i.scheduledAt.toISOString(),
      mode: i.mode,
      location: i.location,
      cancelled: i.result === 'cancelled',
    })),
    assessments: settled.map((r) => ({ ...summary(r.invite, r.paper), applicationId: r.invite.applicationId })),
  };
}

export const candidateStart = async (userId: string, id: string) => await start(await forCandidate(userId, id));
export const candidateAnswer = async (userId: string, id: string, raw: unknown) => await answer(await forCandidate(userId, id), raw);
export const candidateSubmit = async (userId: string, id: string) => await submit(await forCandidate(userId, id));

/** Published assessment modules listed on Interview Portal sign-in (metadata only, never answers). */
export async function listPublishedAssessmentModules(): Promise<AssessmentModuleOption[]> {
  const rows = await db
    .select({
      id: assessments.id,
      title: assessments.title,
      topic: assessments.topic,
      durationMinutes: assessments.durationMinutes,
      questions: assessments.questions,
    })
    .from(assessments)
    .where(eq(assessments.status, 'published'))
    .orderBy(asc(assessments.title));

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    topic: row.topic,
    durationMinutes: row.durationMinutes,
    questionCount: row.questions.length,
  }));
}

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Resolve or create a candidate assessment invitation when a candidate selects an
 * assessment module at Interview Portal sign-in. Returns the invitation id.
 */
export async function selectAssessmentForCandidateLogin(
  tx: DbTx,
  user: { id: string; email: string },
  assessmentId: string,
): Promise<string> {
  const paper = first(
    await tx
      .select()
      .from(assessments)
      .where(and(eq(assessments.id, assessmentId), eq(assessments.status, 'published'))),
  );
  if (!paper) {
    throw ApiError.unprocessable('That assessment module is not currently available. Please choose another one.', 'ASSESSMENT_UNAVAILABLE');
  }

  let apps = await tx
    .select()
    .from(jobApplications)
    .where(eq(jobApplications.candidateUserId, user.id))
    .orderBy(desc(jobApplications.createdAt));

  if (apps.length === 0) {
    apps = await tx
      .select()
      .from(jobApplications)
      .where(sql`lower(${jobApplications.email}) = ${user.email.trim().toLowerCase()}`)
      .orderBy(desc(jobApplications.createdAt));
    const unlinked = apps.filter((a) => !a.candidateUserId).map((a) => a.id);
    if (unlinked.length > 0) {
      await tx.update(jobApplications).set({ candidateUserId: user.id }).where(inArray(jobApplications.id, unlinked));
    }
  }

  if (apps.length === 0) {
    throw ApiError.unprocessable('No job application is linked to this candidate account yet.', 'NO_APPLICATION');
  }

  const appIds = apps.map((a) => a.id);
  const existingInvites = await tx
    .select()
    .from(candidateAssessments)
    .where(and(inArray(candidateAssessments.applicationId, appIds), eq(candidateAssessments.assessmentId, paper.id)))
    .orderBy(desc(candidateAssessments.createdAt));

  const now = Date.now();
  const reusable = existingInvites.find(
    (inv) => inv.status === 'in_progress' || inv.status === 'submitted' || (inv.status === 'invited' && inv.expiresAt.getTime() > now),
  );
  if (reusable) return reusable.id;

  const tokenHash = createHash('sha256').update(randomBytes(24).toString('base64url')).digest('hex');
  const created = one(
    await tx
      .insert(candidateAssessments)
      .values({
        applicationId: apps[0]!.id,
        assessmentId: paper.id,
        tokenHash,
        expiresAt: new Date(now + ASSESSMENT_LINK_DAYS.max * 86_400_000),
        invitedById: null,
      })
      .returning(),
  );
  return created.id;
}
