/**
 * Multi-sheet Monthly Report workbook import:
 *   - Accepts workbooks exported by Reports -> Excel (Admissions, Payments, Expenses
 *     with 4-5 row preamble + optional note + trailing Total row)
 *   - Accepts custom Monthly Report templates (Enquiries, Admissions, Payments, Expenses)
 *     or single-sheet CSV/Excel uploads
 *   - Commits in dependency order: admissions -> payments -> leads -> expenses,
 *     automatically linking same-workbook Payments to newly created Admissions.
 */

import { randomBytes } from 'node:crypto';
import {
  hasPermission,
  monthlyReportCommitSchema,
  normalisePhone,
  PAYMENT_METHODS,
  paymentCreateSchema,
  type ImportRowResult,
  type MonthlyReportImportPreview,
  type MonthlyReportImportResult,
  type MonthlyReportSectionCommitResult,
  type MonthlyReportSectionId,
  type MonthlyReportSectionPreview,
  type Permission,
} from '@ims/shared';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../../db';
import { first } from '../../db/query';
import { importPreviews } from '../../db/schema';
import { recordAudit } from '../../services/audit';
import { instituteToday } from '../../services/clock';
import { readAllSheets, type Table } from '../../services/tabular';
import { ApiError } from '../../utils/ApiError';
import type { RequestContext } from '../../utils/context';
import { createAdmission } from '../admissions/admissions.service';
import type { UploadedFile } from '../documents/documents.service';
import { createExpense } from '../expenses/expenses.routes';
import { recordPayment } from '../finance/payments.service';
import { createLead } from '../leads/leads.service';
import { normaliseDate, normaliseMoneyCell, normalisePaymentMethod, normalisePaymentType } from './importNormalisers';
import {
  buildColumnInfo,
  ENTITY_FIELDS,
  evaluateEntityRows,
  IMPORT_PREVIEW_TTL_MS,
  loadLookups,
  MAX_IMPORT_ROWS,
  prunePreviews,
  pushSchemaIssues,
  resolveColumnMap,
  type ImportLookups,
  type ImportOptions,
} from './import.service';
import { detectMonthlySection, PAYMENT_FIELDS, stripReportSummaryRows } from './monthlyReportHelpers';

const PLACEHOLDER_UUID = '00000000-0000-0000-0000-000000000000';

export const MONTHLY_SECTION_WRITE_PERMISSION: Record<MonthlyReportSectionId, Permission> = {
  admissions: 'admissions:write',
  payments: 'payments:write',
  leads: 'leads:write',
  expenses: 'expenses:write',
};

export interface MonthlyReportOptions {
  mappings?: Partial<Record<MonthlyReportSectionId, Record<string, string | null>>>;
  defaults?: ImportOptions['defaults'];
}

interface PendingAdmissionCandidate {
  row: number;
  admissionNumber?: string;
  phoneNormalized: string;
  studentNameLower: string;
  courseId: string;
  courseName: string;
}

function buildPendingAdmissionCandidates(admissionRows: ImportRowResult[] | undefined): PendingAdmissionCandidate[] {
  if (!admissionRows?.length) return [];
  const out: PendingAdmissionCandidate[] = [];
  for (const row of admissionRows) {
    if (row.errors.length > 0) continue;
    const d = row.data;
    const courseId = typeof d.courseId === 'string' ? d.courseId : '';
    if (!courseId) continue;
    const rawStudentName =
      typeof (d.newStudent as { fullName?: string } | undefined)?.fullName === 'string'
        ? (d.newStudent as { fullName: string }).fullName
        : typeof d.studentName === 'string'
          ? d.studentName.replace(/\s*\([^)]*\)\s*$/, '')
          : '';
    out.push({
      row: row.row,
      admissionNumber: typeof d.admissionNumber === 'string' && d.admissionNumber.trim() ? d.admissionNumber.trim().toUpperCase() : undefined,
      phoneNormalized: typeof d.phone === 'string' ? normalisePhone(d.phone) : '',
      studentNameLower: rawStudentName.trim().toLowerCase(),
      courseId,
      courseName: typeof d.courseName === 'string' ? d.courseName : '',
    });
  }
  return out;
}

function evaluatePaymentRows(
  tableRows: string[][],
  columns: Map<number, string>,
  options: ImportOptions,
  find: ImportLookups,
  pendingAdmissions: PendingAdmissionCandidate[],
): ImportRowResult[] {
  const defaults = options.defaults ?? {};
  const today = instituteToday();
  const seenReceipts = new Map<string, number>();
  const defaultCourse = defaults.courseId ? find.courseById(defaults.courseId) : undefined;
  const fallbackMethod = (defaults.paymentMethod && (PAYMENT_METHODS as readonly string[]).includes(defaults.paymentMethod) ? defaults.paymentMethod : 'upi') as string;

  return tableRows.map((cells, index) => {
    const rowNumber = index + 1;
    const raw: Record<string, string> = {};
    columns.forEach((field, col) => {
      raw[field] = (cells[col] ?? '').trim();
    });

    const errors: ImportRowResult['errors'] = [];
    const duplicates: ImportRowResult['duplicates'] = [];

    const directionRaw = (raw.direction ?? '').trim().toLowerCase();
    if (directionRaw === 'refund') {
      errors.push({ field: 'direction', message: 'Refund rows cannot be imported here; record refunds from the admission page' });
    }

    const rawAmountStr = (raw.amount ?? '').trim();
    const isNegativeAmount = rawAmountStr.startsWith('-');
    if (isNegativeAmount) {
      errors.push({ field: 'amount', message: 'Payment amount must be greater than zero' });
    }
    const amtRes = rawAmountStr && !isNegativeAmount ? normaliseMoneyCell(rawAmountStr, 'Amount') : isNegativeAmount ? {} : { error: 'Amount is required' };
    if (amtRes.error) errors.push({ field: 'amount', message: amtRes.error });

    const course = raw.course ? find.course(raw.course) : defaultCourse;
    if (raw.course && !course) errors.push({ field: 'course', message: `Unknown course "${raw.course}"` });

    const admNoUpper = (raw.admissionNumber ?? '').trim().toUpperCase();
    const phoneNorm = raw.phone ? normalisePhone(raw.phone) : '';
    const studentLower = (raw.studentName ?? '').trim().toLowerCase();

    let resolvedAdmissionId: string | undefined;
    let resolvedAdmissionDisplay = admNoUpper;
    let resolvedStudentName = raw.studentName || '';
    let resolvedCourseName = course?.name ?? (raw.course || '');
    let pendingAdmRef: { kind: 'number' | 'phoneCourse' | 'nameCourse'; key: string } | undefined;

    if (admNoUpper) {
      const existing = find.admissionByNumber(admNoUpper);
      if (existing) {
        resolvedAdmissionId = existing.id;
        resolvedAdmissionDisplay = existing.admissionNumber;
        resolvedStudentName = existing.studentName || resolvedStudentName;
        resolvedCourseName = existing.courseName || resolvedCourseName;
      } else {
        const pending = pendingAdmissions.find((p) => p.admissionNumber === admNoUpper);
        if (pending) {
          pendingAdmRef = { kind: 'number', key: admNoUpper };
          resolvedAdmissionDisplay = `${admNoUpper} (new row ${pending.row})`;
        } else {
          errors.push({ field: 'admissionNumber', message: `Admission "${raw.admissionNumber}" was not found` });
        }
      }
    } else if (phoneNorm.length >= 7) {
      const dbMatches = find.admissionsForPhoneAndCourse(phoneNorm, course?.id);
      if (dbMatches.length === 1) {
        resolvedAdmissionId = dbMatches[0]!.id;
        resolvedAdmissionDisplay = dbMatches[0]!.admissionNumber;
        resolvedStudentName = dbMatches[0]!.studentName || resolvedStudentName;
        resolvedCourseName = dbMatches[0]!.courseName || resolvedCourseName;
      } else if (dbMatches.length > 1) {
        errors.push({ field: 'admissionNumber', message: 'Multiple admissions match this phone; specify Admission no. or Course' });
      } else {
        const pendingMatches = pendingAdmissions.filter((p) => p.phoneNormalized === phoneNorm && (!course || p.courseId === course.id));
        if (pendingMatches.length === 1) {
          const p = pendingMatches[0]!;
          pendingAdmRef = { kind: 'phoneCourse', key: `${phoneNorm}:${p.courseId}` };
          resolvedAdmissionDisplay = `New admission (row ${p.row})`;
          resolvedCourseName = p.courseName || resolvedCourseName;
        } else if (pendingMatches.length > 1) {
          errors.push({ field: 'admissionNumber', message: 'Multiple pending admissions match this phone; add Admission no. or Course' });
        } else {
          errors.push({ field: 'admissionNumber', message: 'No matching admission found for this phone / course' });
        }
      }
    } else if (studentLower) {
      const dbMatches = find.admissionsForNameAndCourse(studentLower, course?.id);
      if (dbMatches.length === 1) {
        resolvedAdmissionId = dbMatches[0]!.id;
        resolvedAdmissionDisplay = dbMatches[0]!.admissionNumber;
        resolvedStudentName = dbMatches[0]!.studentName || resolvedStudentName;
        resolvedCourseName = dbMatches[0]!.courseName || resolvedCourseName;
      } else if (dbMatches.length > 1) {
        errors.push({ field: 'admissionNumber', message: 'Multiple admissions match this student name; include Phone or Admission no.' });
      } else {
        const pendingMatches = pendingAdmissions.filter((p) => p.studentNameLower === studentLower && (!course || p.courseId === course.id));
        if (pendingMatches.length === 1) {
          const p = pendingMatches[0]!;
          pendingAdmRef = { kind: 'nameCourse', key: `${studentLower}:${p.courseId}` };
          resolvedAdmissionDisplay = `New admission (row ${p.row})`;
          resolvedCourseName = p.courseName || resolvedCourseName;
        } else {
          errors.push({ field: 'admissionNumber', message: 'Admission not found (provide Admission no. or Student phone + Course)' });
        }
      }
    } else {
      errors.push({ field: 'admissionNumber', message: 'Provide Admission no., Phone, or Student name to link the payment' });
    }

    const method = normalisePaymentMethod(raw.method || fallbackMethod) ?? fallbackMethod;
    const paymentType = raw.paymentType ? normalisePaymentType(raw.paymentType) : undefined;
    const paymentDate = raw.paymentDate ? normaliseDate(raw.paymentDate) : today;

    const candidate = {
      admissionId: resolvedAdmissionId ?? PLACEHOLDER_UUID,
      paymentDate,
      method,
      paymentType,
      referenceNumber: raw.referenceNumber || undefined,
      notes: raw.notes || undefined,
      amountMinor: amtRes.minor ?? 0,
    };

    const parsed = paymentCreateSchema.safeParse(candidate);
    if (!parsed.success) {
      pushSchemaIssues(parsed.error.issues as { path: (string | number)[]; message: string }[], errors, {
        admissionId: 'admissionNumber',
        amountMinor: 'amount',
      });
    }

    const receiptUpper = (raw.receiptNumber ?? '').trim().toUpperCase();
    if (receiptUpper) {
      if (find.hasReceiptNumber(receiptUpper)) {
        duplicates.push({ kind: 'existing', label: `Receipt ${raw.receiptNumber} already exists` });
      }
      const earlier = seenReceipts.get(receiptUpper);
      if (earlier) {
        duplicates.push({ kind: 'in_file', label: `Same receipt no. as row ${earlier}` });
      } else {
        seenReceipts.set(receiptUpper, rowNumber);
      }
    }

    const payload = parsed.success ? parsed.data : candidate;
    const data: Record<string, unknown> = {
      ...payload,
      admissionId: resolvedAdmissionId ?? null,
      pendingAdmRef,
      receiptNumber: raw.receiptNumber || '',
      admissionNumber: resolvedAdmissionDisplay || raw.admissionNumber || '',
      studentName: resolvedStudentName,
      courseName: resolvedCourseName,
      amountDisplay: amtRes.minor ? `Rs ${Math.round(amtRes.minor / 100).toLocaleString('en-IN')}` : raw.amount || '',
    };

    return { row: rowNumber, data, errors, duplicates };
  });
}

function buildMissingRequired(section: MonthlyReportSectionId, mappedFields: Set<string>, defaults: ImportOptions['defaults']): string[] {
  if (section === 'payments') {
    const missing: string[] = [];
    if (!mappedFields.has('amount')) missing.push('amount');
    if (!mappedFields.has('admissionNumber') && !mappedFields.has('phone') && !mappedFields.has('studentName')) {
      missing.push('admissionNumber');
    }
    return missing;
  }
  const fields = ENTITY_FIELDS[section];
  return fields
    .filter((f) => {
      if (!f.required) return false;
      if (section === 'leads' && f.key === 'source' && defaults?.sourceId) return false;
      if (section === 'admissions' && f.key === 'course' && defaults?.courseId) return false;
      if (section === 'admissions' && f.key === 'studentName' && mappedFields.has('studentCode')) return false;
      if (section === 'admissions' && f.key === 'phone' && mappedFields.has('studentCode')) return false;
      if (section === 'expenses' && f.key === 'category' && defaults?.categoryId) return false;
      return true;
    })
    .map((f) => f.key)
    .filter((k) => !mappedFields.has(k));
}

function summariseRows(rows: ImportRowResult[]) {
  const invalid = rows.filter((r) => r.errors.length > 0).length;
  return {
    total: rows.length,
    valid: rows.length - invalid,
    invalid,
    duplicates: rows.filter((r) => r.duplicates.length > 0).length,
  };
}

interface StoredMonthlySection {
  section: MonthlyReportSectionId;
  rows: ImportRowResult[];
}

export async function previewMonthlyReport(
  ctx: RequestContext,
  file: UploadedFile | undefined,
  options: MonthlyReportOptions = {},
): Promise<MonthlyReportImportPreview> {
  if (!file) throw ApiError.validation([{ path: 'file', message: 'Choose an Excel (.xlsx) or CSV (.csv) Monthly Report file' }]);
  const lower = file.originalname.toLowerCase();
  if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
    throw ApiError.validation([{ path: 'file', message: 'Use an Excel (.xlsx) or CSV (.csv) file' }]);
  }

  let tables: Table[];
  try {
    tables = await readAllSheets(file.buffer, file.originalname);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw ApiError.validation([{ path: 'file', message: 'The workbook could not be read. Save it as Excel (.xlsx) or CSV (UTF-8).' }]);
  }

  if (tables.length === 0) {
    throw ApiError.validation([{ path: 'file', message: 'The uploaded file has no data rows.' }]);
  }

  const allSheetNames = tables[0]?.sheetNames.length ? tables[0].sheetNames : tables.map((t) => t.sheetName ?? 'Sheet 1');
  const ignoredSheets: string[] = [];
  const detectedTables: { section: MonthlyReportSectionId; table: Table; rows: string[][]; skippedSummaryRows: number }[] = [];

  for (const table of tables) {
    const section = detectMonthlySection(table.sheetName, table.headers);
    if (!section) {
      if (table.sheetName) ignoredSheets.push(table.sheetName);
      continue;
    }
    const stripped = stripReportSummaryRows(table.rows);
    if (stripped.rows.length === 0) {
      if (table.sheetName) ignoredSheets.push(table.sheetName);
      continue;
    }
    if (stripped.rows.length > MAX_IMPORT_ROWS) {
      throw ApiError.validation([{ path: 'file', message: `Sheet "${table.sheetName ?? section}" has ${stripped.rows.length} rows (max ${MAX_IMPORT_ROWS}).` }]);
    }
    detectedTables.push({ section, table, rows: stripped.rows, skippedSummaryRows: stripped.skipped });
  }

  if (detectedTables.length === 0) {
    throw ApiError.validation([
      {
        path: 'file',
        message: 'No Admissions, Payments, Enquiries, or Expenses sheets/columns were found in this file. Download the Monthly Report template to see the expected format.',
      },
    ]);
  }

  // Evaluate in dependency order so Payments can link to same-workbook Admissions.
  const order: MonthlyReportSectionId[] = ['admissions', 'payments', 'leads', 'expenses'];
  detectedTables.sort((a, b) => order.indexOf(a.section) - order.indexOf(b.section));

  const find = await loadLookups();
  const sections: MonthlyReportSectionPreview[] = [];
  let pendingAdmissions: PendingAdmissionCandidate[] = [];

  for (const item of detectedTables) {
    const fields = item.section === 'payments' ? PAYMENT_FIELDS : ENTITY_FIELDS[item.section];
    const columns = resolveColumnMap(item.table.headers, fields, options.mappings?.[item.section]);
    const mappedFields = new Set(columns.values());
    const missingRequired = buildMissingRequired(item.section, mappedFields, options.defaults);
    const detectedColumns = buildColumnInfo(item.table.headers, item.rows, columns);

    const rows =
      item.section === 'payments'
        ? evaluatePaymentRows(item.rows, columns, { defaults: options.defaults }, find, pendingAdmissions)
        : await evaluateEntityRows(item.section, item.rows, columns, { defaults: options.defaults }, find);

    if (item.section === 'admissions') {
      pendingAdmissions = [...pendingAdmissions, ...buildPendingAdmissionCandidates(rows)];
    }

    sections.push({
      section: item.section,
      sheetName: item.table.sheetName,
      columns: detectedColumns,
      availableFields: fields.map((f) => ({ key: f.key, label: f.label, required: Boolean(f.required), hint: f.hint })),
      missingRequired,
      rows,
      summary: summariseRows(rows),
      skippedSummaryRows: item.skippedSummaryRows,
    });
  }

  await prunePreviews();
  const token = randomBytes(18).toString('base64url');
  const expiresAt = Date.now() + IMPORT_PREVIEW_TTL_MS;
  const storedSections: StoredMonthlySection[] = sections.map((s) => ({ section: s.section, rows: s.rows }));
  await db.insert(importPreviews).values({
    token,
    entity: 'admissions',
    userId: ctx.actorId,
    fileName: file.originalname,
    rows: [{ row: 0, data: { __monthlyReport: true, sections: storedSections }, errors: [], duplicates: [] }],
    expiresAt: new Date(expiresAt),
  });

  return {
    token,
    fileName: file.originalname,
    sheetNames: allSheetNames,
    ignoredSheets,
    expiresAt: new Date(expiresAt).toISOString(),
    sections,
    summary: {
      total: sections.reduce((sum, s) => sum + s.summary.total, 0),
      valid: sections.reduce((sum, s) => sum + s.summary.valid, 0),
      invalid: sections.reduce((sum, s) => sum + s.summary.invalid, 0),
      duplicates: sections.reduce((sum, s) => sum + s.summary.duplicates, 0),
    },
  };
}

export async function commitMonthlyReport(ctx: RequestContext, raw: unknown): Promise<MonthlyReportImportResult> {
  const input = monthlyReportCommitSchema.parse(raw);
  for (const sel of input.selections) {
    if (sel.rows.length > 0 && !hasPermission(ctx.permissions, MONTHLY_SECTION_WRITE_PERMISSION[sel.section])) {
      throw ApiError.forbidden(`Importing ${sel.section} also requires permission to create ${sel.section}.`);
    }
  }

  await prunePreviews();
  const preview = first(
    await db
      .delete(importPreviews)
      .where(and(eq(importPreviews.token, input.token), eq(importPreviews.userId, ctx.actorId), gt(importPreviews.expiresAt, new Date())))
      .returning(),
  );
  const envelope = preview?.rows[0]?.data as { __monthlyReport?: boolean; sections?: StoredMonthlySection[] } | undefined;
  if (!preview || !envelope?.__monthlyReport || !Array.isArray(envelope.sections)) {
    throw ApiError.conflict('This monthly report preview has expired. Upload the workbook again.', 'PREVIEW_EXPIRED');
  }

  const selectionMap = new Map<MonthlyReportSectionId, Set<number>>();
  for (const sel of input.selections) {
    const existing = selectionMap.get(sel.section) ?? new Set<number>();
    sel.rows.forEach((r) => existing.add(r));
    selectionMap.set(sel.section, existing);
  }

  const order: MonthlyReportSectionId[] = ['admissions', 'payments', 'leads', 'expenses'];
  const createdByNumber = new Map<string, string>();
  const createdByPhoneCourse = new Map<string, string>();
  const createdByNameCourse = new Map<string, string>();

  const sectionResults: MonthlyReportSectionCommitResult[] = [];

  for (const section of order) {
    const wanted = selectionMap.get(section);
    if (!wanted || wanted.size === 0) continue;

    const matchingStored = envelope.sections.filter((s) => s.section === section);
    const sectionRes: MonthlyReportSectionCommitResult = { section, created: 0, skipped: 0, codes: [], failures: [] };

    for (const part of matchingStored) {
      for (const row of part.rows) {
        if (!wanted.has(row.row)) continue;
        if (row.errors.length > 0) {
          sectionRes.skipped += 1;
          sectionRes.failures.push({ row: row.row, message: row.errors.map((e) => `${e.field}: ${e.message}`).join('; ') });
          continue;
        }
        if (row.duplicates.length > 0 && !input.allowDuplicates) {
          sectionRes.skipped += 1;
          sectionRes.failures.push({ row: row.row, message: `Possible duplicate: ${row.duplicates.map((d) => d.label).join('; ')}` });
          continue;
        }

        try {
          if (section === 'admissions') {
            const { admissionNumber, studentName, phone, courseName: _cn, agreedFeeDisplay: _ag, planLabel: _pl, ...data } = row.data;
            const createdAdm = await createAdmission(ctx, { ...data, allowDuplicate: input.allowDuplicates });
            sectionRes.codes.push(createdAdm.admission.admissionNumber);

            const courseId = typeof data.courseId === 'string' ? data.courseId : '';
            if (typeof admissionNumber === 'string' && admissionNumber.trim()) {
              createdByNumber.set(admissionNumber.trim().toUpperCase(), createdAdm.admission.id);
            }
            if (typeof phone === 'string' && normalisePhone(phone) && courseId) {
              createdByPhoneCourse.set(`${normalisePhone(phone)}:${courseId}`, createdAdm.admission.id);
            }
            const cleanName = typeof studentName === 'string' ? studentName.replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase() : '';
            if (cleanName && courseId) {
              createdByNameCourse.set(`${cleanName}:${courseId}`, createdAdm.admission.id);
            }
          } else if (section === 'payments') {
            const {
              admissionId: rawAdmId,
              pendingAdmRef,
              receiptNumber: _rn,
              admissionNumber: _an,
              studentName: _sn,
              courseName: _cn,
              amountDisplay: _ad,
              ...paymentPayload
            } = row.data;

            let targetAdmissionId = typeof rawAdmId === 'string' ? rawAdmId : '';
            const ref = pendingAdmRef as { kind: 'number' | 'phoneCourse' | 'nameCourse'; key: string } | undefined;
            if (!targetAdmissionId && ref) {
              if (ref.kind === 'number') targetAdmissionId = createdByNumber.get(ref.key) ?? '';
              else if (ref.kind === 'phoneCourse') targetAdmissionId = createdByPhoneCourse.get(ref.key) ?? '';
              else if (ref.kind === 'nameCourse') targetAdmissionId = createdByNameCourse.get(ref.key) ?? '';
            }
            if (!targetAdmissionId) {
              throw new Error('Linked admission row was not imported');
            }

            const recorded = await recordPayment(ctx, { ...paymentPayload, admissionId: targetAdmissionId });
            sectionRes.codes.push(recorded.payment.receiptNumber);
          } else if (section === 'leads') {
            const { sourceName: _s, courseName: _c, counsellorName: _n, ...data } = row.data;
            sectionRes.codes.push((await createLead(ctx, data)).leadCode);
          } else if (section === 'expenses') {
            const { categoryName: _cat, amountDisplay: _amt, ...data } = row.data;
            sectionRes.codes.push((await createExpense(ctx, data)).expenseCode);
          }
          sectionRes.created += 1;
        } catch (err) {
          sectionRes.skipped += 1;
          sectionRes.failures.push({ row: row.row, message: err instanceof Error ? err.message : 'Could not be saved' });
        }
      }
    }

    sectionResults.push(sectionRes);
  }

  const created = sectionResults.reduce((sum, s) => sum + s.created, 0);
  const skipped = sectionResults.reduce((sum, s) => sum + s.skipped, 0);

  await recordAudit(db, ctx, {
    action: 'import',
    entityType: 'monthly_report',
    summary: `Imported ${created} monthly report entries from ${preview.fileName}${skipped ? ` (${skipped} skipped)` : ''}`,
    after: {
      fileName: preview.fileName,
      created,
      skipped,
      allowDuplicates: input.allowDuplicates,
      sections: sectionResults.map((s) => ({ section: s.section, created: s.created, skipped: s.skipped })),
    },
  });

  return { created, skipped, sections: sectionResults };
}

