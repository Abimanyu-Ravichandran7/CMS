/**
 * Activity certificates: internships, workshops, webinars and seminars (the
 * old certificate generator, "certgen", merged into the CRM). They sit next
 * to course completion certificates in one register: same design, same
 * CERT-YYYY-##### reference series, same public verification page.
 *
 * Unlike course certificates they need no admission: the person may be a
 * college student who attended a webinar. They are issued one at a time or in
 * bulk from an Excel sheet, and can be emailed to each person.
 */

import { z } from 'zod';
import { dateOnlySchema, emailSchema, idSchema, nonEmptyString, optionalString, paginationSchema, csvEnum } from './schemas/common';

export const ACTIVITY_CERTIFICATE_KINDS = ['internship', 'workshop', 'webinar', 'seminar'] as const;
export type ActivityCertificateKind = (typeof ACTIVITY_CERTIFICATE_KINDS)[number];

export const ACTIVITY_CERTIFICATE_LABELS: Record<ActivityCertificateKind, string> = {
  internship: 'Internship',
  workshop: 'Workshop',
  webinar: 'Webinar',
  seminar: 'Seminar',
};

export const ACTIVITY_CERTIFICATE_STATUSES = ['issued', 'revoked'] as const;
export type ActivityCertificateStatus = (typeof ACTIVITY_CERTIFICATE_STATUSES)[number];

/** not_sent: has an email address, not sent yet. A certificate without an address has no email status to act on. */
export const CERTIFICATE_EMAIL_STATUSES = ['not_sent', 'sent', 'failed'] as const;
export type CertificateEmailStatus = (typeof CERTIFICATE_EMAIL_STATUSES)[number];

/** Most rows one sheet may issue (as certgen's MAX_UPLOAD_ROWS). */
export const ACTIVITY_SHEET_MAX_ROWS = 2000;
/** Certificates per printable PDF of a batch; a bigger batch prints in parts. */
export const CERTIFICATE_PRINT_PART_SIZE = 300;
/**
 * Emails sent per request; the page repeats the request until none remain.
 * Small, so one request (a PDF and an SMTP send each) fits a serverless time limit.
 */
export const CERTIFICATE_EMAILS_PER_RUN = 5;

const optionalDay = z
  .union([dateOnlySchema, z.literal('')])
  .optional()
  .transform((v) => (v ? v : undefined));

const optionalEmail = z
  .union([emailSchema, z.literal('')])
  .optional()
  .transform((v) => (v ? v : undefined));

/** One certificate, typed in. Dates are checked against "today" by the server. */
export const activityCertificateSchema = z
  .object({
    recipientName: nonEmptyString(160, 'Name'),
    institution: optionalString(200),
    department: optionalString(160),
    kind: z.enum(ACTIVITY_CERTIFICATE_KINDS),
    field: optionalString(160),
    startDate: dateOnlySchema,
    endDate: optionalDay,
    issuedOn: optionalDay,
    grade: optionalString(40),
    email: optionalEmail,
    externalId: optionalString(60),
  })
  .superRefine((v, ctx) => {
    if (v.endDate && v.endDate < v.startDate) ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'Cannot be before the start date' });
    if (v.issuedOn && v.issuedOn < v.startDate) ctx.addIssue({ code: 'custom', path: ['issuedOn'], message: 'Cannot be before the activity started' });
  });
export type ActivityCertificateInput = z.input<typeof activityCertificateSchema>;
export const activityCertificateUpdateSchema = activityCertificateSchema;

/** The form fields sent with an Excel sheet. Row values win over these defaults. */
export const activitySheetOptionsSchema = z.object({
  batchName: nonEmptyString(160, 'Batch name'),
  defaultKind: z.enum(ACTIVITY_CERTIFICATE_KINDS),
  defaultField: optionalString(160),
  issuedOn: optionalDay,
});

export const activityCertificateListQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  kind: csvEnum(ACTIVITY_CERTIFICATE_KINDS),
  status: z.enum(ACTIVITY_CERTIFICATE_STATUSES).optional(),
  batchId: idSchema.optional(),
});

export const certificateRevokeSchema = z.object({
  reason: nonEmptyString(500, 'Reason').refine((v) => v.length >= 3, 'Give a reason for the audit trail'),
});

/** Email the next few unsent certificates of a batch, or of a chosen set. */
export const certificateEmailRunSchema = z
  .object({
    batchId: idSchema.optional(),
    ids: z.array(idSchema).max(500).optional(),
    /** Send again to certificates already sent (a re-send of the chosen set). */
    resend: z.boolean().optional(),
  })
  .refine((v) => v.batchId || (v.ids && v.ids.length > 0), 'Choose a batch or certificates');

export interface ActivityCertificateDto {
  id: string;
  referenceNumber: string;
  kind: ActivityCertificateKind;
  recipientName: string;
  institution: string | null;
  department: string | null;
  field: string | null;
  startDate: string;
  endDate: string | null;
  issuedOn: string;
  grade: string | null;
  email: string | null;
  externalId: string | null;
  batchId: string | null;
  batchName: string | null;
  /** The CRM student this certificate was matched to (by email or phone), if any. */
  studentId: string | null;
  studentName: string | null;
  studentCode: string | null;
  status: ActivityCertificateStatus;
  revokedAt: string | null;
  revokeReason: string | null;
  emailStatus: CertificateEmailStatus | null;
  emailedAt: string | null;
  emailError: string | null;
  createdAt: string;
  createdByName: string | null;
}

export interface CertificateBatchDto {
  id: string;
  name: string;
  kind: ActivityCertificateKind;
  field: string | null;
  sourceFileName: string | null;
  issued: number;
  revoked: number;
  withEmail: number;
  emailed: number;
  createdAt: string;
  createdByName: string | null;
}

/** One sheet row as it will be issued. */
export interface ActivitySheetRow {
  rowNumber: number;
  recipientName: string;
  institution: string | null;
  department: string | null;
  kind: ActivityCertificateKind;
  field: string | null;
  startDate: string;
  endDate: string | null;
  issuedOn: string;
  grade: string | null;
  email: string | null;
  externalId: string | null;
  student: { id: string; name: string; code: string } | null;
  /** Reference of an identical certificate already issued (or the earlier row): this row is skipped. */
  duplicateOf: string | null;
  /** Defaults used and other things worth knowing. */
  notes: string[];
}

export interface ActivitySheetPreview {
  fileName: string;
  totalRows: number;
  rows: ActivitySheetRow[];
  /** Rows that cannot be issued, with the reason. */
  skipped: { rowNumber: number; reason: string }[];
  /** Columns found, by what they were read as. */
  columns: Record<string, string>;
  ready: number;
  duplicates: number;
}

export interface ActivityIssueResult {
  batch: CertificateBatchDto;
  issued: number;
  duplicates: number;
  skipped: number;
}

export interface CertificateEmailRunResult {
  sent: number;
  failed: number;
  remaining: number;
  /** 'log' and 'disabled' servers send nothing; the page says so. */
  transport: 'smtp' | 'log' | 'disabled' | 'test';
}
