/**
 * The public website (www.qaroo.in) as part of the one application.
 *
 * Its editable content (programmes, business solutions, vacancies, MOUs, CSR
 * projects and the copy of each page) lives in the same database as the back
 * office. What visitors send in arrives in the back office as well: enquiries
 * and brochure requests become CRM leads, job applications land with HR.
 */

/** Kinds of editable website records. */
export const CMS_COLLECTIONS = ['learning', 'business', 'careers', 'mou', 'csr', 'placement', 'review'] as const;
export type CmsCollection = (typeof CMS_COLLECTIONS)[number];

export const CMS_STATUSES = ['draft', 'published'] as const;
export type CmsStatus = (typeof CMS_STATUSES)[number];

/** Pages whose copy is editable. Anything else has no stored content. */
export const WEBSITE_PAGES = ['home', 'about', 'business', 'learning', 'csr', 'contact', 'mou', 'footer', 'careers'] as const;
export type WebsitePage = (typeof WEBSITE_PAGES)[number];

/** Category presets; the stored records may add their own. */
export const MOU_CATEGORIES = [
  'Skill Development',
  'Skill University',
  'Institution Partnership',
  'Career Training',
  'National Ecosystem',
  'Regulatory Body',
  'Unverified',
] as const;

export const CSR_CATEGORIES = [
  'Skill Development',
  'Skill University',
  'Institution Partnership',
  'Career Training',
  'National Ecosystem',
  'Regulatory Body',
  'Digital Empowerment',
  'Education Access',
  'Entrepreneurship',
  'Placements',
  'Vocational Training',
  'Women Empowerment',
] as const;

export const PLACEMENT_TRACK_CATEGORIES = [
  'Data & Analytics',
  'Design & UI/UX',
  'Development',
  'Digital Marketing',
  'Operations & Research',
] as const;

export const PLACEMENT_TEMPLATE_STYLES = ['poster', 'framed'] as const;
export type PlacementTemplateStyle = (typeof PLACEMENT_TEMPLATE_STYLES)[number];

/** schema.org employment types, as used in the vacancy markup. */
export const JOB_EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACTOR', 'TEMPORARY', 'INTERN', 'OTHER'] as const;
export type JobEmploymentType = (typeof JOB_EMPLOYMENT_TYPES)[number];

/** Messages sent through the website's contact and brochure forms. */
export const WEBSITE_MESSAGE_SOURCES = ['contact', 'brochure'] as const;
export type WebsiteMessageSource = (typeof WEBSITE_MESSAGE_SOURCES)[number];

export const WEBSITE_MESSAGE_STATUSES = ['new', 'read', 'resolved'] as const;
export type WebsiteMessageStatus = (typeof WEBSITE_MESSAGE_STATUSES)[number];

/** The CRM lead source each kind of website message is recorded under. */
export const WEBSITE_LEAD_SOURCES: Record<WebsiteMessageSource, string> = {
  contact: 'Website',
  brochure: 'Website brochure download',
};

/**
 * Stages of a job application, ending in selected or rejected (the outcome).
 * 'shortlisted' is accepted only because applications from the old website
 * carry it; it cannot be set any more.
 */
export const APPLICATION_STATUSES = ['new', 'reviewed', 'shortlisted', 'scheduled', 'selected', 'rejected'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export const APPLICATION_STAGES = ['new', 'reviewed', 'scheduled', 'selected', 'rejected'] as const;

export const INTERVIEW_ATTENDANCE = ['', 'yes', 'no'] as const;
export type InterviewAttendance = (typeof INTERVIEW_ATTENDANCE)[number];

/** Resume uploads: PDF or Word, small enough for one serverless request. */
export const RESUME_MAX_BYTES = 4 * 1024 * 1024;

/**
 * Images placed on website pages (sniffed by content, never trusted by name).
 * One image per upload, so its base64 form fits the admin API's 4 MB body.
 */
export const WEBSITE_IMAGE_MAX_BYTES = 2.5 * 1024 * 1024;
