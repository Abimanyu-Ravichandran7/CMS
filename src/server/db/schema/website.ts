/**
 * The public website: its editable content, and what visitors send in.
 *
 * Website records (programmes, solutions, vacancies, MOUs, CSR projects) share
 * one table: each kind has a few queryable columns (slug, status, order, and
 * the MOU tag / CSR year it is filtered by) and keeps the rest of its fields
 * as one JSON document, exactly as the website renders it. Nothing in reports
 * reads inside that document.
 *
 * `legacy_id` holds the record's id on the old website, so the one-off import
 * can be re-run without duplicating anything.
 */

import {
  APPLICATION_STATUSES,
  CMS_COLLECTIONS,
  CMS_STATUSES,
  INTERVIEW_ATTENDANCE,
  WEBSITE_MESSAGE_SOURCES,
  WEBSITE_MESSAGE_STATUSES,
  WEBSITE_PAGES,
  type ApplicationStatus,
  type CmsCollection,
  type CmsStatus,
  type InterviewAttendance,
  type WebsiteMessageSource,
  type WebsiteMessageStatus,
  type WebsitePage,
} from '@ims/shared';
import { bool, check, enumStr, id, index, inList, instant, int, json, ref, sql, str, table, timestamps, uniqueIndex } from '../dialect';
import { leads } from './crm';
import { users } from './users';

export type CmsDocument = Record<string, unknown>;

export const cmsEntries = table(
  'cms_entries',
  {
    id: id(),
    collection: enumStr('collection', CMS_COLLECTIONS).$type<CmsCollection>().notNull(),
    /** URL name, unique within a collection. MOUs and CSR projects have none. */
    slug: str('slug'),
    title: str('title').notNull(),
    status: enumStr('status', CMS_STATUSES).$type<CmsStatus>().notNull().default('draft'),
    displayOrder: int('display_order').notNull().default(0),
    /** MOU category / CSR category: what the directory pages filter on. */
    tag: str('tag'),
    /** CSR financial year, e.g. "24-25". */
    year: str('year'),
    data: json<CmsDocument>('data').notNull(),
    legacyId: str('legacy_id'),
    createdById: ref('created_by_id').references(() => users.id),
    updatedById: ref('updated_by_id').references(() => users.id),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('cms_entries_slug_unique').on(t.collection, t.slug),
    uniqueIndex('cms_entries_legacy_unique').on(t.legacyId),
    index('cms_entries_list_idx').on(t.collection, t.status, t.displayOrder),
    check('cms_entries_collection_check', inList(t.collection, CMS_COLLECTIONS)),
    check('cms_entries_status_check', inList(t.status, CMS_STATUSES)),
  ],
);

/** The editable copy of each website page; a page with no row shows its built-in text. */
export const cmsPages = table(
  'cms_pages',
  {
    page: enumStr('page', WEBSITE_PAGES).$type<WebsitePage>().primaryKey(),
    data: json<CmsDocument>('data').notNull(),
    updatedById: ref('updated_by_id').references(() => users.id),
    ...timestamps(),
  },
  (t) => [check('cms_pages_page_check', inList(t.page, WEBSITE_PAGES))],
);

/**
 * Images placed on website pages. Uploaded as part of a record, stored in the
 * private file store, and served publicly (they are on public pages) only
 * through the media route, which sends them with their sniffed type.
 */
export const cmsMedia = table(
  'cms_media',
  {
    id: id(),
    storageKey: str('storage_key').notNull(),
    mimeType: str('mime_type').notNull(),
    sizeBytes: int('size_bytes').notNull(),
    /** Content hash: the same image uploaded twice is stored once. */
    sha256: str('sha256').notNull(),
    createdById: ref('created_by_id').references(() => users.id),
    createdAt: instant('created_at')
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    uniqueIndex('cms_media_storage_key_unique').on(t.storageKey),
    uniqueIndex('cms_media_sha256_unique').on(t.sha256),
    check('cms_media_size_positive', sql`${t.sizeBytes} > 0`),
  ],
);

/**
 * Everything sent through the website's contact and brochure forms. A message
 * with a phone number also becomes (or is added to) a CRM lead; the message
 * itself is kept either way, since an email-only enquiry cannot be a lead.
 */
export const websiteMessages = table(
  'website_messages',
  {
    id: id(),
    source: enumStr('source', WEBSITE_MESSAGE_SOURCES).$type<WebsiteMessageSource>().notNull(),
    name: str('name').notNull(),
    email: str('email').notNull(),
    phone: str('phone'),
    interest: str('interest'),
    subject: str('subject'),
    message: str('message'),
    /** The brochure asked for. */
    resource: str('resource'),
    status: enumStr('status', WEBSITE_MESSAGE_STATUSES).$type<WebsiteMessageStatus>().notNull().default('new'),
    remarks: str('remarks'),
    leadId: ref('lead_id').references(() => leads.id),
    legacyId: str('legacy_id'),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('website_messages_legacy_unique').on(t.legacyId),
    index('website_messages_status_idx').on(t.status, t.createdAt),
    index('website_messages_lead_idx').on(t.leadId),
    check('website_messages_source_check', inList(t.source, WEBSITE_MESSAGE_SOURCES)),
    check('website_messages_status_check', inList(t.status, WEBSITE_MESSAGE_STATUSES)),
  ],
);

/**
 * Applications sent from the careers page. What the applicant typed is kept
 * as sent (it is not trusted to update any other record); the vacancy is
 * resolved on the server and its title copied, so the application still
 * reads correctly after the vacancy is edited or removed.
 */
export const jobApplications = table(
  'job_applications',
  {
    id: id(),
    jobEntryId: ref('job_entry_id').references(() => cmsEntries.id, { onDelete: 'set null' }),
    jobTitle: str('job_title'),
    jobSlug: str('job_slug'),
    name: str('name').notNull(),
    fatherName: str('father_name'),
    email: str('email').notNull(),
    phone: str('phone').notNull(),
    parentMobile: str('parent_mobile'),
    address: str('address'),
    qualification: str('qualification'),
    experience: str('experience'),
    coverNote: str('cover_note'),
    declaration: bool('declaration').notNull().default(false),
    resumeKey: str('resume_key'),
    resumeMime: str('resume_mime'),
    resumeName: str('resume_name'),
    resumeSize: int('resume_size'),
    status: enumStr('status', APPLICATION_STATUSES).$type<ApplicationStatus>().notNull().default('new'),
    interviewAttended: enumStr('interview_attended', INTERVIEW_ATTENDANCE).$type<InterviewAttendance>().notNull().default(''),
    notes: str('notes'),
    /** The applicant's candidate login (created from the form; see intake.service). */
    candidateUserId: ref('candidate_user_id').references(() => users.id),
    legacyId: str('legacy_id'),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('job_applications_legacy_unique').on(t.legacyId),
    index('job_applications_candidate_idx').on(t.candidateUserId),
    index('job_applications_status_idx').on(t.status, t.createdAt),
    index('job_applications_job_idx').on(t.jobEntryId),
    check('job_applications_status_check', inList(t.status, APPLICATION_STATUSES)),
    check('job_applications_attended_check', inList(t.interviewAttended, INTERVIEW_ATTENDANCE)),
  ],
);

/** Errors reported by visitors' browsers, kept short-term for diagnosis. */
export const clientErrors = table(
  'client_errors',
  {
    id: id(),
    message: str('message').notNull(),
    stack: str('stack'),
    url: str('url'),
    userAgent: str('user_agent'),
    extra: json<Record<string, unknown>>('extra'),
    createdAt: instant('created_at')
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [index('client_errors_created_idx').on(t.createdAt)],
);

export type CmsEntry = typeof cmsEntries.$inferSelect;
export type CmsPage = typeof cmsPages.$inferSelect;
export type CmsMedia = typeof cmsMedia.$inferSelect;
export type WebsiteMessage = typeof websiteMessages.$inferSelect;
export type JobApplication = typeof jobApplications.$inferSelect;
