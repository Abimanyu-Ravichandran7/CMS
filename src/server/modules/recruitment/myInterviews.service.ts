/**
 * The interviewer's own side of recruitment (the "My interviews" page).
 *
 * Anyone holding interviews:feedback sees only the rounds assigned to them:
 * the candidate's application details needed to interview (name, contact,
 * vacancy, qualification, experience, cover note, resume) -- not HR's
 * private notes, family details or address -- and records their own
 * outcome, rating and written feedback. Every check is against the
 * interview's assigned interviewer, on the server; scheduling, reassigning
 * and everything else stays with HR (applications:write).
 */

import { INTERVIEW_ATTENDANCE_STATUSES, INTERVIEW_RESULTS, optionalString } from '@ims/shared';
import { and, asc, desc, eq, gte, lt } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db';
import { hiringInterviews, jobApplications, type HiringInterview } from '../../db/schema';
import { recordAudit } from '../../services/audit';
import { ApiError } from '../../utils/ApiError';
import type { RequestContext } from '../../utils/context';
import { downloadResume } from '../website/intake.service';
import { first } from '../../db/query';

const columns = {
  interview: hiringInterviews,
  candidate: {
    id: jobApplications.id,
    name: jobApplications.name,
    email: jobApplications.email,
    phone: jobApplications.phone,
    jobTitle: jobApplications.jobTitle,
    qualification: jobApplications.qualification,
    experience: jobApplications.experience,
    coverNote: jobApplications.coverNote,
    resumeName: jobApplications.resumeName,
    resumeKey: jobApplications.resumeKey,
  },
};

type Row = { interview: HiringInterview; candidate: { id: string; name: string; email: string; phone: string; jobTitle: string | null; qualification: string | null; experience: string | null; coverNote: string | null; resumeName: string | null; resumeKey: string | null } };

function toDto(r: Row) {
  const i = r.interview;
  const { resumeKey, ...candidate } = r.candidate;
  return {
    id: i.id,
    roundNumber: i.roundNumber,
    roundName: i.roundName,
    scheduledAt: i.scheduledAt.toISOString(),
    mode: i.mode,
    location: i.location,
    result: i.result,
    attendanceStatus: i.attendanceStatus,
    rating: i.rating,
    feedback: i.feedback,
    updatedAt: i.updatedAt.toISOString(),
    candidate: { ...candidate, hasResume: Boolean(resumeKey) },
  };
}

export type MyInterviewDto = ReturnType<typeof toDto>;

/** The signed-in person's interviews: upcoming (soonest first), then past (latest first). */
export async function listMyInterviews(ctx: RequestContext) {
  const now = new Date();
  const upcoming = await db
    .select(columns)
    .from(hiringInterviews)
    .innerJoin(jobApplications, eq(jobApplications.id, hiringInterviews.applicationId))
    .where(and(eq(hiringInterviews.interviewerId, ctx.actorId), gte(hiringInterviews.scheduledAt, now)))
    .orderBy(asc(hiringInterviews.scheduledAt))
    ;
  const past = await db
    .select(columns)
    .from(hiringInterviews)
    .innerJoin(jobApplications, eq(jobApplications.id, hiringInterviews.applicationId))
    .where(and(eq(hiringInterviews.interviewerId, ctx.actorId), lt(hiringInterviews.scheduledAt, now)))
    .orderBy(desc(hiringInterviews.scheduledAt))
    .limit(200)
    ;
  return { upcoming: upcoming.map(toDto), past: past.map(toDto) };
}

/** One of the person's interviews; anyone else's is a 404 (nothing is revealed). */
async function ownInterview(ctx: RequestContext, id: string): Promise<Row> {
  const row = first(await db.select(columns).from(hiringInterviews).innerJoin(jobApplications, eq(jobApplications.id, hiringInterviews.applicationId)).where(eq(hiringInterviews.id, id)));
  if (!row || row.interview.interviewerId !== ctx.actorId) throw ApiError.notFound('Interview');
  return row;
}

export async function getMyInterview(ctx: RequestContext, id: string) {
  return toDto(await ownInterview(ctx, id));
}

/** The candidate's resume, for the interviewer of one of their rounds (the opening is audited). */
export async function myInterviewResume(ctx: RequestContext, id: string) {
  const row = await ownInterview(ctx, id);
  return await downloadResume(ctx, row.candidate.id);
}

const feedbackSchema = z
  .object({
    // The interviewer records how the round went; scheduling stays with HR.
    result: z.enum(INTERVIEW_RESULTS.filter((r) => r !== 'cancelled') as ['scheduled', 'passed', 'failed', 'no_show']),
    attendanceStatus: z.enum(INTERVIEW_ATTENDANCE_STATUSES),
    rating: z.number().int().min(1).max(5).nullable(),
    feedback: optionalString(4000).nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to save' });

export async function giveFeedback(ctx: RequestContext, id: string, raw: unknown) {
  const input = feedbackSchema.parse(raw ?? {});
  const row = await ownInterview(ctx, id);
  if (row.interview.result === 'cancelled' || row.interview.attendanceStatus === 'interview_cancelled') {
    throw ApiError.unprocessable('This round was cancelled by HR.', 'INTERVIEW_CANCELLED');
  }
  const set: Partial<HiringInterview> = {};
  if (input.result !== undefined) set.result = input.result;
  if (input.attendanceStatus !== undefined) {
    set.attendanceStatus = input.attendanceStatus;
    if (input.result === undefined) {
      if (input.attendanceStatus === 'interview_not_attended') set.result = 'no_show';
      else if (input.attendanceStatus === 'interview_cancelled') set.result = 'cancelled';
    }
  } else if (input.result !== undefined) {
    set.attendanceStatus =
      input.result === 'no_show'
        ? 'interview_not_attended'
        : input.result === 'passed' || input.result === 'failed'
          ? 'interview_attended'
          : 'interview_scheduled';
  }
  if (input.rating !== undefined) set.rating = input.rating;
  if (input.feedback !== undefined) set.feedback = input.feedback ?? null;
  await db.transaction(async (tx) => {
    await tx.update(hiringInterviews).set(set).where(eq(hiringInterviews.id, id));
    await recordAudit(tx, ctx, {
      action:
        (input.result && input.result !== row.interview.result) ||
        (input.attendanceStatus && input.attendanceStatus !== row.interview.attendanceStatus)
          ? 'status_change'
          : 'update',
      entityType: 'hiring_interview',
      entityId: id,
      summary: `Gave feedback on ${row.interview.roundName} with ${row.candidate.name}${input.attendanceStatus || input.result ? ` (${input.attendanceStatus ?? input.result})` : ''}`,
      before: { result: row.interview.result, attendanceStatus: row.interview.attendanceStatus, rating: row.interview.rating, feedback: row.interview.feedback },
      after: set,
    });
  });
  return await getMyInterview(ctx, id);
}
