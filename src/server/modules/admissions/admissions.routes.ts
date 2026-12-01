/**
 * GET   /admissions             admissions:read   paginated, filtered
 * GET   /admissions/:id         admissions:read
 * POST  /admissions             admissions:write  Idempotency-Key header honoured
 * PATCH /admissions/:id         admissions:write  counsellor, notes
 * POST  /admissions/:id/status  admissions:write  activate / complete / withdraw
 *                               admissions:cancel cancel
 */

import { admissionListQuerySchema, hasPermission } from '@ims/shared';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db';
import { requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../services/audit';
import { instituteToday } from '../../services/clock';
import { buildExportFile } from '../../services/tabular';
import { ApiError } from '../../utils/ApiError';
import { contextFrom } from '../../utils/context';
import { created, ok } from '../../utils/respond';
import { sendDownload } from '../../utils/sendFile';
import { paramId, parseQuery } from '../../utils/validate';
import { admissionsForExport, changeAdmissionStatus, createAdmission, getAdmission, listAdmissions, updateAdmission } from './admissions.service';

export const admissionsRouter = Router();

const idempotencyKey = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{8,100}$/, 'Idempotency-Key must be 8-100 letters, digits, dashes or underscores')
  .optional();

admissionsRouter.get('/', requirePermission('admissions:read'), async (req, res) => {
  ok(res, await listAdmissions(parseQuery(admissionListQuerySchema, req)));
});

admissionsRouter.get('/export', requirePermission('admissions:read'), async (req, res) => {
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  const query = parseQuery(admissionListQuerySchema, req);
  const { rows, total } = await admissionsForExport(query);
  const ctx = contextFrom(req);
  const headers = [
    'Admission number',
    'Admission date',
    'Student code',
    'Student name',
    'Phone',
    'Course',
    'Status',
    'Batch status',
    'List fee (Rs)',
    'Discount (Rs)',
    'Agreed fee (Rs)',
    'Adjustments (Rs)',
    'Paid (Rs)',
    'Refunded (Rs)',
    'Net paid (Rs)',
    'Outstanding (Rs)',
    'Overdue (Rs)',
    'Source',
    'Counsellor',
    'Notes',
  ];
  const rs = (minor: number) => Number((minor / 100).toFixed(2));
  const values = rows.map((a) => [
    a.admissionNumber,
    a.admissionDate,
    a.studentCode,
    a.studentName,
    a.studentPhone,
    a.courseName,
    a.status.replace(/_/g, ' '),
    a.batchStatus.replace(/_/g, ' '),
    rs(a.listFeeMinor),
    rs(a.discountMinor),
    rs(a.agreedFeeMinor),
    rs(a.adjustmentsMinor),
    rs(a.paidMinor),
    rs(a.refundedMinor),
    rs(a.netPaidMinor),
    rs(a.outstandingMinor),
    rs(a.overdueMinor),
    a.sourceName ?? 'Unattributed',
    a.counsellorName,
    a.notes,
  ]);
  await recordAudit(db, ctx, { action: 'export', entityType: 'admission', summary: `Exported ${rows.length} of ${total} admissions as ${format.toUpperCase()}`, after: { ...req.query } });
  sendDownload(
    res,
    await buildExportFile({ format, sheetName: 'Admissions', fileBase: 'admissions', stamp: instituteToday(), headers, rows: values, totalRows: total, entityLabel: 'admissions' }),
  );
});

admissionsRouter.get('/:id', requirePermission('admissions:read'), async (req, res) => {
  ok(res, await getAdmission(paramId(req)));
});

admissionsRouter.post('/', requirePermission('admissions:write'), async (req, res) => {
  const key = idempotencyKey.parse(req.get('idempotency-key') ?? undefined);
  const result = await createAdmission(contextFrom(req), req.body, key);
  if (result.created) created(res, result.admission);
  else ok(res, result.admission);
});

admissionsRouter.patch('/:id', requirePermission('admissions:write'), async (req, res) => {
  ok(res, await updateAdmission(contextFrom(req), paramId(req), req.body));
});

admissionsRouter.post('/:id/status', requirePermission('admissions:write'), async (req, res) => {
  const ctx = contextFrom(req);
  if (req.body?.action === 'cancel' && !hasPermission(ctx.permissions, 'admissions:cancel')) {
    throw ApiError.forbidden('Cancelling an admission needs the "admissions:cancel" permission.');
  }
  ok(res, await changeAdmissionStatus(ctx, paramId(req), req.body));
});
