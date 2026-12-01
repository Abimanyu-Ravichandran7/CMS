/**
 * GET   /leads              leads:read     paginated list + filters
 * GET   /leads/export       leads:export   ?format=xlsx|csv + list filters
 * GET   /leads/board        leads:read     Kanban columns
 * GET   /leads/duplicates   leads:read     ?phone&email&excludeId
 * GET   /leads/:id          leads:read     detail + activity timeline
 * POST  /leads              leads:write
 * PUT   /leads/:id          leads:write    full replace
 * POST  /leads/:id/status   leads:write    pipeline move
 * POST  /leads/:id/activities  leads:write log a call / note / meeting
 * POST  /leads/assign       leads:assign   bulk assign to a counsellor
 */

import { duplicateQuerySchema, leadListQuerySchema } from '@ims/shared';
import { Router } from 'express';
import { db } from '../../db';
import { requirePermission } from '../../middleware/auth';
import { recordAudit } from '../../services/audit';
import { instituteToday } from '../../services/clock';
import { findDuplicates } from '../../services/duplicates';
import { buildExportFile } from '../../services/tabular';
import { contextFrom } from '../../utils/context';
import { created, ok } from '../../utils/respond';
import { sendDownload } from '../../utils/sendFile';
import { paramId, parseQuery } from '../../utils/validate';
import {
  addLeadActivity,
  assignLeads,
  changeLeadStatus,
  createLead,
  getLead,
  leadBoard,
  leadsForExport,
  listLeads,
  updateLead,
} from './leads.service';

export const leadsRouter = Router();

leadsRouter.get('/', requirePermission('leads:read'), async (req, res) => {
  ok(res, await listLeads(parseQuery(leadListQuerySchema, req)));
});

/** Excel or CSV of every lead matching the list filters (capped at 10,000). */
leadsRouter.get('/export', requirePermission('leads:export'), async (req, res) => {
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  const query = parseQuery(leadListQuerySchema, req);
  const { rows, total } = await leadsForExport(query);
  const ctx = contextFrom(req);
  const headers = ['Lead code', 'Name', 'Phone', 'Email', 'Enquiry date', 'Source', 'Campaign', 'Ad reference', 'UTM source', 'UTM medium', 'UTM campaign', 'UTM term', 'UTM content', 'Course', 'Counsellor', 'Follow-up date', 'Year of passing', 'Batch timing', 'Priority', 'Status', 'Lost reason', 'Converted on', 'Notes'];
  const values = rows.map((l) => [l.leadCode, l.name, l.phone, l.email, l.enquiryDate, l.sourceName, l.campaignName, l.adReference, l.utmSource, l.utmMedium, l.utmCampaign, l.utmTerm, l.utmContent, l.courseName, l.counsellorName, l.followUpDate, l.yearOfPassing, l.batchTiming, l.priority, l.status.replace(/_/g, ' '), l.lostReason, l.convertedOn, l.notes]);
  const stamp = instituteToday();
  await recordAudit(db, ctx, { action: 'export', entityType: 'lead', summary: `Exported ${rows.length} of ${total} leads as ${format.toUpperCase()}`, after: { ...req.query } });
  sendDownload(
    res,
    await buildExportFile({ format, sheetName: 'Leads', fileBase: 'leads', stamp, headers, rows: values, totalRows: total, entityLabel: 'leads' }),
  );
});

leadsRouter.get('/board', requirePermission('leads:read'), async (req, res) => {
  ok(res, await leadBoard(parseQuery(leadListQuerySchema, req)));
});

leadsRouter.get('/duplicates', requirePermission('leads:read'), async (req, res) => {
  const query = parseQuery(duplicateQuerySchema, req);
  ok(res, await findDuplicates({ phone: query.phone, email: query.email, excludeLeadId: query.excludeId }));
});

leadsRouter.get('/:id', requirePermission('leads:read'), async (req, res) => {
  ok(res, await getLead(paramId(req)));
});

leadsRouter.post('/assign', requirePermission('leads:assign'), async (req, res) => {
  ok(res, await assignLeads(contextFrom(req), req.body));
});

leadsRouter.post('/', requirePermission('leads:write'), async (req, res) => {
  created(res, await createLead(contextFrom(req), req.body));
});

leadsRouter.put('/:id', requirePermission('leads:write'), async (req, res) => {
  ok(res, await updateLead(contextFrom(req), paramId(req), req.body));
});

leadsRouter.post('/:id/status', requirePermission('leads:write'), async (req, res) => {
  ok(res, await changeLeadStatus(contextFrom(req), paramId(req), req.body));
});

leadsRouter.post('/:id/activities', requirePermission('leads:write'), async (req, res) => {
  ok(res, await addLeadActivity(contextFrom(req), paramId(req), req.body));
});
