/**
 * Activity certificates (internships, workshops, webinars, seminars) and the
 * batches they are issued in: the certificate generator (certgen) merged
 * into the CRM. See src/shared/certificates.ts.
 *
 * Course completion certificates stay in `certificates` (teaching.ts), tied to
 * an admission and its review workflow. These need no admission: the holder
 * may be a college student who attended one webinar. Both share the
 * CERT-YYYY-##### reference series, so a reference is unique across both.
 */

import {
  ACTIVITY_CERTIFICATE_KINDS,
  ACTIVITY_CERTIFICATE_STATUSES,
  CERTIFICATE_EMAIL_STATUSES,
  type ActivityCertificateKind,
  type ActivityCertificateStatus,
  type CertificateEmailStatus,
} from '@ims/shared';
import { check, dateOnly, enumStr, id, index, inList, instant, int, isDateOnly, ref, sql, str, table, timestamps, uniqueIndex } from '../dialect';
import { students } from './catalog';
import { users } from './users';

/** One Excel sheet (or one typed-in certificate) = one batch. */
export const certificateBatches = table(
  'certificate_batches',
  {
    id: id(),
    name: str('name').notNull(),
    /** The default type for rows that do not name one. */
    kind: enumStr('kind', ACTIVITY_CERTIFICATE_KINDS).$type<ActivityCertificateKind>().notNull(),
    field: str('field'),
    sourceFileName: str('source_file_name'),
    /** Rows read from the sheet (issued + duplicates + skipped). */
    rowCount: int('row_count').notNull().default(0),
    createdById: ref('created_by_id').references(() => users.id),
    ...timestamps(),
  },
  (t) => [
    index('certificate_batches_created_idx').on(t.createdAt),
    check('certificate_batches_kind_check', inList(t.kind, ACTIVITY_CERTIFICATE_KINDS)),
  ],
);

export const activityCertificates = table(
  'activity_certificates',
  {
    id: id(),
    batchId: ref('batch_id').references(() => certificateBatches.id),
    /** CERT-2026-00012, from the same series as course certificates. */
    referenceNumber: str('reference_number').notNull(),
    /** Random, printed only inside the QR link: with it the public check shows the full name. */
    verifyCode: str('verify_code').notNull(),
    kind: enumStr('kind', ACTIVITY_CERTIFICATE_KINDS).$type<ActivityCertificateKind>().notNull(),
    recipientName: str('recipient_name').notNull(),
    /** College or university, as printed ("Student of (...)"). */
    institution: str('institution'),
    department: str('department'),
    field: str('field'),
    startDate: dateOnly('start_date').notNull(),
    endDate: dateOnly('end_date'),
    issuedOn: dateOnly('issued_on').notNull(),
    grade: str('grade'),
    email: str('email'),
    phone: str('phone'),
    /** A roll number or ID from the sheet, kept as given. */
    externalId: str('external_id'),
    /** The CRM student it was matched to (by email or phone), so it shows in their portal. */
    studentId: ref('student_id').references(() => students.id),
    status: enumStr('status', ACTIVITY_CERTIFICATE_STATUSES).$type<ActivityCertificateStatus>().notNull().default('issued'),
    revokedAt: instant('revoked_at'),
    revokedById: ref('revoked_by_id').references(() => users.id),
    revokeReason: str('revoke_reason'),
    /** null: no email address to send to. */
    emailStatus: enumStr('email_status', CERTIFICATE_EMAIL_STATUSES).$type<CertificateEmailStatus>(),
    emailedAt: instant('emailed_at'),
    emailError: str('email_error'),
    createdById: ref('created_by_id').references(() => users.id),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('activity_certificates_reference_unique').on(t.referenceNumber),
    index('activity_certificates_batch_idx').on(t.batchId),
    index('activity_certificates_student_idx').on(t.studentId),
    index('activity_certificates_issued_idx').on(t.issuedOn),
    check('activity_certificates_kind_check', inList(t.kind, ACTIVITY_CERTIFICATE_KINDS)),
    check('activity_certificates_status_check', inList(t.status, ACTIVITY_CERTIFICATE_STATUSES)),
    check('activity_certificates_email_status_check', sql`${t.emailStatus} is null or ${inList(t.emailStatus, CERTIFICATE_EMAIL_STATUSES)}`),
    check('activity_certificates_start_date', isDateOnly(t.startDate)),
    check('activity_certificates_issued_on', isDateOnly(t.issuedOn)),
    check('activity_certificates_end_date', sql`${t.endDate} is null or (${isDateOnly(t.endDate)} and ${t.endDate} >= ${t.startDate})`),
    check('activity_certificates_revoked', sql`${t.status} <> 'revoked' or (${t.revokedAt} is not null and ${t.revokeReason} is not null)`),
  ],
);

export type CertificateBatch = typeof certificateBatches.$inferSelect;
export type ActivityCertificate = typeof activityCertificates.$inferSelect;
