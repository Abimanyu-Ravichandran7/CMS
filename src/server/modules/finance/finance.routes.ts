/**
 * Money routes.
 *
 * Admission-scoped (mounted under /admissions):
 *   GET  /:id/finance                  payments:read | feePlans:read
 *   POST /:id/fee-plan                 feePlans:write
 *   POST /:id/fee-plan/restructure     feePlans:write
 *   POST /:id/adjustments              discounts:approve
 *   POST /:id/refunds                  payments:refund
 *
 * Top level:
 *   GET  /payments                     payments:read     list + totals
 *   GET  /payments/:id                 payments:read
 *   GET  /payments/:id/receipt         payments:read     JSON for the preview
 *   GET  /payments/:id/receipt.pdf     payments:read
 *   POST /payments                     payments:write    Idempotency-Key honoured
 *   POST /payments/:id/reverse         payments:reverse
 *   POST /adjustments/:id/void         discounts:approve
 *   GET  /instalments                  feePlans:read
 *   GET  /loans, /loans/summary, /loans/:id                loans:read
 *   POST /loans, PUT /loans/:id, POST /loans/:id/status    loans:write
 *        (approve/reject additionally need loans:approve)
 *   POST /loans/:id/disbursements, .../:did/received        loans:disburse
 */

import { dateOnlySchema, instalmentListQuerySchema, loanListQuerySchema, paymentListQuerySchema, type AdmissionFinanceView } from '@ims/shared';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { db } from '../../db';
import { env } from '../../config/env';
import { requireAnyPermission, requirePermission } from '../../middleware/auth';
import { renderReceiptPdf } from '../../pdf/receipt';
import { recordAudit } from '../../services/audit';
import { instituteToday } from '../../services/clock';
import { receiptImages } from '../../services/receiptImages';
import { getSettings } from '../../services/settings';
import { buildExportFile } from '../../services/tabular';
import { ApiError } from '../../utils/ApiError';
import { contextFrom } from '../../utils/context';
import { created, ok } from '../../utils/respond';
import { sendDownload } from '../../utils/sendFile';
import { paramId, parseBody, parseQuery } from '../../utils/validate';
import { getAdmission } from '../admissions/admissions.service';
import { addAdjustment, adjustmentsForAdmission, voidAdjustment } from './adjustments.service';
import { createFeePlan, plansForAdmission, restructureFeePlan } from './feePlans.service';
import { instalmentsForExport, listInstalments } from './instalments.service';
import { changeLoanStatus, createLoan, getLoan, listLoans, loanSummary, loansForAdmission, markDisbursementReceived, recordDisbursement, updateLoan } from './loans.service';
import { verifyBill } from '../bills/bills.service';
import { listLegacyReceipts } from './legacyReceipts.service';
import { getPayment, getReceipt, listPayments, paymentsForAdmission, paymentsForExport, recordPayment, refundPayment, reversePayment, verifyReceipt } from './payments.service';

const idempotencyKey = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{8,100}$/, 'Idempotency-Key must be 8-100 letters, digits, dashes or underscores')
  .optional();

/* ------------------------------------------------------------------ *
 * Admission-scoped
 * ------------------------------------------------------------------ */

export const admissionFinanceRouter = Router();

admissionFinanceRouter.get('/:id/finance', requireAnyPermission('payments:read', 'feePlans:read'), async (req, res) => {
  const id = paramId(req);
  const plans = await plansForAdmission(id);
  const view: AdmissionFinanceView = {
    admission: await getAdmission(id),
    activePlan: plans.active,
    previousPlans: plans.previous,
    payments: await paymentsForAdmission(id),
    adjustments: await adjustmentsForAdmission(id),
    loans: await loansForAdmission(id),
  };
  ok(res, view);
});

admissionFinanceRouter.post('/:id/fee-plan', requirePermission('feePlans:write'), async (req, res) => {
  created(res, await createFeePlan(contextFrom(req), paramId(req), req.body));
});

admissionFinanceRouter.post('/:id/fee-plan/restructure', requirePermission('feePlans:write'), async (req, res) => {
  ok(res, await restructureFeePlan(contextFrom(req), paramId(req), req.body));
});

admissionFinanceRouter.post('/:id/adjustments', requirePermission('discounts:approve'), async (req, res) => {
  created(res, await addAdjustment(contextFrom(req), paramId(req), req.body));
});

admissionFinanceRouter.post('/:id/refunds', requirePermission('payments:refund'), async (req, res) => {
  created(res, await refundPayment(contextFrom(req), paramId(req), req.body));
});

/* ------------------------------------------------------------------ *
 * Payments
 * ------------------------------------------------------------------ */

export const paymentsRouter = Router();

paymentsRouter.get('/', requirePermission('payments:read'), async (req, res) => {
  ok(res, await listPayments(parseQuery(paymentListQuerySchema, req)));
});

paymentsRouter.get('/export', requirePermission('payments:read'), async (req, res) => {
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  const query = parseQuery(paymentListQuerySchema, req);
  const { rows, total } = await paymentsForExport(query);
  const ctx = contextFrom(req);
  const headers = [
    'Receipt number',
    'Payment date',
    'Student code',
    'Student name',
    'Admission number',
    'Course',
    'Type',
    'Direction',
    'Method',
    'Amount (Rs)',
    'Status',
    'Reference number',
    'Recorded by',
    'Reversal reason',
    'Notes',
  ];
  const values = rows.map((p) => [
    p.receiptNumber,
    p.paymentDate,
    p.studentCode,
    p.studentName,
    p.admissionNumber,
    p.courseName,
    p.paymentType.replace(/_/g, ' '),
    p.direction,
    p.method.replace(/_/g, ' '),
    Number((((p.direction === 'refund' ? -1 : 1) * p.amountMinor) / 100).toFixed(2)),
    p.status,
    p.referenceNumber,
    p.recordedByName,
    p.reversalReason,
    p.notes,
  ]);
  await recordAudit(db, ctx, { action: 'export', entityType: 'payment', summary: `Exported ${rows.length} of ${total} payments as ${format.toUpperCase()}`, after: { ...req.query } });
  sendDownload(
    res,
    await buildExportFile({ format, sheetName: 'Payments', fileBase: 'payments', stamp: instituteToday(), headers, rows: values, totalRows: total, entityLabel: 'payments' }),
  );
});

paymentsRouter.get('/:id', requirePermission('payments:read'), async (req, res) => {
  ok(res, await getPayment(paramId(req)));
});

paymentsRouter.get('/:id/receipt', requirePermission('payments:read'), async (req, res) => {
  ok(res, await getReceipt(paramId(req)));
});

paymentsRouter.get('/:id/receipt.pdf', requirePermission('payments:read'), async (req, res) => {
  const receipt = await getReceipt(paramId(req));
  const pdf = await renderReceiptPdf(receipt, new Date(), getSettings().timezone, await receiptImages());
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${receipt.payment.receiptNumber}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(pdf);
});

paymentsRouter.post('/', requirePermission('payments:write'), async (req, res) => {
  const key = idempotencyKey.parse(req.get('idempotency-key') ?? undefined);
  const result = await recordPayment(contextFrom(req), req.body, key);
  if (result.created) created(res, result.payment);
  else ok(res, result.payment);
});

paymentsRouter.post('/:id/reverse', requirePermission('payments:reverse'), async (req, res) => {
  ok(res, await reversePayment(contextFrom(req), paramId(req), req.body));
});

/* ------------------------------------------------------------------ *
 * Adjustments, instalments, loans
 * ------------------------------------------------------------------ */

export const adjustmentsRouter = Router();
adjustmentsRouter.post('/:id/void', requirePermission('discounts:approve'), async (req, res) => {
  ok(res, await voidAdjustment(contextFrom(req), paramId(req), req.body));
});

export const instalmentsRouter = Router();
instalmentsRouter.get('/', requirePermission('feePlans:read'), async (req, res) => {
  ok(res, await listInstalments(parseQuery(instalmentListQuerySchema, req)));
});

instalmentsRouter.get('/export', requirePermission('feePlans:read'), async (req, res) => {
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  const query = parseQuery(instalmentListQuerySchema, req);
  const { rows, total } = await instalmentsForExport(query);
  const ctx = contextFrom(req);
  const headers = [
    'Admission number',
    'Student code',
    'Student name',
    'Phone',
    'Course',
    'Instalment #',
    'Kind',
    'Due date',
    'Status',
    'Amount (Rs)',
    'Paid (Rs)',
    'Remaining (Rs)',
  ];
  const rs = (minor: number) => Number((minor / 100).toFixed(2));
  const values = rows.map((r) => [
    r.admissionNumber,
    r.studentCode,
    r.studentName,
    r.studentPhone,
    r.courseName,
    r.sequence,
    r.kind.replace(/_/g, ' '),
    r.dueDate,
    r.status.replace(/_/g, ' '),
    rs(r.amountMinor),
    rs(r.paidMinor),
    rs(r.remainingMinor),
  ]);
  await recordAudit(db, ctx, { action: 'export', entityType: 'instalment', summary: `Exported ${rows.length} of ${total} instalments as ${format.toUpperCase()}`, after: { ...req.query } });
  sendDownload(
    res,
    await buildExportFile({ format, sheetName: 'Instalments', fileBase: 'instalments', stamp: instituteToday(), headers, rows: values, totalRows: total, entityLabel: 'instalments' }),
  );
});

export const loansRouter = Router();

loansRouter.get('/', requirePermission('loans:read'), async (req, res) => {
  ok(res, await listLoans(parseQuery(loanListQuerySchema, req)));
});

loansRouter.get('/summary', requirePermission('loans:read'), async (_req, res) => {
  ok(res, await loanSummary());
});

loansRouter.get('/:id', requirePermission('loans:read'), async (req, res) => {
  ok(res, await getLoan(paramId(req)));
});

loansRouter.post('/', requirePermission('loans:write'), async (req, res) => {
  created(res, await createLoan(contextFrom(req), req.body));
});

loansRouter.put('/:id', requirePermission('loans:write'), async (req, res) => {
  ok(res, await updateLoan(contextFrom(req), paramId(req), req.body));
});

loansRouter.post('/:id/status', requirePermission('loans:write'), async (req, res) => {
  ok(res, await changeLoanStatus(contextFrom(req), paramId(req), req.body));
});

loansRouter.post('/:id/disbursements', requirePermission('loans:disburse'), async (req, res) => {
  created(res, await recordDisbursement(contextFrom(req), paramId(req), req.body));
});

loansRouter.post('/:id/disbursements/:did/received', requirePermission('loans:disburse'), async (req, res) => {
  const { receivedOn } = parseBody(z.object({ receivedOn: dateOnlySchema }), req);
  ok(res, await markDisbursementReceived(contextFrom(req), paramId(req), paramId(req, 'did'), receivedOn));
});

/* Public receipt check ------------------------------------------------------ */

/** Mounted at /verify before any session check: whoever holds a receipt can confirm it. */
export const receiptVerifyRouter = Router();

const receiptCheckLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: env.NODE_ENV === 'test' ? 10_000 : 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many checks. Please wait a few minutes.')),
});

receiptVerifyRouter.get('/receipts/:number', receiptCheckLimiter, async (req, res) => {
  const number = String(req.params.number ?? '');
  const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
  if (!/^[A-Za-z0-9-]{4,40}$/.test(number) || !/^[0-9a-fA-F]{10}$/.test(code)) {
    throw ApiError.badRequest('Enter the receipt number and the 10-character check code printed on the receipt.');
  }
  res.setHeader('Cache-Control', 'no-store');
  // Bill-generator bills have plain numbers (848, 849...); receipts have RCT-... numbers.
  ok(res, /^\d+$/.test(number) ? await verifyBill(number, code) : await verifyReceipt(number, code));
});

/* Receipts from the old receipt generator (read-only) ----------------------- */

export const legacyReceiptsRouter = Router();

legacyReceiptsRouter.get('/', requirePermission('payments:read'), async (req, res) => {
  ok(res, await listLegacyReceipts(typeof req.query.q === 'string' ? req.query.q : undefined));
});
