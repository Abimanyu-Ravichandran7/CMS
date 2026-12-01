/**
 * One-off import of the old website's data (its MongoDB export) into this
 * database. Driven by scripts/etl/corporate-mongo/import.ts, which reads the
 * export files; everything here works on plain objects, so it is testable.
 *
 * Re-runnable: every imported row keeps the old record's id (`legacy_id`),
 * and a record already imported is skipped, never duplicated or overwritten.
 *
 * What goes where:
 *   pagecontents                     -> cms_pages (only pages not yet edited here)
 *   learningprograms, businesssolutions, jobpostings, mous, csrprojects
 *                                    -> cms_entries (same field rules as the editor)
 *   contactmessages                  -> website_messages, as they were (status,
 *                                       remarks). Historical enquiries are NOT
 *                                       turned into new CRM leads: they were
 *                                       already handled on the old site.
 *   jobapplications (+ resume files) -> job_applications
 *   admins                           -> inactive team accounts (content manager),
 *                                       with no password carried over: the owner
 *                                       activates and sets a password if wanted.
 *   clienterrors                     -> not imported (diagnostics only)
 */

import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename, extname, resolve, sep } from 'node:path';
import {
  APPLICATION_STATUSES,
  INTERVIEW_ATTENDANCE,
  JOB_ROLE_PERMISSIONS,
  WEBSITE_MESSAGE_SOURCES,
  WEBSITE_MESSAGE_STATUSES,
  type ApplicationStatus,
  type CmsCollection,
  type InterviewAttendance,
  type WebsiteMessageSource,
  type WebsiteMessageStatus,
} from '@ims/shared';
import { eq, sql } from 'drizzle-orm';
import { db } from '../../db';
import { cmsEntries, cmsPages, jobApplications, users, websiteMessages } from '../../db/schema';
import { recordAudit } from '../../services/audit';
import { newKey, saveFile } from '../../services/storage';
import type { RequestContext } from '../../utils/context';
import { hashPassword } from '../auth/password';
import { ALLOWED_TYPES, checkFile } from '../documents/documents.service';
import { NORMALISE, statusOf } from './content';
import { cleanPageData, isWebsitePage, storeEmbeddedImages, uniqueSlug } from './website.service';
import { first, one } from '../../db/query';

/** An exported document with ids as hex strings and dates as Date objects. */
export type LegacyDoc = Record<string, unknown> & { _id: string };

export type LegacyExport = Partial<Record<
  'pagecontents' | 'learningprograms' | 'businesssolutions' | 'jobpostings' | 'mous' | 'csrprojects' | 'contactmessages' | 'jobapplications' | 'admins',
  LegacyDoc[]
>>;

export interface ImportTally {
  imported: number;
  skipped: number;
  problems: string[];
}

export type ImportReport = Record<string, ImportTally>;

const ENTRY_SOURCES: [keyof LegacyExport, CmsCollection][] = [
  ['learningprograms', 'learning'],
  ['businesssolutions', 'business'],
  ['jobpostings', 'careers'],
  ['mous', 'mou'],
  ['csrprojects', 'csr'],
];

const importContext: RequestContext = { actorId: '', actorName: 'Website import', permissions: ['*'], isOwner: true };

/** Photos already on the old site are kept as they are, up to this size (no request limit applies here). */
const IMPORT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

const dateOf = (v: unknown): Date | null => (v instanceof Date && !Number.isNaN(v.getTime()) ? v : null);
const textOf = (v: unknown, max = 5_000): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const tally = (): ImportTally => ({ imported: 0, skipped: 0, problems: [] });

async function legacyExists(table: typeof cmsEntries | typeof websiteMessages | typeof jobApplications, legacyId: string): Promise<boolean> {
  return Boolean(first(await db.select({ id: table.id }).from(table).where(eq(table.legacyId, legacyId))));
}

async function importPages(docs: LegacyDoc[]): Promise<ImportTally> {
  const t = tally();
  for (const doc of docs) {
    const page = String(doc.page ?? '');
    if (!isWebsitePage(page)) {
      t.problems.push(`page "${page}" is not a website page; left out`);
      continue;
    }
    // A page already edited here wins over the old site's copy.
    if (first(await db.select({ page: cmsPages.page }).from(cmsPages).where(eq(cmsPages.page, page)))) {
      t.skipped += 1;
      continue;
    }
    const data = await storeEmbeddedImages(importContext, cleanPageData(doc.data ?? {}), db, IMPORT_IMAGE_MAX_BYTES);
    const when = dateOf(doc.updatedAt) ?? new Date();
    await db.insert(cmsPages).values({ page, data, createdAt: dateOf(doc.createdAt) ?? when, updatedAt: when });
    t.imported += 1;
  }
  return t;
}

async function importEntries(collection: CmsCollection, docs: LegacyDoc[]): Promise<ImportTally> {
  const t = tally();
  for (const doc of docs) {
    if (await legacyExists(cmsEntries, doc._id)) {
      t.skipped += 1;
      continue;
    }
    try {
      const n = NORMALISE[collection](doc);
      const status = statusOf(doc.status);
      let data: Record<string, unknown> = await storeEmbeddedImages(importContext, { ...n.data, status }, db, IMPORT_IMAGE_MAX_BYTES);
      const slug = n.slug !== null ? await uniqueSlug(db, collection, n.slug) : null;
      if (slug) data = { ...data, slug };
      const createdAt = dateOf(doc.createdAt) ?? new Date();
      await db
        .insert(cmsEntries)
        .values({
          collection,
          slug,
          title: n.title,
          status,
          displayOrder: n.displayOrder,
          tag: n.tag,
          year: n.year,
          data,
          legacyId: doc._id,
          createdAt,
          updatedAt: dateOf(doc.updatedAt) ?? createdAt,
        })
        ;
      t.imported += 1;
    } catch (error) {
      t.problems.push(`${collection} ${doc._id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return t;
}

async function importMessages(docs: LegacyDoc[]): Promise<ImportTally> {
  const t = tally();
  for (const doc of docs) {
    if (await legacyExists(websiteMessages, doc._id)) {
      t.skipped += 1;
      continue;
    }
    const name = textOf(doc.name, 120);
    const email = textOf(doc.email, 200);
    if (!name || !email) {
      t.problems.push(`message ${doc._id}: no name or email; left out`);
      continue;
    }
    const source: WebsiteMessageSource = (WEBSITE_MESSAGE_SOURCES as readonly string[]).includes(String(doc.source)) ? (doc.source as WebsiteMessageSource) : 'contact';
    const status: WebsiteMessageStatus = (WEBSITE_MESSAGE_STATUSES as readonly string[]).includes(String(doc.status)) ? (doc.status as WebsiteMessageStatus) : 'new';
    const createdAt = dateOf(doc.createdAt) ?? new Date();
    await db
      .insert(websiteMessages)
      .values({
        source,
        name,
        email,
        phone: textOf(doc.phone, 40),
        interest: textOf(doc.interest, 120),
        subject: textOf(doc.subject, 200),
        message: textOf(doc.message),
        resource: textOf(doc.resource, 160),
        status,
        remarks: textOf(doc.remarks, 4_000),
        legacyId: doc._id,
        createdAt,
        updatedAt: dateOf(doc.updatedAt) ?? createdAt,
      })
      ;
    t.imported += 1;
  }
  return t;
}

const RESUME_TYPES = { '.pdf': ALLOWED_TYPES['.pdf']!, '.doc': ALLOWED_TYPES['.doc']!, '.docx': ALLOWED_TYPES['.docx']! };

/** The old site stored "uploads/resumes/<file>"; only the file name is trusted, inside the given folder. */
async function importResume(resumeDir: string | undefined, stored: unknown, t: ImportTally, id: string) {
  if (!resumeDir || typeof stored !== 'string' || !stored.trim()) return null;
  const root = resolve(resumeDir);
  const file = resolve(root, basename(stored));
  if (!file.startsWith(root + sep) || !existsSync(file)) {
    t.problems.push(`application ${id}: resume file not found; imported without it`);
    return null;
  }
  const buffer = readFileSync(file);
  try {
    const { ext, mime } = checkFile({ originalname: basename(file), size: buffer.length, buffer, mimetype: '' } as Parameters<typeof checkFile>[0], RESUME_TYPES);
    const key = newKey('resumes', ext.slice(1));
    await saveFile(key, buffer);
    return { key, mime, size: buffer.length, ext: extname(file) };
  } catch {
    t.problems.push(`application ${id}: resume is not a PDF or Word file; imported without it`);
    return null;
  }
}

async function importApplications(docs: LegacyDoc[], resumeDir: string | undefined): Promise<ImportTally> {
  const t = tally();
  for (const doc of docs) {
    if (await legacyExists(jobApplications, doc._id)) {
      t.skipped += 1;
      continue;
    }
    const name = textOf(doc.name, 120);
    const email = textOf(doc.email, 200);
    const phone = textOf(doc.phone, 40);
    if (!name || !email || !phone) {
      t.problems.push(`application ${doc._id}: missing name, email or phone; left out`);
      continue;
    }
    const job = typeof doc.job === 'string' ? first(await db.select({ id: cmsEntries.id }).from(cmsEntries).where(eq(cmsEntries.legacyId, doc.job))) : undefined;
    const resume = await importResume(resumeDir, doc.resumePath, t, doc._id);
    const status: ApplicationStatus = (APPLICATION_STATUSES as readonly string[]).includes(String(doc.status)) ? (doc.status as ApplicationStatus) : 'new';
    const attended: InterviewAttended = (INTERVIEW_ATTENDANCE as readonly string[]).includes(String(doc.interviewAttended ?? '')) ? ((doc.interviewAttended ?? '') as InterviewAttended) : '';
    const createdAt = dateOf(doc.createdAt) ?? new Date();
    await db
      .insert(jobApplications)
      .values({
        jobEntryId: job?.id ?? null,
        jobTitle: textOf(doc.jobTitle, 300),
        jobSlug: textOf(doc.jobSlug, 120),
        name,
        fatherName: textOf(doc.fatherName, 120),
        email,
        phone,
        parentMobile: textOf(doc.parentMobile, 40),
        address: textOf(doc.address, 1_000),
        qualification: textOf(doc.qualification, 500),
        experience: textOf(doc.experience, 2_000),
        coverNote: textOf(doc.coverNote, 4_000),
        declaration: doc.declaration === true,
        resumeKey: resume?.key ?? null,
        resumeMime: resume?.mime ?? null,
        resumeName: resume ? textOf(doc.resumeName, 200) ?? `resume${resume.ext}` : null,
        resumeSize: resume?.size ?? null,
        status,
        interviewAttended: attended,
        notes: textOf(doc.notes, 4_000),
        legacyId: doc._id,
        createdAt,
        updatedAt: dateOf(doc.updatedAt) ?? createdAt,
      })
      ;
    t.imported += 1;
  }
  return t;
}
type InterviewAttended = InterviewAttendance;

async function importAdmins(docs: LegacyDoc[]): Promise<ImportTally> {
  const t = tally();
  for (const doc of docs) {
    const email = textOf(doc.email, 200)?.toLowerCase();
    const name = textOf(doc.name, 120) ?? email;
    if (!email || !name) {
      t.problems.push(`admin ${doc._id}: no email; left out`);
      continue;
    }
    if (first(await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${email}`))) {
      t.skipped += 1;
      continue;
    }
    // No password from the old site is carried over: the account cannot sign
    // in until the owner activates it and sets a temporary password.
    const unusable = await hashPassword(randomBytes(32).toString('base64url'));
    const user = one(await db
      .insert(users)
      .values({
        name,
        email,
        passwordHash: unusable,
        role: 'staff',
        accountType: 'team',
        jobRole: 'content_manager',
        permissions: [...JOB_ROLE_PERMISSIONS.content_manager],
        isActive: false,
        mustChangePassword: true,
      })
      .returning({ id: users.id })
      );
    await recordAudit(db, importContext, { action: 'import', entityType: 'user', entityId: user.id, summary: `Imported website admin ${name} as an inactive content manager account` });
    t.imported += 1;
  }
  return t;
}

/** Import everything, in dependency order (vacancies before the applications that name them). */
export async function importLegacyWebsite(data: LegacyExport, options: { resumeDir?: string } = {}): Promise<ImportReport> {
  const report: ImportReport = {};
  report.pagecontents = await importPages(data.pagecontents ?? []);
  for (const [source, collection] of ENTRY_SOURCES) report[source] = await importEntries(collection, data[source] ?? []);
  report.contactmessages = await importMessages(data.contactmessages ?? []);
  report.jobapplications = await importApplications(data.jobapplications ?? [], options.resumeDir);
  report.admins = await importAdmins(data.admins ?? []);
  return report;
}
