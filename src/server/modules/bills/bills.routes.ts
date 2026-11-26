/**
 * The bill generator: /api/v1/bills. Every route needs bills:generate, which
 * only the owner holds unless the owner grants it (no job role includes it,
 * and nobody can grant a permission they do not hold).
 */

import { Router } from 'express';
import { requirePermission } from '../../middleware/auth';
import { renderBillPdf } from '../../pdf/bill';
import { receiptImages } from '../../services/receiptImages';
import { getSettings } from '../../services/settings';
import { contextFrom } from '../../utils/context';
import { created, noContent, ok } from '../../utils/respond';
import { paramId } from '../../utils/validate';
import { toInstituteInfo } from '../users/serialize';
import { billForPrint, cancelBill, createAndIssue, deleteDraft, getBill, issueBill, listBills, saveDraft } from './bills.service';

export const billsRouter = Router();

billsRouter.use(requirePermission('bills:generate'));

billsRouter.get('/', async (req, res) => {
  ok(res, await listBills({ q: typeof req.query.q === 'string' ? req.query.q : undefined, status: typeof req.query.status === 'string' ? req.query.status : undefined }));
});

/** Save as a draft (no number yet). */
billsRouter.post('/drafts', async (req, res) => {
  created(res, await saveDraft(contextFrom(req), req.body));
});

/** Save and issue in one step. */
billsRouter.post('/', async (req, res) => {
  created(res, await createAndIssue(contextFrom(req), req.body));
});

billsRouter.get('/:id', async (req, res) => {
  ok(res, await getBill(paramId(req)));
});

billsRouter.put('/:id', async (req, res) => {
  ok(res, await saveDraft(contextFrom(req), req.body, paramId(req)));
});

billsRouter.post('/:id/issue', async (req, res) => {
  ok(res, await issueBill(contextFrom(req), paramId(req), req.body));
});

billsRouter.post('/:id/cancel', async (req, res) => {
  ok(res, await cancelBill(contextFrom(req), paramId(req), req.body));
});

billsRouter.delete('/:id', async (req, res) => {
  await deleteDraft(contextFrom(req), paramId(req));
  noContent(res);
});

billsRouter.get('/:id/pdf', async (req, res) => {
  const { bill, issuer } = await billForPrint(paramId(req));
  const settings = getSettings();
  const pdf = await renderBillPdf(bill, issuer, toInstituteInfo(settings), await receiptImages(), new Date(), settings.timezone);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="receipt-${bill.billNumber}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(pdf);
});
