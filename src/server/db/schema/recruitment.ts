/**
 * Recruitment after a job application: interview rounds with feedback, and
 * online assessments taken by candidates through a private link.
 *
 * Replaces the separate Interview Portal, whose tests were scored in the
 * candidate's browser and could be forged. Here questions are stored on the
 * server, the correct answers never leave it, and grading happens on submit.
 */

import {
  ASSESSMENT_STATUSES,
  CANDIDATE_ASSESSMENT_STATUSES,
  INTERVIEW_ATTENDANCE_STATUSES,
  INTERVIEW_MODES,
  INTERVIEW_RESULTS,
  type AssessmentStatus,
  type CandidateAssessmentStatus,
  type InterviewAttendanceStatus,
  type InterviewMode,
  type InterviewResult,
} from '@ims/shared';
import { bool, check, enumStr, id, index, inList, instant, int, json, ref, sql, str, table, timestamps, uniqueIndex } from '../dialect';
import { users } from './users';
import { jobApplications } from './website';

export const hiringInterviews = table(
  'hiring_interviews',
  {
    id: id(),
    applicationId: ref('application_id')
      .notNull()
      .references(() => jobApplications.id, { onDelete: 'cascade' }),
    roundNumber: int('round_number').notNull(),
    roundName: str('round_name').notNull(),
    scheduledAt: instant('scheduled_at').notNull(),
    mode: enumStr('mode', INTERVIEW_MODES).$type<InterviewMode>().notNull().default('in_person'),
    /** A room, an address or a meeting link. */
    location: str('location'),
    interviewerId: ref('interviewer_id').references(() => users.id),
    result: enumStr('result', INTERVIEW_RESULTS).$type<InterviewResult>().notNull().default('scheduled'),
    attendanceStatus: enumStr('attendance_status', INTERVIEW_ATTENDANCE_STATUSES)
      .$type<InterviewAttendanceStatus>()
      .notNull()
      .default('interview_scheduled'),
    /** 1 (weak) to 5 (excellent), given with the feedback. */
    rating: int('rating'),
    feedback: str('feedback'),
    createdById: ref('created_by_id').references(() => users.id),
    ...timestamps(),
  },
  (t) => [
    index('hiring_interviews_application_idx').on(t.applicationId, t.roundNumber),
    index('hiring_interviews_scheduled_idx').on(t.scheduledAt),
    index('hiring_interviews_attendance_idx').on(t.attendanceStatus),
    check('hiring_interviews_mode_check', inList(t.mode, INTERVIEW_MODES)),
    check('hiring_interviews_result_check', inList(t.result, INTERVIEW_RESULTS)),
    check('hiring_interviews_attendance_check', inList(t.attendanceStatus, INTERVIEW_ATTENDANCE_STATUSES)),
    check('hiring_interviews_round_positive', sql`${t.roundNumber} > 0`),
    check('hiring_interviews_rating_range', sql`${t.rating} is null or ${t.rating} between 1 and 5`),
  ],
);

/** A question as stored: the correct option stays on the server. */
export interface AssessmentQuestion {
  id: string;
  text: string;
  marks: number;
  options: { id: string; text: string }[];
  correctOptionId: string;
}

export const assessments = table(
  'assessments',
  {
    id: id(),
    title: str('title').notNull(),
    /** The role or skill it tests, e.g. "Python trainer". */
    topic: str('topic'),
    instructions: str('instructions'),
    durationMinutes: int('duration_minutes').notNull().default(20),
    passPercent: int('pass_percent').notNull().default(50),
    status: enumStr('status', ASSESSMENT_STATUSES).$type<AssessmentStatus>().notNull().default('draft'),
    questions: json<AssessmentQuestion[]>('questions').notNull(),
    /** Frozen when published: later results are graded against the same paper. */
    totalMarks: int('total_marks').notNull().default(0),
    createdById: ref('created_by_id').references(() => users.id),
    ...timestamps(),
  },
  (t) => [
    index('assessments_status_idx').on(t.status),
    check('assessments_status_check', inList(t.status, ASSESSMENT_STATUSES)),
    check('assessments_duration_range', sql`${t.durationMinutes} between 1 and 240`),
    check('assessments_pass_range', sql`${t.passPercent} between 0 and 100`),
  ],
);

/**
 * One candidate's invitation and attempt. The link carries a random token;
 * only its SHA-256 is stored, so the database alone cannot open a test.
 */
export const candidateAssessments = table(
  'candidate_assessments',
  {
    id: id(),
    applicationId: ref('application_id')
      .notNull()
      .references(() => jobApplications.id, { onDelete: 'cascade' }),
    assessmentId: ref('assessment_id')
      .notNull()
      .references(() => assessments.id),
    tokenHash: str('token_hash').notNull(),
    status: enumStr('status', CANDIDATE_ASSESSMENT_STATUSES).$type<CandidateAssessmentStatus>().notNull().default('invited'),
    expiresAt: instant('expires_at').notNull(),
    /** Question ids in the order this candidate sees them. */
    questionOrder: json<string[]>('question_order'),
    /** question id -> chosen option id, saved as the candidate answers. */
    answers: json<Record<string, string>>('answers'),
    startedAt: instant('started_at'),
    deadlineAt: instant('deadline_at'),
    submittedAt: instant('submitted_at'),
    /** Graded at the deadline with what was saved by then. */
    autoSubmitted: bool('auto_submitted').notNull().default(false),
    score: int('score'),
    totalMarks: int('total_marks'),
    /** Basis points: 8350 = 83.50%. */
    percentBps: int('percent_bps'),
    passed: bool('passed'),
    invitedById: ref('invited_by_id').references(() => users.id),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('candidate_assessments_token_unique').on(t.tokenHash),
    index('candidate_assessments_application_idx').on(t.applicationId),
    check('candidate_assessments_status_check', inList(t.status, CANDIDATE_ASSESSMENT_STATUSES)),
    check('candidate_assessments_graded_together', sql`(${t.submittedAt} is null) = (${t.score} is null)`),
  ],
);

export type HiringInterview = typeof hiringInterviews.$inferSelect;
export type Assessment = typeof assessments.$inferSelect;
export type CandidateAssessment = typeof candidateAssessments.$inferSelect;
