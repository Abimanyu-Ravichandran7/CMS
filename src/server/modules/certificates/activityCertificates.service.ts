/**
 * Activity certificates: internships, workshops, webinars and seminars (the
 * old certificate generator, certgen, merged into the CRM).
 *
 *   Excel sheet -> preview (what will be issued, what is skipped and why)
 *               -> issue: one batch, one CERT-YYYY-##### reference each
 *               -> PDF on the QAROO certificate design, on demand
 *               -> email each person their certificate (optional)
 *               -> anyone checks it at the public verification page
 *
 * Certificates are never deleted: a mistake is revoked with a reason, and the
 * verification page then says so. A row matching a CRM student (by email or
 * phone) is linked to them, so it appears in their portal.
 */

import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  ACTIVITY_CERTIFICATE_LABELS,
  CERTIFICATE_EMAILS_PER_RUN,
  CERTIFICATE_PRINT_PART_SIZE,
  activityCertificateSchema,
  activityCertificateUpdateSchema,
  activitySheetOptionsSchema,
  certificateEmailRunSchema,
  certificateRevokeSchema,
  formatCode,
  normalisePhone,
  type ActivityCertificateDto,
  type ActivityIssueResult,
  type ActivitySheetPreview,
  type ActivitySheetRow,
  type CertificateBatchDto,
  type CertificateEmailRunResult,
  type CertificateVerification,
  type activityCertificateListQuerySchema,
} from '@ims/shared';
import { and, count, desc, eq, inArray, isNotNull, or, sql, type SQL } from 'drizzle-orm';
import type { z } from 'zod';
import { env } from '../../config/env';
import { db } from '../../db';
import { alias } from '../../db/dialect';
import { first, one } from '../../db/query';
import { activityCertificates, certificateBatches, sequences, students, users, type ActivityCertificate } from '../../db/schema';
import type { DbLike } from '../../db/types';
import { activityText, renderDesignedCertificates, type DesignedCertificate } from '../../pdf/certificate';
import { recordAudit } from '../../services/audit';
import { instituteToday } from '../../services/clock';
import { MailError, mailTransportName, sendMail } from '../../services/mailer';
import { nextCode } from '../../services/sequences';
import { getSettings } from '../../services/settings';
import { readTable } from '../../services/tabular';
import { ApiError } from '../../utils/ApiError';
import type { RequestContext } from '../../utils/context';
import { containsText, pageWindow, paginated } from '../../utils/pagination';
import { maskName } from '../finance/payments.service';
import { notifyUsers, safely } from '../notifications/notifications.service';
import { duplicateKey, parseActivitySheet, type ParsedRow } from './activitySheet';

/**
 * Certificates in one combined PDF (about 4 s to render 300 here): a bigger
 * batch prints in parts, so one request stays inside a serverless time limit.
 */
const BATCH_PDF_PART = CERTIFICATE_PRINT_PART_SIZE;

const createdBy = alias(users, 'certificate_creator');

/** The public check for one certificate: the QR code on it opens this. */
export function certificateVerifyUrl(reference: string, code?: string | null): string {
  const base = `${env.APP_URL.replace(/\/+$/, '')}/app/verify/${reference}`;
  return code ? `${base}?code=${code}` : base;
}

/* ------------------------------------------------------------------ *
 * Reading
 * ------------------------------------------------------------------ */

function query() {
  return db
    .select({ c: activityCertificates, batchName: certificateBatches.name, studentName: students.fullName, studentCode: students.studentCode, createdByName: createdBy.name })
    .from(activityCertificates)
    .leftJoin(certificateBatches, eq(certificateBatches.id, activityCertificates.batchId))
    .leftJoin(students, eq(students.id, activityCertificates.studentId))
    .leftJoin(createdBy, eq(createdBy.id, activityCertificates.createdById));
}

type Row = Awaited<ReturnType<typeof query>>[number];

function toDto(r: Row): ActivityCertificateDto {
  const c = r.c;
  return {
    id: c.id,
    referenceNumber: c.referenceNumber,
    kind: c.kind,
    recipientName: c.recipientName,
    institution: c.institution,
    department: c.department,
    field: c.field,
    startDate: c.startDate,
    endDate: c.endDate,
    issuedOn: c.issuedOn,
    grade: c.grade,
    email: c.email,
    externalId: c.externalId,
    batchId: c.batchId,
    batchName: r.batchName,
    studentId: c.studentId,
    studentName: r.studentName,
    studentCode: r.studentCode,
    status: c.status,
    revokedAt: c.revokedAt?.toISOString() ?? null,
    revokeReason: c.revokeReason,
    emailStatus: c.emailStatus,
    emailedAt: c.emailedAt?.toISOString() ?? null,
    emailError: c.emailError,
    createdAt: c.createdAt.toISOString(),
    createdByName: r.createdByName,
  };
}

export async function getActivityCertificate(id: string): Promise<ActivityCertificateDto> {
  const row = first(await query().where(eq(activityCertificates.id, id)));
  if (!row) throw ApiError.notFound('Certificate');
  return toDto(row);
}

export async function listActivityCertificates(q: z.output<typeof activityCertificateListQuerySchema>, studentId?: string) {
  const conditions: (SQL | undefined)[] = [];
  if (studentId) conditions.push(eq(activityCertificates.studentId, studentId), eq(activityCertificates.status, 'issued'));
  if (q.q) {
    conditions.push(
      or(
        containsText(activityCertificates.recipientName, q.q),
        containsText(activityCertificates.institution, q.q),
        containsText(activityCertificates.referenceNumber, q.q),
        containsText(activityCertificates.email, q.q),
        containsText(activityCertificates.field, q.q),
      ),
    );
  }
  if (q.kind?.length) conditions.push(inArray(activityCertificates.kind, q.kind));
  if (q.status) conditions.push(eq(activityCertificates.status, q.status));
  if (q.batchId) conditions.push(eq(activityCertificates.batchId, q.batchId));
  const where = and(...conditions);
  const total = one(await db.select({ n: count() }).from(activityCertificates).where(where)).n;
  const { limit, offset } = pageWindow(q.page, q.limit);
  const rows = await query().where(where).orderBy(desc(activityCertificates.createdAt), desc(activityCertificates.referenceNumber)).limit(limit).offset(offset);
  return paginated(rows.map(toDto), total, q.page, q.limit);
}

export async function listCertificateBatches(): Promise<CertificateBatchDto[]> {
  const rows = await db
    .select({
      b: certificateBatches,
      createdByName: createdBy.name,
      issued: sql<number>`count(${activityCertificates.id}) filter (where ${activityCertificates.status} = 'issued')`.mapWith(Number),
      revoked: sql<number>`count(${activityCertificates.id}) filter (where ${activityCertificates.status} = 'revoked')`.mapWith(Number),
      withEmail: sql<number>`count(${activityCertificates.id}) filter (where ${activityCertificates.status} = 'issued' and ${activityCertificates.email} is not null)`.mapWith(Number),
      emailed: sql<number>`count(${activityCertificates.id}) filter (where ${activityCertificates.status} = 'issued' and ${activityCertificates.emailStatus} = 'sent')`.mapWith(Number),
    })
    .from(certificateBatches)
    .leftJoin(activityCertificates, eq(activityCertificates.batchId, certificateBatches.id))
    .leftJoin(createdBy, eq(createdBy.id, certificateBatches.createdById))
    .groupBy(certificateBatches.id, createdBy.name)
    .orderBy(desc(certificateBatches.createdAt))
    .limit(200);
  return rows.map((r) => ({
    id: r.b.id,
    name: r.b.name,
    kind: r.b.kind,
    field: r.b.field,
    sourceFileName: r.b.sourceFileName,
    issued: r.issued,
    revoked: r.revoked,
    withEmail: r.withEmail,
    emailed: r.emailed,
    createdAt: r.b.createdAt.toISOString(),
    createdByName: r.createdByName,
  }));
}

async function batchDto(id: string): Promise<CertificateBatchDto> {
  const batch = (await listCertificateBatches()).find((b) => b.id === id);
  if (!batch) throw ApiError.notFound('Batch');
  return batch;
}

/* ------------------------------------------------------------------ *
 * Matching: CRM students and certificates already issued
 * ------------------------------------------------------------------ */

type StudentMatch = { id: string; name: string; code: string };

/** CRM students by email (any case) or the last 10 digits of a phone number. */
async function matchStudents(rows: { email: string | null; phone: string | null }[]) {
  const emails = [...new Set(rows.map((r) => r.email).filter((e): e is string => Boolean(e)))];
  const phones = [...new Set(rows.map((r) => (r.phone ? normalisePhone(r.phone) : '')).filter((p) => p.length >= 10))];
  const byEmail = new Map<string, StudentMatch>();
  const byPhone = new Map<string, StudentMatch>();
  if (emails.length === 0 && phones.length === 0) return { byEmail, byPhone };
  const conditions: SQL[] = [];
  if (emails.length) conditions.push(inArray(sql`lower(${students.email})`, emails));
  if (phones.length) conditions.push(inArray(students.phoneNormalized, phones));
  const found = await db
    .select({ id: students.id, name: students.fullName, code: students.studentCode, email: students.email, phone: students.phoneNormalized })
    .from(students)
    .where(or(...conditions));
  for (const s of found) {
    const match = { id: s.id, name: s.name, code: s.code };
    if (s.email) byEmail.set(s.email.toLowerCase(), match);
    if (s.phone) byPhone.set(s.phone, match);
  }
  return { byEmail, byPhone };
}

function studentFor(row: { email: string | null; phone: string | null }, maps: Awaited<ReturnType<typeof matchStudents>>): StudentMatch | null {
  if (row.email && maps.byEmail.has(row.email)) return maps.byEmail.get(row.email)!;
  const phone = row.phone ? normalisePhone(row.phone) : '';
  if (phone.length >= 10 && maps.byPhone.has(phone)) return maps.byPhone.get(phone)!;
  return null;
}

/** Issued (not revoked) certificates for the same people, by duplicate key. */
async function existingKeys(names: string[]): Promise<Map<string, string>> {
  const keys = new Map<string, string>();
  const lowered = [...new Set(names.map((n) => n.toLowerCase().replace(/\s+/g, ' ').trim()))];
  for (let i = 0; i < lowered.length; i += 500) {
    const slice = lowered.slice(i, i + 500);
    const rows = await db
      .select()
      .from(activityCertificates)
      .where(and(eq(activityCertificates.status, 'issued'), inArray(sql`lower(${activityCertificates.recipientName})`, slice)));
    for (const r of rows) keys.set(duplicateKey(r), r.referenceNumber);
  }
  return keys;
}

/* ------------------------------------------------------------------ *
 * The sheet: preview, then issue
 * ------------------------------------------------------------------ */

export interface UploadedSheet {
  buffer: Buffer;
  originalname: string;
}

async function readSheet(file: UploadedSheet | undefined, raw: unknown) {
  if (!file) throw ApiError.badRequest('Choose the Excel sheet to upload.');
  const name = file.originalname || 'sheet';
  const lower = name.toLowerCase();
  if (lower.endsWith('.xls')) throw ApiError.badRequest('This is an old .xls file. Open it in Excel and save it as .xlsx (Excel Workbook), then upload that.');
  if (!lower.endsWith('.xlsx') && !lower.endsWith('.csv')) throw ApiError.badRequest('Upload an Excel sheet (.xlsx) or a CSV file.');
  const options = activitySheetOptionsSchema.parse(raw ?? {});
  let table;
  try {
    table = await readTable(file.buffer, name);
  } catch {
    throw ApiError.badRequest('The file could not be read. Save it again from Excel as .xlsx and upload it.');
  }
  const today = instituteToday();
  const issuedOn = options.issuedOn ?? today;
  if (issuedOn > today) throw ApiError.validation([{ path: 'issuedOn', message: 'Cannot be in the future' }]);
  const parsed = parseActivitySheet(table.headers, table.rows, { kind: options.defaultKind, field: options.defaultField ?? null, issuedOn, today });
  return { name, options, parsed };
}

interface PlannedRow extends ParsedRow {
  student: StudentMatch | null;
  duplicateOf: string | null;
}

async function plan(parsed: ParsedRow[]): Promise<PlannedRow[]> {
  const [students, existing] = await Promise.all([matchStudents(parsed), existingKeys(parsed.map((r) => r.recipientName))]);
  const inSheet = new Map<string, number>();
  return parsed.map((row) => {
    const key = duplicateKey(row);
    const duplicateOf = existing.get(key) ?? (inSheet.has(key) ? `row ${inSheet.get(key)}` : null);
    if (!inSheet.has(key)) inSheet.set(key, row.rowNumber);
    return { ...row, student: studentFor(row, students), duplicateOf };
  });
}

function sheetRow(row: PlannedRow): ActivitySheetRow {
  return {
    rowNumber: row.rowNumber,
    recipientName: row.recipientName,
    institution: row.institution,
    department: row.department,
    kind: row.kind,
    field: row.field,
    startDate: row.startDate,
    endDate: row.endDate,
    issuedOn: row.issuedOn,
    grade: row.grade,
    email: row.email,
    externalId: row.externalId,
    student: row.student,
    duplicateOf: row.duplicateOf,
    notes: row.notes,
  };
}

/** What a sheet would issue. Nothing is saved. */
export async function previewActivitySheet(file: UploadedSheet | undefined, raw: unknown): Promise<ActivitySheetPreview> {
  const { name, parsed } = await readSheet(file, raw);
  const rows = await plan(parsed.rows);
  const duplicates = rows.filter((r) => r.duplicateOf).length;
  return {
    fileName: name,
    totalRows: parsed.totalRows,
    rows: rows.map(sheetRow),
    skipped: parsed.skipped,
    columns: parsed.columns,
    ready: rows.length - duplicates,
    duplicates,
  };
}

const verifyCode = () => randomBytes(5).toString('hex');

/** Rows per insert statement (about 20 values a row, far under PostgreSQL's parameter limit). */
const INSERT_CHUNK = 250;

/**
 * References for many certificates at once: one counter update per year
 * (the same CERT series as nextCode), handed out in the given order. A sheet
 * of 2,000 rows costs a few statements instead of thousands, which keeps a
 * serverless request on a remote database well inside its time limit.
 */
async function reserveReferences(tx: DbLike, issuedOn: string[]): Promise<string[]> {
  const perYear = new Map<number, number>();
  for (const day of issuedOn) perYear.set(Number(day.slice(0, 4)), (perYear.get(Number(day.slice(0, 4))) ?? 0) + 1);
  const next = new Map<number, number>();
  for (const [year, count] of perYear) {
    const row = one(
      await tx
        .insert(sequences)
        .values({ name: 'CERT', year, value: count })
        .onConflictDoUpdate({ target: [sequences.name, sequences.year], set: { value: sql`${sequences.value} + ${count}` } })
        .returning({ value: sequences.value }),
    );
    next.set(year, row.value - count + 1);
  }
  return issuedOn.map((day) => {
    const year = Number(day.slice(0, 4));
    const n = next.get(year)!;
    next.set(year, n + 1);
    return formatCode('CERT', year, n);
  });
}

/** Issues every ready row of the sheet as one batch. Duplicates and unreadable rows are left out. */
export async function issueActivitySheet(ctx: RequestContext, file: UploadedSheet | undefined, raw: unknown): Promise<ActivityIssueResult> {
  const { name, options, parsed } = await readSheet(file, raw);
  const rows = await plan(parsed.rows);
  const ready = rows.filter((r) => !r.duplicateOf);
  if (ready.length === 0) {
    throw ApiError.unprocessable(rows.length > 0 ? 'Every row already has a certificate. Nothing was issued.' : 'No row of the sheet can be issued. Check the reasons in the preview.', 'NOTHING_TO_ISSUE');
  }

  const batchId = await db.transaction(async (tx) => {
    const batch = one(
      await tx
        .insert(certificateBatches)
        .values({ name: options.batchName, kind: options.defaultKind, field: options.defaultField ?? null, sourceFileName: name, rowCount: parsed.totalRows, createdById: ctx.actorId || null })
        .returning(),
    );
    // Numbered in sheet order, so the references follow the list the person uploaded.
    const references = await reserveReferences(tx, ready.map((row) => row.issuedOn));
    const values = ready.map((row, i) => ({
      batchId: batch.id,
      referenceNumber: references[i]!,
      verifyCode: verifyCode(),
      kind: row.kind,
      recipientName: row.recipientName,
      institution: row.institution,
      department: row.department,
      field: row.field,
      startDate: row.startDate,
      endDate: row.endDate,
      issuedOn: row.issuedOn,
      grade: row.grade,
      email: row.email,
      phone: row.phone,
      externalId: row.externalId,
      studentId: row.student?.id ?? null,
      emailStatus: row.email ? ('not_sent' as const) : null,
      createdById: ctx.actorId || null,
    }));
    for (let i = 0; i < values.length; i += INSERT_CHUNK) await tx.insert(activityCertificates).values(values.slice(i, i + INSERT_CHUNK));
    await recordAudit(tx, ctx, {
      action: 'import',
      entityType: 'certificate_batch',
      entityId: batch.id,
      summary: `Issued ${ready.length} ${ACTIVITY_CERTIFICATE_LABELS[options.defaultKind].toLowerCase()} certificate${ready.length === 1 ? '' : 's'} from ${name} (${options.batchName})`,
    });
    return batch.id;
  });

  await notifyLinkedStudents(batchId);
  return { batch: await batchDto(batchId), issued: ready.length, duplicates: rows.length - ready.length, skipped: parsed.skipped.length };
}

/** One certificate, typed in. */
export async function issueActivityCertificate(ctx: RequestContext, raw: unknown): Promise<ActivityCertificateDto> {
  const input = activityCertificateSchema.parse(raw);
  const today = instituteToday();
  const issuedOn = input.issuedOn ?? today;
  const fields = [];
  if (input.startDate > today) fields.push({ path: 'startDate', message: 'Cannot be in the future' });
  if (input.endDate && input.endDate > today) fields.push({ path: 'endDate', message: 'Cannot be in the future' });
  if (issuedOn > today) fields.push({ path: 'issuedOn', message: 'Cannot be in the future' });
  if (input.endDate && issuedOn < input.endDate) fields.push({ path: 'issuedOn', message: 'Cannot be before the end date' });
  if (fields.length) throw ApiError.validation(fields);

  const row = {
    recipientName: input.recipientName.replace(/\s+/g, ' '),
    institution: input.institution ?? null,
    department: input.department ?? null,
    kind: input.kind,
    field: input.field ?? null,
    startDate: input.startDate,
    endDate: input.endDate && input.endDate !== input.startDate ? input.endDate : null,
  };
  const existing = (await existingKeys([row.recipientName])).get(duplicateKey(row));
  if (existing) throw ApiError.conflict(`${row.recipientName} already has this certificate: ${existing}.`, 'DUPLICATE_CERTIFICATE');
  const student = studentFor({ email: input.email ?? null, phone: null }, await matchStudents([{ email: input.email ?? null, phone: null }]));

  const id = await db.transaction(async (tx) => {
    const created = one(
      await tx
        .insert(activityCertificates)
        .values({
          ...row,
          referenceNumber: await nextCode(tx, 'CERT', issuedOn),
          verifyCode: verifyCode(),
          issuedOn,
          grade: input.grade ?? null,
          email: input.email ?? null,
          externalId: input.externalId ?? null,
          studentId: student?.id ?? null,
          emailStatus: input.email ? 'not_sent' : null,
          createdById: ctx.actorId || null,
        })
        .returning(),
    );
    await recordAudit(tx, ctx, { action: 'create', entityType: 'activity_certificate', entityId: created.id, summary: `Issued certificate ${created.referenceNumber} (${ACTIVITY_CERTIFICATE_LABELS[created.kind]}) to ${created.recipientName}` });
    return created.id;
  });
  await notifyLinkedStudents(null, [id]);
  return await getActivityCertificate(id);
}

/** Tells linked students, in their portal, that a certificate is ready. */
async function notifyLinkedStudents(batchId: string | null, ids?: string[]) {
  await safely('activity_certificate_issued', async () => {
    const rows = await db
      .select({ id: activityCertificates.id, kind: activityCertificates.kind, field: activityCertificates.field, userId: students.userId })
      .from(activityCertificates)
      .innerJoin(students, eq(students.id, activityCertificates.studentId))
      .where(and(batchId ? eq(activityCertificates.batchId, batchId) : inArray(activityCertificates.id, ids ?? []), isNotNull(students.userId)));
    for (const r of rows) {
      await notifyUsers([r.userId!], {
        type: 'certificate_update',
        severity: 'success',
        title: `Your ${ACTIVITY_CERTIFICATE_LABELS[r.kind].toLowerCase()} certificate is ready${r.field ? `: ${r.field}` : ''}`,
        link: '/portal/certificates',
        entityType: 'activity_certificate',
        entityId: r.id,
        dedupeKey: `activity_certificate:${r.id}:issued`,
      });
    }
  });
}

/* ------------------------------------------------------------------ *
 * PDFs
 * ------------------------------------------------------------------ */

function designed(c: ActivityCertificate): DesignedCertificate {
  return {
    kind: c.kind,
    typeLine: `Of ${ACTIVITY_CERTIFICATE_LABELS[c.kind]}`,
    name: c.recipientName,
    body: activityText({ kind: c.kind, institution: c.institution, field: c.field, startDate: c.startDate, endDate: c.endDate }),
    issuedOn: c.issuedOn,
    referenceNumber: c.referenceNumber,
    institution: c.institution,
    department: c.department,
    field: c.field,
    studentIdLabel: c.externalId || c.referenceNumber,
    startDate: c.startDate,
    endDate: c.endDate,
    grade: c.grade,
    verifyUrl: certificateVerifyUrl(c.referenceNumber, c.verifyCode),
  };
}

/** The PDF of one certificate. `studentId` set: only their own. Revoked ones are not handed out. */
export async function activityCertificateFile(id: string, studentId: string | null): Promise<{ buffer: Buffer; fileName: string; mimeType: string }> {
  const cert = first(await db.select().from(activityCertificates).where(eq(activityCertificates.id, id)));
  if (!cert || (studentId && cert.studentId !== studentId)) throw ApiError.notFound('Certificate');
  if (cert.status !== 'issued') throw ApiError.conflict('This certificate was revoked.', 'REVOKED');
  return { buffer: await renderDesignedCertificates([designed(cert)], `Certificate ${cert.referenceNumber}`), fileName: `${cert.referenceNumber}.pdf`, mimeType: 'application/pdf' };
}

/**
 * The issued certificates of a batch in one PDF, one page each, for printing.
 * Up to BATCH_PDF_PART per PDF: part 2 is the next ones, in reference order.
 */
export async function batchCertificatesFile(ctx: RequestContext, batchId: string, part = 1): Promise<{ buffer: Buffer; fileName: string; mimeType: string }> {
  const batch = first(await db.select().from(certificateBatches).where(eq(certificateBatches.id, batchId)));
  if (!batch) throw ApiError.notFound('Batch');
  const issued = and(eq(activityCertificates.batchId, batchId), eq(activityCertificates.status, 'issued'));
  const total = one(await db.select({ n: count() }).from(activityCertificates).where(issued)).n;
  if (total === 0) throw ApiError.conflict('This batch has no issued certificates.', 'EMPTY_BATCH');
  const parts = Math.ceil(total / BATCH_PDF_PART);
  if (!Number.isInteger(part) || part < 1 || part > parts) throw ApiError.notFound('Part');
  const certs = await db
    .select()
    .from(activityCertificates)
    .where(issued)
    .orderBy(activityCertificates.referenceNumber)
    .limit(BATCH_PDF_PART)
    .offset((part - 1) * BATCH_PDF_PART);
  const buffer = await renderDesignedCertificates(certs.map(designed), `Certificates: ${batch.name}`);
  const which = parts > 1 ? ` (part ${part} of ${parts})` : '';
  await recordAudit(db, ctx, { action: 'export', entityType: 'certificate_batch', entityId: batchId, summary: `Downloaded ${certs.length} certificates of ${batch.name} as one PDF${which}` });
  const safe = batch.name.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'certificates';
  return { buffer, fileName: `${safe}${parts > 1 ? `-part-${part}` : ''}.pdf`, mimeType: 'application/pdf' };
}

/* ------------------------------------------------------------------ *
 * Revoking
 * ------------------------------------------------------------------ */

export async function revokeActivityCertificate(ctx: RequestContext, id: string, raw: unknown): Promise<ActivityCertificateDto> {
  const { reason } = certificateRevokeSchema.parse(raw ?? {});
  const cert = first(await db.select().from(activityCertificates).where(eq(activityCertificates.id, id)));
  if (!cert) throw ApiError.notFound('Certificate');
  if (cert.status === 'revoked') throw ApiError.conflict('This certificate is already revoked.', 'ALREADY_REVOKED');
  await db.transaction(async (tx) => {
    await tx
      .update(activityCertificates)
      .set({ status: 'revoked', revokedAt: new Date(), revokedById: ctx.actorId || null, revokeReason: reason })
      .where(and(eq(activityCertificates.id, id), eq(activityCertificates.status, 'issued')));
    await recordAudit(tx, ctx, { action: 'void', entityType: 'activity_certificate', entityId: id, summary: `Revoked certificate ${cert.referenceNumber} of ${cert.recipientName}: ${reason}` });
  });
  return await getActivityCertificate(id);
}

/** Updates an activity certificate (Internship / Workshop / Webinar / Seminar). PDF updates automatically on next download. */
export async function updateActivityCertificate(ctx: RequestContext, id: string, raw: unknown): Promise<ActivityCertificateDto> {
  const cert = first(await db.select().from(activityCertificates).where(eq(activityCertificates.id, id)));
  if (!cert) throw ApiError.notFound('Certificate');
  const input = activityCertificateUpdateSchema.parse(raw);
  const today = instituteToday();
  const issuedOn = input.issuedOn ?? cert.issuedOn;
  const fields = [];
  if (input.startDate > today) fields.push({ path: 'startDate', message: 'Cannot be in the future' });
  if (input.endDate && input.endDate > today) fields.push({ path: 'endDate', message: 'Cannot be in the future' });
  if (issuedOn > today) fields.push({ path: 'issuedOn', message: 'Cannot be in the future' });
  if (input.endDate && issuedOn < input.endDate) fields.push({ path: 'issuedOn', message: 'Cannot be before the end date' });
  if (fields.length) throw ApiError.validation(fields);

  const row = {
    recipientName: input.recipientName.replace(/\s+/g, ' '),
    institution: input.institution ?? null,
    department: input.department ?? null,
    kind: input.kind,
    field: input.field ?? null,
    startDate: input.startDate,
    endDate: input.endDate && input.endDate !== input.startDate ? input.endDate : null,
  };
  const student = input.email ? studentFor({ email: input.email, phone: null }, await matchStudents([{ email: input.email, phone: null }])) : null;

  await db.transaction(async (tx) => {
    await tx
      .update(activityCertificates)
      .set({
        ...row,
        issuedOn,
        grade: input.grade ?? null,
        email: input.email ?? null,
        externalId: input.externalId ?? null,
        studentId: student?.id ?? null,
        emailStatus: input.email ? (cert.email === input.email ? cert.emailStatus ?? 'not_sent' : 'not_sent') : null,
      })
      .where(eq(activityCertificates.id, id));
    await recordAudit(tx, ctx, {
      action: 'update',
      entityType: 'activity_certificate',
      entityId: id,
      summary: `Updated certificate ${cert.referenceNumber} (${ACTIVITY_CERTIFICATE_LABELS[row.kind]}) for ${row.recipientName}`,
    });
  });
  return await getActivityCertificate(id);
}

/** Permanently removes an activity certificate record. */
export async function deleteActivityCertificate(ctx: RequestContext, id: string): Promise<{ deleted: true; id: string }> {
  const cert = first(await db.select().from(activityCertificates).where(eq(activityCertificates.id, id)));
  if (!cert) throw ApiError.notFound('Certificate');
  await db.transaction(async (tx) => {
    await tx.delete(activityCertificates).where(eq(activityCertificates.id, id));
    await recordAudit(tx, ctx, {
      action: 'delete',
      entityType: 'activity_certificate',
      entityId: id,
      summary: `Deleted certificate ${cert.referenceNumber} (${cert.recipientName})`,
    });
  });
  return { deleted: true, id };
}

/* ------------------------------------------------------------------ *
 * Email
 * ------------------------------------------------------------------ */

function mailFor(c: ActivityCertificate, pdf: Buffer) {
  const label = ACTIVITY_CERTIFICATE_LABELS[c.kind];
  const institute = getSettings().name;
  const what = `${label.toLowerCase()}${c.field ? ` in ${c.field}` : ''}`;
  const url = certificateVerifyUrl(c.referenceNumber, c.verifyCode);
  const text = [
    `Dear ${c.recipientName},`,
    '',
    `Thank you for your ${what} with ${institute}. Your certificate is attached (${c.referenceNumber}).`,
    '',
    `Anyone can confirm it is genuine by scanning the QR code on it, or at ${url}`,
    '',
    'With best wishes,',
    institute,
  ].join('\n');
  return {
    to: [c.email!],
    subject: `Your ${label} certificate from ${institute}`,
    text,
    attachments: [{ filename: `${c.referenceNumber}.pdf`, content: pdf, contentType: 'application/pdf' }],
  };
}

/**
 * Sends the next few certificates of a batch (or of chosen ones) by email.
 * A few per request, so it fits a serverless time limit; the page repeats
 * the request until nothing remains. A server without real email (log or
 * disabled) sends nothing and says so.
 */
export async function emailActivityCertificates(ctx: RequestContext, raw: unknown): Promise<CertificateEmailRunResult> {
  const input = certificateEmailRunSchema.parse(raw ?? {});
  // A re-send is for a few chosen certificates (sent before, or failed) and finishes in one run.
  if (input.resend && (!input.ids?.length || input.ids.length > CERTIFICATE_EMAILS_PER_RUN)) {
    throw ApiError.badRequest(`Choose up to ${CERTIFICATE_EMAILS_PER_RUN} certificates to send again.`);
  }
  const transport = mailTransportName();
  const scope = input.batchId && !input.resend ? eq(activityCertificates.batchId, input.batchId) : inArray(activityCertificates.id, input.ids ?? []);
  const pendingWhere = and(
    scope,
    eq(activityCertificates.status, 'issued'),
    isNotNull(activityCertificates.email),
    // Unsent only: a failed address is retried by choosing it, never in a loop.
    input.resend ? undefined : eq(activityCertificates.emailStatus, 'not_sent'),
  );
  const remainingNow = async () => (input.resend ? 0 : one(await db.select({ n: count() }).from(activityCertificates).where(pendingWhere)).n);

  if (transport === 'log' || transport === 'disabled') return { sent: 0, failed: 0, remaining: await remainingNow(), transport };

  const batch = await db
    .select()
    .from(activityCertificates)
    .where(pendingWhere)
    .orderBy(activityCertificates.referenceNumber)
    .limit(CERTIFICATE_EMAILS_PER_RUN);

  let sent = 0;
  let failed = 0;
  for (const c of batch) {
    try {
      const pdf = await renderDesignedCertificates([designed(c)], `Certificate ${c.referenceNumber}`);
      await sendMail(mailFor(c, pdf));
      await db.update(activityCertificates).set({ emailStatus: 'sent', emailedAt: new Date(), emailError: null }).where(eq(activityCertificates.id, c.id));
      sent += 1;
    } catch (error) {
      const message = error instanceof MailError || error instanceof Error ? error.message.slice(0, 300) : 'Could not send';
      await db.update(activityCertificates).set({ emailStatus: 'failed', emailedAt: new Date(), emailError: message }).where(eq(activityCertificates.id, c.id));
      failed += 1;
    }
  }
  if (sent + failed > 0) {
    await recordAudit(db, ctx, {
      action: 'email',
      entityType: input.batchId ? 'certificate_batch' : 'activity_certificate',
      entityId: input.batchId ?? batch[0]?.id ?? null,
      summary: `Emailed ${sent} certificate${sent === 1 ? '' : 's'}${failed ? ` (${failed} failed)` : ''}`,
    });
  }
  return { sent, failed, remaining: await remainingNow(), transport };
}

/* ------------------------------------------------------------------ *
 * Public verification
 * ------------------------------------------------------------------ */

function codeMatches(expected: string, given: string | undefined): boolean {
  if (!given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given.trim().toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * The public check of an activity certificate. With the code from the QR
 * link: everything printed on it. With the reference alone: that it exists,
 * with the name masked, so references cannot be walked to collect names.
 */
export async function verifyActivityCertificate(reference: string, code?: string): Promise<CertificateVerification | null> {
  const cert = first(await db.select().from(activityCertificates).where(eq(activityCertificates.referenceNumber, reference)));
  if (!cert) return null;
  const institute = getSettings().name;
  if (cert.status === 'revoked') return { valid: false, revoked: true, referenceNumber: reference, kind: cert.kind, institute };
  const full = codeMatches(cert.verifyCode, code);
  return {
    valid: true,
    referenceNumber: reference,
    kind: cert.kind,
    studentName: full ? cert.recipientName : maskName(cert.recipientName),
    institution: full ? cert.institution : null,
    field: cert.field,
    startDate: cert.startDate,
    endDate: cert.endDate,
    issuedOn: cert.issuedOn,
    institute,
    partial: !full,
  };
}

