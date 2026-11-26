/**
 * Recruitment: the interview rounds and online assessments that follow a job
 * application (replacing the separate Interview Portal). Interviews use the
 * same modes and results as placement interviews.
 */

/** An online assessment (multiple choice, graded on the server). */
export const ASSESSMENT_STATUSES = ['draft', 'published', 'archived'] as const;
export type AssessmentStatus = (typeof ASSESSMENT_STATUSES)[number];

/** One candidate's invitation to an assessment, from link to result. */
export const CANDIDATE_ASSESSMENT_STATUSES = ['invited', 'in_progress', 'submitted', 'expired'] as const;
export type CandidateAssessmentStatus = (typeof CANDIDATE_ASSESSMENT_STATUSES)[number];

/** How long an emailed or shared assessment link stays usable. */
export const ASSESSMENT_LINK_DAYS = { min: 1, max: 30, default: 7 } as const;
