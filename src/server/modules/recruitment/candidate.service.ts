/**
 * A candidate taking an assessment through their private link. No account:
 * the link's token is the key (only its hash is stored). The correct answers
 * never leave the server; answers are saved as the candidate goes, so a
 * refresh or a dropped connection loses nothing; the clock is the server's,
 * and an attempt past its deadline is graded with what was saved by then.
 */

import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db';
import { assessments, candidateAssessments, jobApplications, type Assessment, type CandidateAssessment } from '../../db/schema';
import { ApiError } from '../../utils/ApiError';
import { notifyPermission, safely } from '../notifications/notifications.service';
import { hashToken } from './recruitment.service';

/** Answers arriving this long after the deadline (network delay) still count. */
const GRACE_MS = 5_000;

const tokenSchema = z.object({ token: z.string().trim().min(20).max(100) });

async function byToken(raw: unknown): Promise<{ invite: CandidateAssessment; paper: Assessment }> {
  const { token } = tokenSchema.parse(raw ?? {});
  const row = await db
    .select({ invite: candidateAssessments, paper: assessments })
    .from(candidateAssessments)
    .innerJoin(assessments, eq(assessments.id, candidateAssessments.assessmentId))
    .where(eq(candidateAssessments.tokenHash, hashToken(token)))
    .get();
  if (!row) throw new ApiError(404, 'LINK_NOT_FOUND', 'This assessment link is not valid. Please check it, or ask the institute for a new one.');
  return row;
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
  const answers = invite.answers ?? {};
  const score = paper.questions.reduce((sum, q) => sum + (answers[q.id] === q.correctOptionId ? q.marks : 0), 0);
  const total = paper.totalMarks || paper.questions.reduce((sum, q) => sum + q.marks, 0);
  const percentBps = total > 0 ? Math.round((score / total) * 10_000) : 0;
  const graded = await db
    .update(candidateAssessments)
    .set({ status: 'submitted', submittedAt: new Date(), autoSubmitted: auto, score, totalMarks: total, percentBps, passed: percentBps >= paper.passPercent * 100 })
    .where(eq(candidateAssessments.id, invite.id))
    .returning()
    .get();
  const application = await db.select({ name: jobApplications.name }).from(jobApplications).where(eq(jobApplications.id, invite.applicationId)).get();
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
async function settle(invite: CandidateAssessment, paper: Assessment): Promise<CandidateAssessment> {
  if (invite.status === 'in_progress' && invite.deadlineAt && Date.now() > invite.deadlineAt.getTime() + GRACE_MS) {
    return await grade(invite, paper, true);
  }
  return invite;
}

function result(invite: CandidateAssessment) {
  return { score: invite.score, totalMarks: invite.totalMarks, percent: invite.percentBps === null ? null : invite.percentBps / 100, passed: invite.passed, autoSubmitted: invite.autoSubmitted };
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

/** What the landing page shows before the candidate starts (or the result, after). */
export async function openAssessment(raw: unknown) {
  const found = await byToken(raw);
  const invite = await settle(found.invite, found.paper);
  const application = await db.select({ name: jobApplications.name, jobTitle: jobApplications.jobTitle }).from(jobApplications).where(eq(jobApplications.id, invite.applicationId)).get();
  const expired = invite.status === 'invited' && invite.expiresAt.getTime() < Date.now();
  return {
    status: expired ? 'expired' : invite.status,
    candidate: application?.name.split(/\s+/)[0] ?? '',
    role: application?.jobTitle ?? null,
    title: found.paper.title,
    instructions: found.paper.instructions,
    durationMinutes: found.paper.durationMinutes,
    questionCount: found.paper.questions.length,
    passPercent: found.paper.passPercent,
    expiresAt: invite.expiresAt.toISOString(),
    result: invite.status === 'submitted' ? result(invite) : null,
  };
}

/** Start the clock (or resume an attempt already running). */
export async function startAssessment(raw: unknown) {
  const found = await byToken(raw);
  let invite = await settle(found.invite, found.paper);
  if (invite.status === 'submitted') throw new ApiError(409, 'ALREADY_SUBMITTED', 'This assessment has already been submitted.');
  if (invite.status === 'invited') {
    if (invite.expiresAt.getTime() < Date.now()) throw new ApiError(410, 'LINK_EXPIRED', 'This assessment link has expired. Please ask the institute for a new one.');
    if (found.paper.status !== 'published') throw new ApiError(410, 'ASSESSMENT_CLOSED', 'This assessment is no longer open.');
    const now = new Date();
    invite = await db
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
      .get();
  }
  return paperFor(invite, found.paper);
}

const answerSchema = tokenSchema.extend({ questionId: z.string().min(1).max(64), optionId: z.string().min(1).max(64) });

export async function saveAnswer(raw: unknown) {
  const { questionId, optionId } = answerSchema.parse(raw ?? {});
  const found = await byToken(raw);
  const invite = await settle(found.invite, found.paper);
  if (invite.status === 'submitted') throw new ApiError(409, 'TIME_UP', invite.autoSubmitted ? 'Time is up: your saved answers were submitted.' : 'This assessment has already been submitted.');
  if (invite.status !== 'in_progress') throw new ApiError(409, 'NOT_STARTED', 'Start the assessment first.');
  const question = found.paper.questions.find((q) => q.id === questionId);
  if (!question || !question.options.some((o) => o.id === optionId)) throw ApiError.badRequest('That answer does not belong to this assessment.');
  // One key set in place, so answers saved in quick succession never overwrite
  // each other. The question id was checked against the paper above.
  await db
    .update(candidateAssessments)
    .set({ answers: sql`json_set(coalesce(${candidateAssessments.answers}, '{}'), ${`$."${question.id}"`}, ${optionId})` })
    .where(eq(candidateAssessments.id, invite.id))
    .run();
  return { saved: true };
}

export async function submitAssessment(raw: unknown) {
  const found = await byToken(raw);
  const invite = await settle(found.invite, found.paper);
  if (invite.status === 'invited') throw new ApiError(409, 'NOT_STARTED', 'Start the assessment first.');
  return result(await grade(invite, found.paper, false));
}
