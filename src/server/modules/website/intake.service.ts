/**
 * What visitors send from the public website, and how the back office works
 * with it:
 *
 *   contact / brochure forms -> website message (always kept), and a CRM lead
 *                               when a phone number was given;
 *   careers application      -> job application with its resume, for HR;
 *   browser error reports    -> kept briefly for diagnosis.
 *
 * Public input is untrusted: it is validated, capped, never allowed to change
 * an existing record, and the resume is checked by its content, not its name.
 */

import {
  APPLICATION_STAGES,
  APPLICATION_STATUSES,
  INTERVIEW_ATTENDANCE,
  WEBSITE_LEAD_SOURCES,
  WEBSITE_MESSAGE_SOURCES,
  WEBSITE_MESSAGE_STATUSES,
  phoneSchema,
  type ApplicationStatus,
  type WebsiteMessageSource,
  type WebsiteMessageStatus,
} from '@ims/shared';
import { and, asc, count, desc, eq, gte, lt, lte, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db';
import { candidateAssessments, clientErrors, cmsEntries, hiringInterviews, jobApplications, websiteMessages, type JobApplication, type WebsiteMessage } from '../../db/schema';
import { recordAudit } from '../../services/audit';
import { newKey, readStoredFile, saveFile } from '../../services/storage';
import { ApiError } from '../../utils/ApiError';
import type { RequestContext } from '../../utils/context';
import { containsText } from '../../utils/pagination';
import { ALLOWED_TYPES, checkFile, type UploadedFile } from '../documents/documents.service';
import { recordWebsiteLead } from '../leads/leads.service';
import { candidateLoginFor, sendCandidateWelcome } from '../recruitment/candidateAccount';
import { assignVacancyAssessment } from '../recruitment/recruitment.service';
import { notifyPermission, safely } from '../notifications/notifications.service';

/** Public submissions have no signed-in person; the audit trail names the website. */
export function websiteContext(meta: { ip?: string; userAgent?: string } = {}): RequestContext {
  return { actorId: '', actorName: 'Website visitor', permissions: [], isOwner: false, ip: meta.ip, userAgent: meta.userAgent };
}

const str = (max: number) => z.string().trim().max(max);
const optional = (max: number) =>
  z
    .union([z.string(), z.number()])
    .optional()
    .nullable()
    .transform((v) => (v === undefined || v === null ? '' : String(v).trim().slice(0, max)));

/* ------------------------------------------------------------------ *
 * Contact and brochure forms
 * ------------------------------------------------------------------ */

const messageSchema = z
  .object({
    name: str(120).min(1, 'Please enter your name'),
    email: z.string().trim().max(200).pipe(z.email('Please enter a valid email address')),
    phone: optional(40),
    interest: optional(120),
    subject: optional(200),
    message: optional(5_000),
    source: z.enum(WEBSITE_MESSAGE_SOURCES).catch('contact'),
    /** For a brochure: whether it is a course's or a business solution's. */
    category: z.enum(['learning', 'business']).optional().catch(undefined),
    resource: optional(160),
  })
  .superRefine((m, issue) => {
    if (m.source === 'contact' && !m.message) issue.addIssue({ code: 'custom', path: ['message'], message: 'Please write your message' });
    if (m.source === 'brochure' && !m.phone) issue.addIssue({ code: 'custom', path: ['phone'], message: 'Please enter your phone number' });
    if (m.phone && !phoneSchema.safeParse(m.phone).success) issue.addIssue({ code: 'custom', path: ['phone'], message: 'Please enter a valid phone number' });
  });

/** What the contact form's per-interest field holds (it is sent as "subject"). */
const SUBJECT_LABEL: Record<string, string> = { learning: 'Qualification', business: 'Company', csr: 'Partnership type' };

function leadNote(m: z.output<typeof messageSchema>): string {
  const lines = [m.source === 'brochure' ? `Website: asked for the brochure${m.resource ? ` "${m.resource}"` : ''}.` : 'Website: contact form.'];
  if (m.interest && m.source === 'contact') lines.push(`Interested in: ${m.interest === 'learning' ? 'learning programmes' : m.interest}`);
  if (m.subject && m.source === 'contact') lines.push(`${SUBJECT_LABEL[m.interest] ?? 'Subject'}: ${m.subject}`);
  if (m.message) lines.push(m.message);
  return lines.join('\n').slice(0, 4_000);
}

/**
 * The admissions pipeline (CRM leads) is for people who may enrol: course
 * enquiries, course brochures, and general enquiries. Business-solution and
 * CSR-partnership enquiries are not admissions -- in the pipeline they would
 * distort its conversion and source figures -- so they stay as website
 * messages for the team that handles them.
 */
export function isAdmissionsEnquiry(m: { source: string; interest: string; category?: string }): boolean {
  if (m.source === 'brochure') return m.category !== 'business';
  return m.interest !== 'business' && m.interest !== 'csr';
}

export async function submitMessage(raw: unknown, meta: { ip?: string; userAgent?: string } = {}): Promise<{ source: WebsiteMessageSource }> {
  const m = messageSchema.parse(raw ?? {});
  const ctx = websiteContext(meta);
  const phone = m.phone ? phoneSchema.parse(m.phone) : null;

  const saved = await db.transaction(async (tx) => {
    const lead = phone && isAdmissionsEnquiry(m)
      ? await recordWebsiteLead(tx, ctx, { sourceName: WEBSITE_LEAD_SOURCES[m.source], name: m.name, phone, email: m.email, interest: m.interest || null, note: leadNote(m) })
      : null;
    return await tx
      .insert(websiteMessages)
      .values({
        source: m.source,
        name: m.name,
        email: m.email,
        phone,
        interest: m.interest || null,
        subject: m.subject || null,
        message: m.message || null,
        resource: m.source === 'brochure' ? m.resource || null : null,
        leadId: lead?.leadId ?? null,
      })
      .returning()
      .get();
  });

  await safely('website message', () =>
    notifyPermission('leads:read', {
      type: 'website_enquiry',
      title: saved.source === 'brochure' ? `Brochure request from ${saved.name}` : `Website enquiry from ${saved.name}`,
      body: saved.leadId
        ? 'Recorded as a lead.'
        : isAdmissionsEnquiry(m)
          ? 'No phone number was given, so it is in Website messages only.'
          : 'A business or partnership enquiry: it is in Website messages (not the admissions pipeline).',
      link: '/admin/messages',
      entityType: 'website_message',
      entityId: saved.id,
      dedupeKey: `website-message:${saved.id}`,
    }),
  );
  return { source: saved.source };
}

export interface MessageQuery {
  status?: string;
  source?: string;
  interest?: string;
  search?: string;
  from?: string;
  to?: string;
}

const day = (v: string | undefined, end: boolean): Date | null =>
  v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? new Date(`${v}T${end ? '23:59:59.999' : '00:00:00.000'}Z`) : null;

function messageDto(m: WebsiteMessage) {
  return {
    _id: m.id,
    id: m.id,
    source: m.source,
    name: m.name,
    email: m.email,
    phone: m.phone ?? '',
    interest: m.interest ?? '',
    subject: m.subject ?? '',
    message: m.message ?? '',
    resource: m.resource ?? '',
    status: m.status,
    remarks: m.remarks ?? '',
    leadId: m.leadId,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  };
}

export async function listMessages(q: MessageQuery) {
  const where: (SQL | undefined)[] = [];
  if (q.status && (WEBSITE_MESSAGE_STATUSES as readonly string[]).includes(q.status)) where.push(eq(websiteMessages.status, q.status as WebsiteMessageStatus));
  if (q.source && (WEBSITE_MESSAGE_SOURCES as readonly string[]).includes(q.source)) where.push(eq(websiteMessages.source, q.source as WebsiteMessageSource));
  if (q.interest && q.interest !== 'all') where.push(sql`lower(${websiteMessages.interest}) = ${q.interest.toLowerCase()}`);
  const from = day(q.from, false);
  const to = day(q.to, true);
  if (from) where.push(gte(websiteMessages.createdAt, from));
  if (to) where.push(lte(websiteMessages.createdAt, to));
  const term = q.search?.trim().slice(0, 100);
  if (term) {
    where.push(
      or(
        containsText(websiteMessages.name, term),
        containsText(websiteMessages.email, term),
        containsText(websiteMessages.subject, term),
        containsText(websiteMessages.interest, term),
        containsText(websiteMessages.message, term),
      ),
    );
  }
  const rows = await db
    .select()
    .from(websiteMessages)
    .where(and(...where))
    .orderBy(desc(websiteMessages.createdAt))
    .limit(1_000)
    .all();
  const interests = await db.selectDistinct({ interest: websiteMessages.interest }).from(websiteMessages).orderBy(asc(websiteMessages.interest)).all();
  return { messages: rows.map(messageDto), interests: interests.map((i) => i.interest).filter((i): i is string => Boolean(i)) };
}

export async function countNewMessages(): Promise<number> {
  return (await db.select({ n: count() }).from(websiteMessages).where(eq(websiteMessages.status, 'new')).get())?.n ?? 0;
}

async function messageRow(id: string): Promise<WebsiteMessage> {
  const row = await db.select().from(websiteMessages).where(eq(websiteMessages.id, id)).get();
  if (!row) throw ApiError.notFound('Message');
  return row;
}

export async function getMessage(id: string) {
  return { message: messageDto(await messageRow(id)) };
}

async function changeMessage(ctx: RequestContext, id: string, set: Partial<Pick<WebsiteMessage, 'status' | 'remarks'>>, summary: (m: WebsiteMessage) => string) {
  const existing = await messageRow(id);
  const updated = await db.transaction(async (tx) => {
    const row = await tx.update(websiteMessages).set(set).where(eq(websiteMessages.id, id)).returning().get();
    await recordAudit(tx, ctx, { action: 'update', entityType: 'website_message', entityId: id, summary: summary(existing) });
    return row;
  });
  return { message: messageDto(updated) };
}

/** New <-> read. A resolved message stays resolved. */
export async function toggleMessageRead(ctx: RequestContext, id: string) {
  const existing = await messageRow(id);
  if (existing.status === 'resolved') return { message: messageDto(existing) };
  const status: WebsiteMessageStatus = existing.status === 'read' ? 'new' : 'read';
  return await changeMessage(ctx, id, { status }, (m) => `Marked the website message from ${m.name} as ${status}`);
}

export async function resolveMessage(ctx: RequestContext, id: string) {
  return await changeMessage(ctx, id, { status: 'resolved' }, (m) => `Resolved the website message from ${m.name}`);
}

export async function saveMessageRemarks(ctx: RequestContext, id: string, raw: unknown) {
  const { remarks } = z.object({ remarks: z.string().max(4_000) }).parse(raw ?? {});
  return await changeMessage(ctx, id, { remarks: remarks.trim() || null }, (m) => `Updated remarks on the website message from ${m.name}`);
}

export async function deleteMessage(ctx: RequestContext, id: string): Promise<void> {
  const existing = await messageRow(id);
  await db.transaction(async (tx) => {
    await tx.delete(websiteMessages).where(eq(websiteMessages.id, id)).run();
    await recordAudit(tx, ctx, { action: 'delete', entityType: 'website_message', entityId: id, summary: `Deleted the website message from ${existing.name}` });
  });
}

/* ------------------------------------------------------------------ *
 * Job applications
 * ------------------------------------------------------------------ */

/** PDF and Word documents, checked by content as well as by name. */
const RESUME_TYPES = { '.pdf': ALLOWED_TYPES['.pdf']!, '.doc': ALLOWED_TYPES['.doc']!, '.docx': ALLOWED_TYPES['.docx']! };

const applicationSchema = z.object({
  jobSlug: optional(120),
  name: str(120).min(1, 'Please enter your name'),
  fatherName: optional(120),
  email: z.string().trim().max(200).pipe(z.email('Please enter a valid email address')),
  phone: z.string().trim().max(40).pipe(phoneSchema),
  parentMobile: optional(40),
  address: optional(1_000),
  qualification: optional(500),
  experience: optional(2_000),
  coverNote: optional(4_000),
  declaration: z.union([z.literal(true), z.literal('true'), z.literal('on'), z.literal('1')], { message: 'Please accept the declaration before submitting' }),
});

export async function submitApplication(raw: unknown, file: UploadedFile | undefined): Promise<{ id: string }> {
  const a = applicationSchema.parse(raw ?? {});

  // The vacancy is resolved here, so an application can only ever be for a
  // real, currently published role -- never a draft or an invented one.
  const job = a.jobSlug
    ? await db
        .select()
        .from(cmsEntries)
        .where(and(eq(cmsEntries.collection, 'careers'), eq(cmsEntries.slug, a.jobSlug.toLowerCase()), eq(cmsEntries.status, 'published')))
        .get()
    : undefined;
  if (a.jobSlug && !job) throw new ApiError(404, 'JOB_CLOSED', 'That role is no longer open.');

  let resume: { key: string; mime: string; name: string; size: number } | null = null;
  if (file) {
    const { ext, mime } = checkFile(file, RESUME_TYPES);
    const key = newKey('resumes', ext.slice(1));
    await saveFile(key, file.buffer);
    resume = { key, mime, name: file.originalname.replace(/[^\w.\- ()]+/g, '_').slice(0, 200), size: file.size };
  }

  // The applicant's candidate login: email + mobile number (see candidateAccount.ts).
  const login = await candidateLoginFor(a);

  const saved = await db
    .insert(jobApplications)
    .values({
      jobEntryId: job?.id ?? null,
      jobTitle: job?.title ?? null,
      jobSlug: job?.slug ?? null,
      name: a.name,
      fatherName: a.fatherName || null,
      email: a.email,
      phone: a.phone,
      parentMobile: a.parentMobile || null,
      address: a.address || null,
      qualification: a.qualification || null,
      experience: a.experience || null,
      coverNote: a.coverNote || null,
      declaration: true,
      resumeKey: resume?.key ?? null,
      resumeMime: resume?.mime ?? null,
      resumeName: resume?.name ?? null,
      resumeSize: resume?.size ?? null,
      candidateUserId: login.userId,
    })
    .returning()
    .get();

  // The vacancy's own assessment, if it has one, is given straight away.
  const vacancyAssessment = typeof job?.data.assessmentId === 'string' ? job.data.assessmentId : '';
  const hasAssessment = vacancyAssessment ? await assignVacancyAssessment(saved, vacancyAssessment, { welcomeSent: login.created }) : false;
  if (login.created) await sendCandidateWelcome({ ...a, jobTitle: saved.jobTitle }, hasAssessment);
  if (login.conflict) {
    await safely('candidate login conflict', () =>
      notifyPermission('applications:read', {
        type: 'job_application',
        title: `Application from ${saved.name}: no candidate login created`,
        body: 'The email belongs to an existing staff, faculty or student account, which was left untouched. Send any assessment as a private link.',
        link: '/admin/applications',
        entityType: 'job_application',
        entityId: saved.id,
        dedupeKey: `job-application:${saved.id}:login-conflict`,
      }),
    );
  }

  await safely('job application', () =>
    notifyPermission('applications:read', {
      type: 'job_application',
      title: `New application from ${saved.name}${saved.jobTitle ? ` for ${saved.jobTitle}` : ''}`,
      link: '/admin/applications',
      entityType: 'job_application',
      entityId: saved.id,
      dedupeKey: `job-application:${saved.id}`,
    }),
  );
  return { id: saved.id };
}

function applicationDto(a: JobApplication) {
  return {
    _id: a.id,
    id: a.id,
    jobTitle: a.jobTitle ?? '',
    jobSlug: a.jobSlug ?? '',
    name: a.name,
    fatherName: a.fatherName ?? '',
    email: a.email,
    phone: a.phone,
    parentMobile: a.parentMobile ?? '',
    address: a.address ?? '',
    qualification: a.qualification ?? '',
    experience: a.experience ?? '',
    coverNote: a.coverNote ?? '',
    declaration: a.declaration,
    hasResume: Boolean(a.resumeKey),
    resumeName: a.resumeName ?? '',
    resumeMime: a.resumeMime ?? '',
    status: a.status,
    interviewAttended: a.interviewAttended,
    notes: a.notes ?? '',
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

export interface ApplicationQuery {
  status?: string;
  search?: string;
  job?: string;
  role?: string;
  from?: string;
  to?: string;
}

export async function listApplications(q: ApplicationQuery) {
  const where: (SQL | undefined)[] = [];
  if (q.status && (APPLICATION_STATUSES as readonly string[]).includes(q.status)) where.push(eq(jobApplications.status, q.status as ApplicationStatus));
  if (q.job) where.push(eq(jobApplications.jobSlug, q.job));
  if (q.role && q.role !== 'all') where.push(sql`lower(${jobApplications.jobTitle}) = ${q.role.toLowerCase()}`);
  const from = day(q.from, false);
  const to = day(q.to, true);
  if (from) where.push(gte(jobApplications.createdAt, from));
  if (to) where.push(lte(jobApplications.createdAt, to));
  const term = q.search?.trim().slice(0, 100);
  if (term) where.push(or(containsText(jobApplications.name, term), containsText(jobApplications.email, term), containsText(jobApplications.jobTitle, term)));
  const rows = await db
    .select()
    .from(jobApplications)
    .where(and(...where))
    .orderBy(desc(jobApplications.createdAt))
    .limit(1_000)
    .all();
  const roles = await db.selectDistinct({ title: jobApplications.jobTitle }).from(jobApplications).orderBy(asc(jobApplications.jobTitle)).all();
  return { applications: rows.map(applicationDto), roles: roles.map((r) => r.title).filter((t): t is string => Boolean(t)) };
}

export async function countNewApplications(): Promise<number> {
  return (await db.select({ n: count() }).from(jobApplications).where(eq(jobApplications.status, 'new')).get())?.n ?? 0;
}

async function applicationRow(id: string): Promise<JobApplication> {
  const row = await db.select().from(jobApplications).where(eq(jobApplications.id, id)).get();
  if (!row) throw ApiError.notFound('Application');
  return row;
}

export async function getApplication(id: string) {
  return { application: applicationDto(await applicationRow(id)) };
}

const applicationUpdateSchema = z.object({
  status: z.enum(APPLICATION_STAGES, { message: 'Unknown application status' }).optional(),
  interviewAttended: z.enum(INTERVIEW_ATTENDANCE, { message: 'Unknown interview attendance value' }).optional(),
  notes: z.string().max(4_000).optional(),
});

export async function updateApplication(ctx: RequestContext, id: string, raw: unknown) {
  const input = applicationUpdateSchema.parse(raw ?? {});
  const existing = await applicationRow(id);
  const set: Partial<JobApplication> = {};
  if (input.status) set.status = input.status;
  if (input.interviewAttended !== undefined) set.interviewAttended = input.interviewAttended;
  if (input.notes !== undefined) set.notes = input.notes.trim() || null;
  if (Object.keys(set).length === 0) return { application: applicationDto(existing) };
  const updated = await db.transaction(async (tx) => {
    const row = await tx.update(jobApplications).set(set).where(eq(jobApplications.id, id)).returning().get();
    const what = input.status && input.status !== existing.status ? `moved to "${input.status}"` : 'updated';
    await recordAudit(tx, ctx, { action: input.status ? 'status_change' : 'update', entityType: 'job_application', entityId: id, summary: `Application from ${existing.name} ${what}` });
    return row;
  });
  return { application: applicationDto(updated) };
}

/**
 * Deleting an application removes the person's details from the database.
 * The resume file stays in the private store (it is never reachable without
 * its record) -- the file store has no delete, matching documents.
 */
export async function deleteApplication(ctx: RequestContext, id: string): Promise<void> {
  const existing = await applicationRow(id);
  await db.transaction(async (tx) => {
    // Its interview rounds and assessment invitations go with it (removed
    // explicitly: the database does not enforce cascades).
    await tx.delete(hiringInterviews).where(eq(hiringInterviews.applicationId, id)).run();
    await tx.delete(candidateAssessments).where(eq(candidateAssessments.applicationId, id)).run();
    await tx.delete(jobApplications).where(eq(jobApplications.id, id)).run();
    await recordAudit(tx, ctx, { action: 'delete', entityType: 'job_application', entityId: id, summary: `Deleted the application from ${existing.name}${existing.jobTitle ? ` for ${existing.jobTitle}` : ''}` });
  });
}

export async function downloadResume(ctx: RequestContext, id: string): Promise<{ buffer: Buffer; fileName: string; mimeType: string }> {
  const a = await applicationRow(id);
  if (!a.resumeKey) throw ApiError.notFound('Resume');
  const buffer = await readStoredFile(a.resumeKey);
  if (!buffer) throw ApiError.notFound('Resume file');
  await recordAudit(db, ctx, { action: 'export', entityType: 'job_application', entityId: id, summary: `Opened the resume of ${a.name}` });
  const ext = a.resumeKey.split('.').pop() ?? 'pdf';
  return { buffer, fileName: `${a.name.replace(/[^\w.-]+/g, '_')}-resume.${ext}`, mimeType: a.resumeMime ?? 'application/octet-stream' };
}

/* ------------------------------------------------------------------ *
 * Browser error reports
 * ------------------------------------------------------------------ */

const KEEP_CLIENT_ERRORS = 500;

const clientErrorSchema = z.object({
  message: z.string().trim().min(1).max(1_000).catch('Unknown error'),
  stack: optional(8_000),
  url: optional(1_000),
  userAgent: optional(500),
  extra: z.record(z.string(), z.unknown()).optional().catch(undefined),
});

/** Store a report, keeping only the most recent few hundred. */
export async function recordClientError(raw: unknown): Promise<void> {
  const e = clientErrorSchema.parse(raw ?? {});
  const extra = e.extra && JSON.stringify(e.extra).length <= 4_000 ? e.extra : e.extra ? { truncated: true } : null;
  await db.insert(clientErrors).values({ message: e.message, stack: e.stack || null, url: e.url || null, userAgent: e.userAgent || null, extra }).run();
  const cutoff = await db.select({ createdAt: clientErrors.createdAt }).from(clientErrors).orderBy(desc(clientErrors.createdAt)).offset(KEEP_CLIENT_ERRORS).limit(1).get();
  if (cutoff) await db.delete(clientErrors).where(lt(clientErrors.createdAt, cutoff.createdAt)).run();
}


/** The most recent reports, newest first (kept short-term; see KEEP_CLIENT_ERRORS). */
export async function listClientErrors() {
  const rows = await db.select().from(clientErrors).orderBy(desc(clientErrors.createdAt)).limit(200).all();
  return rows.map((e) => ({ id: e.id, message: e.message, stack: e.stack, url: e.url, userAgent: e.userAgent, extra: e.extra, createdAt: e.createdAt.toISOString() }));
}
