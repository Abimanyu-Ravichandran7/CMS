/**
 * Recruitment after a job application (the HR side):
 *
 *   - interview rounds: when, how, who interviews, the result, a 1-5 rating
 *     and written feedback (the interviewer is notified when assigned);
 *   - online assessments: multiple-choice papers HR writes and publishes;
 *   - invitations: a private, expiring link per candidate. Only a hash of its
 *     token is stored; the link is shown (and optionally emailed) once.
 *
 * Candidates take the test through candidate.service.ts. Grading always
 * happens on the server, against the paper as it was published.
 */

import { createHash, randomBytes } from 'node:crypto';
import {
  ASSESSMENT_LINK_DAYS,
  hasPermission,
  idSchema,
  INTERVIEW_ATTENDANCE_STATUSES,
  INTERVIEW_MODES,
  INTERVIEW_RESULTS,
  newId,
  nonEmptyString,
  optionalString,
  timestampSchema,
  type AssessmentStatus,
  type CompletedAssessmentCandidateDto,
  type InterviewAttendanceStatus,
  type InterviewResult,
} from '@ims/shared';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { env } from '../../config/env';
import { db } from '../../db';
import { assessments, candidateAssessments, hiringInterviews, jobApplications, users, type Assessment, type AssessmentQuestion, type CandidateAssessment, type HiringInterview, type JobApplication } from '../../db/schema';
import { recordAudit } from '../../services/audit';
import { sendMail } from '../../services/mailer';
import { getSettings } from '../../services/settings';
import { ApiError } from '../../utils/ApiError';
import type { RequestContext } from '../../utils/context';
import { notifyUsers, safely } from '../notifications/notifications.service';
import { permissionsFor } from '../users/serialize';
import { candidateLoginUrl } from './candidateAccount';
import { first, one } from '../../db/query';

async function applicationRow(id: string): Promise<JobApplication> {
  const row = first(await db.select().from(jobApplications).where(eq(jobApplications.id, id)));
  if (!row) throw ApiError.notFound('Application');
  return row;
}

/* ------------------------------------------------------------------ *
 * Interview rounds
 * ------------------------------------------------------------------ */

const MODE_LABEL: Record<string, string> = { in_person: 'In person', phone: 'Phone', video: 'Video call' };

function attendanceForResult(result: InterviewResult): InterviewAttendanceStatus {
  if (result === 'cancelled') return 'interview_cancelled';
  if (result === 'no_show') return 'interview_not_attended';
  if (result === 'passed' || result === 'failed') return 'interview_attended';
  return 'interview_scheduled';
}

const interviewSchema = z.object({
  roundName: nonEmptyString(120, 'Round'),
  scheduledAt: timestampSchema,
  mode: z.enum(INTERVIEW_MODES).default('in_person'),
  location: optionalString(300),
  interviewerId: z.string().min(1).max(64).nullish(),
  attendanceStatus: z.enum(INTERVIEW_ATTENDANCE_STATUSES).default('interview_scheduled'),
});

// Every field optional and WITHOUT defaults: an update changes only what it
// names (a default here once reset the mode to "in person" on every edit).
const interviewUpdateSchema = z
  .object({
    roundName: nonEmptyString(120, 'Round'),
    scheduledAt: timestampSchema,
    mode: z.enum(INTERVIEW_MODES),
    location: optionalString(300),
    interviewerId: z.string().min(1).max(64).nullish(),
    result: z.enum(INTERVIEW_RESULTS),
    attendanceStatus: z.enum(INTERVIEW_ATTENDANCE_STATUSES),
    rating: z.number().int().min(1).max(5).nullable(),
    feedback: optionalString(4000).nullable(),
  })
  .partial();

async function assertInterviewer(id: string | null | undefined): Promise<void> {
  if (!id) return;
  const user = first(await db.select({ isActive: users.isActive, accountType: users.accountType }).from(users).where(eq(users.id, id)));
  if (!user || !user.isActive || user.accountType === 'student' || user.accountType === 'candidate') {
    throw ApiError.validation([{ path: 'interviewerId', message: 'Choose an active member of staff or faculty' }]);
  }
}

function interviewDto(i: HiringInterview & { interviewerName?: string | null }) {
  return {
    id: i.id,
    applicationId: i.applicationId,
    roundNumber: i.roundNumber,
    roundName: i.roundName,
    scheduledAt: i.scheduledAt.toISOString(),
    mode: i.mode,
    location: i.location,
    interviewerId: i.interviewerId,
    interviewerName: i.interviewerName ?? null,
    result: i.result,
    attendanceStatus: i.attendanceStatus,
    rating: i.rating,
    feedback: i.feedback,
    createdAt: i.createdAt.toISOString(),
  };
}

async function notifyInterviewer(i: HiringInterview, candidate: string): Promise<void> {
  if (!i.interviewerId) return;
  const settings = getSettings();
  const when = new Intl.DateTimeFormat(settings.locale, { timeZone: settings.timezone, dateStyle: 'medium', timeStyle: 'short' }).format(i.scheduledAt);
  const interviewer = first(await db.select().from(users).where(eq(users.id, i.interviewerId)));
  // The notice opens the interviewer's own dashboard when they have it, else
  // HR's application list if they can read it; otherwise the notice itself
  // carries what they need.
  const held = interviewer ? await permissionsFor(interviewer) : [];
  const link = hasPermission(held, 'interviews:feedback') ? `/interviews?interview=${i.id}` : hasPermission(held, 'applications:read') ? '/admin/applications' : null;
  await safely('interviewer notice', () =>
    notifyUsers([i.interviewerId!], {
      type: 'interview_upcoming',
      title: `Interview: ${candidate} (${i.roundName})`,
      body: [when, MODE_LABEL[i.mode] ?? i.mode, i.location].filter(Boolean).join(' · '),
      link,
      entityType: 'hiring_interview',
      entityId: i.id,
      dedupeKey: `hiring-interview:${i.id}:${i.interviewerId}:${i.scheduledAt.getTime()}`,
    }),
  );
}

export async function addInterview(ctx: RequestContext, applicationId: string, raw: unknown) {
  const input = interviewSchema.parse(raw ?? {});
  const application = await applicationRow(applicationId);
  await assertInterviewer(input.interviewerId);
  const created = await db.transaction(async (tx) => {
    const last = first(await tx
      .select({ n: sql<number>`coalesce(max(${hiringInterviews.roundNumber}), 0)`.mapWith(Number) })
      .from(hiringInterviews)
      .where(eq(hiringInterviews.applicationId, applicationId))
      );
    const row = one(await tx
      .insert(hiringInterviews)
      .values({
        applicationId,
        roundNumber: (last?.n ?? 0) + 1,
        roundName: input.roundName,
        scheduledAt: new Date(input.scheduledAt),
        mode: input.mode,
        location: input.location ?? null,
        interviewerId: input.interviewerId ?? null,
        attendanceStatus: input.attendanceStatus,
        createdById: ctx.actorId || null,
      })
      .returning()
      );
    // Scheduling moves a new or reviewed application to "interview scheduled".
    if (application.status === 'new' || application.status === 'reviewed' || application.status === 'shortlisted') {
      await tx.update(jobApplications).set({ status: 'scheduled' }).where(eq(jobApplications.id, applicationId));
    }
    await recordAudit(tx, ctx, { action: 'create', entityType: 'hiring_interview', entityId: row.id, summary: `Scheduled ${row.roundName} for ${application.name}` });
    return row;
  });
  await notifyInterviewer(created, application.name);
  return interviewDto(created);
}

export async function updateInterview(ctx: RequestContext, interviewId: string, raw: unknown) {
  const input = interviewUpdateSchema.parse(raw ?? {});
  const existing = first(await db.select().from(hiringInterviews).where(eq(hiringInterviews.id, interviewId)));
  if (!existing) throw ApiError.notFound('Interview');
  if (input.interviewerId !== undefined) await assertInterviewer(input.interviewerId);
  const set: Partial<HiringInterview> = {};
  if (input.roundName !== undefined) set.roundName = input.roundName;
  if (input.scheduledAt !== undefined) set.scheduledAt = new Date(input.scheduledAt);
  if (input.mode !== undefined) set.mode = input.mode;
  if (input.location !== undefined) set.location = input.location ?? null;
  if (input.interviewerId !== undefined) set.interviewerId = input.interviewerId ?? null;
  if (input.result !== undefined) set.result = input.result;
  if (input.attendanceStatus !== undefined) {
    set.attendanceStatus = input.attendanceStatus;
    if (input.result === undefined) {
      if (input.attendanceStatus === 'interview_cancelled') set.result = 'cancelled';
      else if (input.attendanceStatus === 'interview_not_attended') set.result = 'no_show';
      else if (
        (input.attendanceStatus === 'interview_scheduled' || input.attendanceStatus === 'interview_rescheduled') &&
        (existing.result === 'cancelled' || existing.result === 'no_show')
      ) {
        set.result = 'scheduled';
      }
    }
  } else if (input.result !== undefined) {
    set.attendanceStatus = attendanceForResult(input.result);
  }
  if (input.rating !== undefined) set.rating = input.rating;
  if (input.feedback !== undefined) set.feedback = input.feedback ?? null;
  if (Object.keys(set).length === 0) return interviewDto(existing);
  const updated = await db.transaction(async (tx) => {
    const row = one(await tx.update(hiringInterviews).set(set).where(eq(hiringInterviews.id, interviewId)).returning());
    const statusChanged =
      (input.result !== undefined && input.result !== existing.result) ||
      (input.attendanceStatus !== undefined && input.attendanceStatus !== existing.attendanceStatus);
    const label = input.attendanceStatus ?? input.result;
    await recordAudit(tx, ctx, {
      action: statusChanged ? 'status_change' : 'update',
      entityType: 'hiring_interview',
      entityId: interviewId,
      summary: `Updated ${row.roundName}${label ? ` (${label})` : ''}`,
    });
    return row;
  });
  const reassigned = set.interviewerId !== undefined && set.interviewerId !== existing.interviewerId;
  const moved = set.scheduledAt !== undefined && set.scheduledAt.getTime() !== existing.scheduledAt.getTime();
  if (reassigned || moved) await notifyInterviewer(updated, (await applicationRow(updated.applicationId)).name);
  return interviewDto(updated);
}

/** Active staff and faculty who can interview (for the picker). */
export async function interviewerOptions() {
  return await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(eq(users.isActive, true), inArray(users.accountType, ['team', 'faculty'])))
    .orderBy(asc(users.name))
    ;
}

/* ------------------------------------------------------------------ *
 * Assessments (the papers)
 * ------------------------------------------------------------------ */

const questionInputSchema = z
  .object({
    text: nonEmptyString(4000, 'Question'),
    marks: z.coerce.number().int().min(1).max(100).default(1),
    options: z
      .array(z.object({ text: nonEmptyString(500, 'Option'), isCorrect: z.boolean().default(false) }))
      .min(2, 'Give at least two options')
      .max(8, 'At most eight options'),
  })
  .superRefine((q, issue) => {
    if (q.options.filter((o) => o.isCorrect).length !== 1) issue.addIssue({ code: 'custom', path: ['options'], message: 'Mark exactly one option as correct' });
  });

const assessmentSchema = z.object({
  title: nonEmptyString(200, 'Title'),
  topic: optionalString(120),
  instructions: optionalString(4000),
  durationMinutes: z.coerce.number().int().min(1).max(240).default(20),
  passPercent: z.coerce.number().int().min(0).max(100).default(50),
  questions: z.array(questionInputSchema).max(200).default([]),
});

function storedQuestions(input: z.output<typeof questionInputSchema>[]): AssessmentQuestion[] {
  return input.map((q) => {
    const options = q.options.map((o) => ({ id: newId(), text: o.text, isCorrect: o.isCorrect }));
    return { id: newId(), text: q.text, marks: q.marks, options: options.map(({ id, text }) => ({ id, text })), correctOptionId: options.find((o) => o.isCorrect)!.id };
  });
}

/**
 * The paper in the editor's shape. The correct answers are included only for
 * those who may edit assessments (applications:write); anyone who can only
 * view applications sees the questions without the key.
 */
function assessmentDto(a: Assessment, counts?: { invited: number; submitted: number }, withAnswers = true) {
  return {
    id: a.id,
    title: a.title,
    topic: a.topic,
    instructions: a.instructions,
    durationMinutes: a.durationMinutes,
    passPercent: a.passPercent,
    status: a.status,
    totalMarks: a.status === 'draft' ? a.questions.reduce((sum, q) => sum + q.marks, 0) : a.totalMarks,
    questions: a.questions.map((q) => ({ id: q.id, text: q.text, marks: q.marks, options: q.options.map((o) => (withAnswers ? { text: o.text, isCorrect: o.id === q.correctOptionId } : { text: o.text })) })),
    invited: counts?.invited ?? 0,
    submitted: counts?.submitted ?? 0,
    updatedAt: a.updatedAt.toISOString(),
  };
}

async function assessmentRow(id: string): Promise<Assessment> {
  const row = first(await db.select().from(assessments).where(eq(assessments.id, id)));
  if (!row) throw ApiError.notFound('Assessment');
  return row;
}

export async function listAssessments(withAnswers = true) {
  const rows = await db.select().from(assessments).orderBy(desc(assessments.updatedAt));
  const usage = await db
    .select({
      id: candidateAssessments.assessmentId,
      invited: sql<number>`count(*)`.mapWith(Number),
      submitted: sql<number>`coalesce(sum(case when ${candidateAssessments.status} = 'submitted' then 1 else 0 end), 0)`.mapWith(Number),
    })
    .from(candidateAssessments)
    .groupBy(candidateAssessments.assessmentId)
    ;
  const byId = new Map(usage.map((u) => [u.id, { invited: u.invited, submitted: u.submitted ?? 0 }]));
  return rows.map((r) => assessmentDto(r, byId.get(r.id), withAnswers));
}

export async function getAssessment(id: string, withAnswers = true) {
  return assessmentDto(await assessmentRow(id), undefined, withAnswers);
}

export async function createAssessment(ctx: RequestContext, raw: unknown) {
  const input = assessmentSchema.parse(raw ?? {});
  const row = await db.transaction(async (tx) => {
    const created = one(await tx
      .insert(assessments)
      .values({ ...input, topic: input.topic ?? null, instructions: input.instructions ?? null, questions: storedQuestions(input.questions), createdById: ctx.actorId || null })
      .returning()
      );
    await recordAudit(tx, ctx, { action: 'create', entityType: 'assessment', entityId: created.id, summary: `Created assessment "${created.title}"` });
    return created;
  });
  return assessmentDto(row);
}

/** Only a draft can change: candidates must all sit the paper that was published. */
export async function updateAssessment(ctx: RequestContext, id: string, raw: unknown) {
  const existing = await assessmentRow(id);
  if (existing.status !== 'draft') throw ApiError.conflict('Only a draft can be edited. Make a copy to change a published assessment.', 'NOT_DRAFT');
  const input = assessmentSchema.parse(raw ?? {});
  const row = await db.transaction(async (tx) => {
    const updated = one(await tx
      .update(assessments)
      .set({ ...input, topic: input.topic ?? null, instructions: input.instructions ?? null, questions: storedQuestions(input.questions) })
      .where(eq(assessments.id, id))
      .returning()
      );
    await recordAudit(tx, ctx, { action: 'update', entityType: 'assessment', entityId: id, summary: `Edited assessment "${updated.title}"` });
    return updated;
  });
  return assessmentDto(row);
}

const STATUS_MOVES: Record<AssessmentStatus, AssessmentStatus[]> = { draft: ['published'], published: ['archived'], archived: ['published'] };

export async function setAssessmentStatus(ctx: RequestContext, id: string, raw: unknown) {
  const { status } = z.object({ status: z.enum(['published', 'archived']) }).parse(raw ?? {});
  const existing = await assessmentRow(id);
  if (!STATUS_MOVES[existing.status].includes(status)) throw ApiError.conflict(`A ${existing.status} assessment cannot be ${status}.`, 'BAD_TRANSITION');
  if (status === 'published' && existing.questions.length === 0) throw ApiError.unprocessable('Add at least one question before publishing.', 'NO_QUESTIONS');
  const totalMarks = existing.status === 'draft' ? existing.questions.reduce((sum, q) => sum + q.marks, 0) : existing.totalMarks;
  const row = await db.transaction(async (tx) => {
    const updated = one(await tx.update(assessments).set({ status, totalMarks }).where(eq(assessments.id, id)).returning());
    await recordAudit(tx, ctx, { action: 'status_change', entityType: 'assessment', entityId: id, summary: `${status === 'published' ? 'Published' : 'Archived'} assessment "${updated.title}"` });
    return updated;
  });
  return assessmentDto(row);
}

/** A new draft with the same questions (the way to change a published paper). */
export async function copyAssessment(ctx: RequestContext, id: string) {
  const source = await assessmentRow(id);
  const questions = source.questions.map((q) => ({ text: q.text, marks: q.marks, options: q.options.map((o) => ({ text: o.text, isCorrect: o.id === q.correctOptionId })) }));
  return await createAssessment(ctx, { title: `${source.title} (copy)`.slice(0, 200), topic: source.topic ?? undefined, instructions: source.instructions ?? undefined, durationMinutes: source.durationMinutes, passPercent: source.passPercent, questions });
}

/* ------------------------------------------------------------------ *
 * Invitations and results
 * ------------------------------------------------------------------ */

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function assessmentLink(token: string): string {
  return `${env.APP_URL.replace(/\/+$/, '')}/careers/assessment?t=${token}`;
}

const inviteSchema = z.object({
  assessmentId: z.string().min(1).max(64),
  days: z.coerce.number().int().min(ASSESSMENT_LINK_DAYS.min).max(ASSESSMENT_LINK_DAYS.max).default(ASSESSMENT_LINK_DAYS.default),
  email: z.boolean().default(true),
});

/** HR sees the result and, per question, what was chosen and whether it was right. */
function candidateAssessmentDto(c: CandidateAssessment, paper?: Assessment) {
  const expired = c.status === 'invited' && c.expiresAt.getTime() < Date.now();
  return {
    id: c.id,
    applicationId: c.applicationId,
    assessmentId: c.assessmentId,
    assessmentTitle: paper?.title ?? null,
    status: expired ? 'expired' : c.status,
    expiresAt: c.expiresAt.toISOString(),
    startedAt: c.startedAt?.toISOString() ?? null,
    submittedAt: c.submittedAt?.toISOString() ?? null,
    autoSubmitted: c.autoSubmitted,
    score: c.score,
    totalMarks: c.totalMarks,
    percent: c.percentBps === null ? null : c.percentBps / 100,
    passed: c.passed,
    answers:
      c.status === 'submitted' && paper
        ? paper.questions.map((q) => {
            const chosen = c.answers?.[q.id];
            return { question: q.text, chosen: q.options.find((o) => o.id === chosen)?.text ?? null, correct: chosen === q.correctOptionId, marks: q.marks };
          })
        : null,
    createdAt: c.createdAt.toISOString(),
  };
}

/** Create an invitation; the plain token exists only in this call's result. */
async function createInvitation(actorId: string | null, application: JobApplication, paper: Assessment, days: number) {
  const token = randomBytes(24).toString('base64url');
  const row = one(await db
    .insert(candidateAssessments)
    .values({ applicationId: application.id, assessmentId: paper.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + days * 86_400_000), invitedById: actorId || null })
    .returning()
    );
  return { row, token };
}

/**
 * Tell the candidate. With a candidate login they sign in and press Start
 * (the careers page has the button); without one they get the private link.
 */
async function emailInvitation(application: JobApplication, paper: Assessment, row: CandidateAssessment, link: string): Promise<boolean> {
  const institute = getSettings().legalName || getSettings().name;
  const until = row.expiresAt.toISOString().slice(0, 10);
  const how = application.candidateUserId
    ? [`Sign in to the Interview Portal and press "Start assessment" (available until ${until}):`, candidateLoginUrl(), '', 'Username: your email address. Password: the mobile number you gave on the application form.']
    : [`Open this link to begin; it works until ${until}:`, link];
  try {
    await sendMail({
      to: [application.email],
      subject: `Your assessment from ${institute}`,
      text: [
        `Dear ${application.name},`,
        '',
        `Thank you for applying${application.jobTitle ? ` for ${application.jobTitle}` : ''}. As the next step, please take the online assessment "${paper.title}" (${paper.durationMinutes} minutes, ${paper.questions.length} questions).`,
        '',
        ...how,
        '',
        'The timer starts when you press Start, and your answers are saved as you go.',
        '',
        institute,
      ].join('\n'),
    });
    return true;
  } catch {
    return false; // HR still has the link to share another way.
  }
}

export async function inviteToAssessment(ctx: RequestContext, applicationId: string, raw: unknown) {
  const input = inviteSchema.parse(raw ?? {});
  const application = await applicationRow(applicationId);
  const paper = await assessmentRow(input.assessmentId);
  if (paper.status !== 'published') throw ApiError.unprocessable('Only a published assessment can be sent to candidates.', 'NOT_PUBLISHED');

  const { row, token } = await createInvitation(ctx.actorId, application, paper, input.days);
  await recordAudit(db, ctx, { action: 'create', entityType: 'candidate_assessment', entityId: row.id, summary: `Invited ${application.name} to the assessment "${paper.title}"` });
  const link = assessmentLink(token);
  const emailed = input.email ? await emailInvitation(application, paper, row, link) : false;
  return { invitation: candidateAssessmentDto(row, paper), link, emailed };
}

/**
 * The vacancy's own assessment, given to every applicant automatically. With a
 * candidate login the welcome email already says how to start it; otherwise
 * the private link is emailed. Returns false when there is nothing to give.
 */
export async function assignVacancyAssessment(application: JobApplication, assessmentId: string, options: { welcomeSent: boolean }): Promise<boolean> {
  // A vacancy carried over from the old site may name a test by an id that is not one of ours.
  if (!idSchema.safeParse(assessmentId).success) return false;
  const paper = first(await db.select().from(assessments).where(eq(assessments.id, assessmentId)));
  if (!paper || paper.status !== 'published') return false;
  const { row, token } = await createInvitation(null, application, paper, ASSESSMENT_LINK_DAYS.max);
  // A brand-new candidate's welcome email already explains it; anyone else
  // (a returning candidate, or one without a login) is told now.
  if (!options.welcomeSent || !application.candidateUserId) await emailInvitation(application, paper, row, assessmentLink(token));
  return true;
}

/** Everything HR needs on one application: interview rounds and assessment results. */
export async function recruitmentFor(applicationId: string) {
  await applicationRow(applicationId);
  const interviews = await db
    .select({ interview: hiringInterviews, interviewerName: users.name })
    .from(hiringInterviews)
    .leftJoin(users, eq(users.id, hiringInterviews.interviewerId))
    .where(eq(hiringInterviews.applicationId, applicationId))
    .orderBy(asc(hiringInterviews.roundNumber))
    ;
  const invited = await db
    .select({ invitation: candidateAssessments, paper: assessments })
    .from(candidateAssessments)
    .innerJoin(assessments, eq(assessments.id, candidateAssessments.assessmentId))
    .where(eq(candidateAssessments.applicationId, applicationId))
    .orderBy(desc(candidateAssessments.createdAt))
    ;
  return {
    interviews: interviews.map((r) => interviewDto({ ...r.interview, interviewerName: r.interviewerName })),
    assessments: invited.map((r) => candidateAssessmentDto(r.invitation, r.paper)),
  };
}

/** Career applications (with optional submitted assessment details), newest first. */
export async function listCompletedAssessmentCandidates(search?: string): Promise<CompletedAssessmentCandidateDto[]> {
  const rows = await db
    .select({
      application: jobApplications,
      attempt: candidateAssessments,
      paper: assessments,
    })
    .from(jobApplications)
    .leftJoin(
      candidateAssessments,
      and(eq(candidateAssessments.applicationId, jobApplications.id), eq(candidateAssessments.status, 'submitted')),
    )
    .leftJoin(assessments, eq(assessments.id, candidateAssessments.assessmentId))
    .orderBy(desc(jobApplications.createdAt), desc(candidateAssessments.submittedAt))
    .limit(500);

  const seen = new Set<string>();
  const term = search?.trim().toLowerCase() ?? '';
  const items: CompletedAssessmentCandidateDto[] = [];
  for (const r of rows) {
    if (seen.has(r.application.id)) continue;
    seen.add(r.application.id);
    if (
      term &&
      ![
        r.application.name,
        r.application.email,
        r.application.phone,
        r.application.fatherName ?? '',
        r.application.jobTitle ?? '',
        r.application.qualification ?? '',
        r.application.experience ?? '',
        r.application.address ?? '',
        r.paper?.title ?? '',
      ].some((v) => v.toLowerCase().includes(term))
    ) {
      continue;
    }
    items.push({
      applicationId: r.application.id,
      candidateName: r.application.name,
      fatherName: r.application.fatherName,
      email: r.application.email,
      phone: r.application.phone,
      parentMobile: r.application.parentMobile,
      address: r.application.address,
      qualification: r.application.qualification,
      experience: r.application.experience,
      jobTitle: r.application.jobTitle,
      coverNote: r.application.coverNote,
      notes: r.application.notes,
      applicationStatus: r.application.status,
      appliedAt: r.application.createdAt.toISOString(),
      hasResume: Boolean(r.application.resumeKey),
      resumeName: r.application.resumeName,
      assessmentId: r.paper?.id ?? null,
      assessmentTitle: r.paper?.title ?? null,
      score: r.attempt?.score ?? null,
      totalMarks: r.attempt?.totalMarks ?? null,
      percent: r.attempt?.percentBps == null ? null : r.attempt.percentBps / 100,
      passed: r.attempt?.passed ?? null,
      submittedAt: (r.attempt?.submittedAt ?? r.application.createdAt).toISOString(),
    });
  }
  return items;
}
