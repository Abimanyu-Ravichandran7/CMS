/**
 * The website admin's API: /api/v1/cms. Back office only (behind the session,
 * CSRF and back-office checks in routes/v1), and every route checks its own
 * permission:
 *
 *   website:read / write / publish   programmes, solutions, MOUs, CSR, page copy
 *   jobPostings:read / write         vacancies (writing includes publishing)
 *   applications:read / write        job applications and resumes
 *   leads:read / write               website messages (the contact forms)
 */

import { CMS_COLLECTIONS, hasPermission, type Permission } from '@ims/shared';
import { Router, type Request } from 'express';
import { requireAnyPermission, requirePermission } from '../../middleware/auth';
import { ApiError } from '../../utils/ApiError';
import { contextFrom } from '../../utils/context';
import { created, noContent, ok } from '../../utils/respond';
import { sendDownload } from '../../utils/sendFile';
import { paramId } from '../../utils/validate';
import { CATEGORY_PRESETS } from './content';
import {
  countNewApplications,
  countNewMessages,
  deleteApplication,
  deleteMessage,
  downloadResume,
  getApplication,
  getMessage,
  listApplications,
  listClientErrors,
  listMessages,
  resolveMessage,
  saveMessageRemarks,
  toggleMessageRead,
  updateApplication,
} from './intake.service';
import {
  COLLECTIONS,
  categories,
  createEntry,
  deleteEntry,
  getEntry,
  getPage,
  isWebsitePage,
  listEntries,
  listPages,
  saveImage,
  togglePublish,
  updateEntry,
  updatePage,
} from './website.service';

export const cmsRouter = Router();

const queryText = (req: Request, name: string): string | undefined => {
  const v = req.query[name];
  return typeof v === 'string' ? v : undefined;
};

/* Who is signed in, in the website admin's terms ------------------------- */

const ADMIN_PERMISSIONS: Permission[] = [
  'website:read',
  'website:write',
  'website:publish',
  'jobPostings:read',
  'jobPostings:write',
  'applications:read',
  'applications:write',
  'leads:read',
  'leads:write',
];

/** Badge counts for the admin's sidebar, limited to what the person may see. */
cmsRouter.get('/summary', requireAnyPermission(...ADMIN_PERMISSIONS), async (req, res) => {
  const ctx = contextFrom(req);
  const can = (p: Permission) => ctx.isOwner || hasPermission(ctx.permissions, p);
  ok(res, {
    newMessages: can('leads:read') ? await countNewMessages() : 0,
    newApplications: can('applications:read') ? await countNewApplications() : 0,
  });
});

/* Records ---------------------------------------------------------------- */

for (const collection of CMS_COLLECTIONS) {
  const info = COLLECTIONS[collection];
  const base = `/${info.path}`;

  cmsRouter.get(base, requirePermission(info.read), async (req, res) => {
    const items = await listEntries(
      collection,
      { status: queryText(req, 'status'), search: queryText(req, 'search'), tag: queryText(req, 'tag'), year: queryText(req, 'year') },
      { drafts: true },
    );
    ok(res, { [info.many]: items }, { page: 1, limit: items.length, total: items.length, totalPages: 1 });
  });

  if (CATEGORY_PRESETS[collection]) {
    cmsRouter.get(`${base}/categories`, requirePermission(info.read), async (_req, res) => {
      ok(res, { categories: await categories(collection) });
    });
  }

  cmsRouter.get(`${base}/:id`, requirePermission(info.read), async (req, res) => {
    ok(res, { [info.one]: await getEntry(collection, paramId(req)) });
  });

  cmsRouter.post(base, requirePermission(info.write), async (req, res) => {
    created(res, { [info.one]: await createEntry(contextFrom(req), collection, req.body) });
  });

  cmsRouter.put(`${base}/:id`, requirePermission(info.write), async (req, res) => {
    ok(res, { [info.one]: await updateEntry(contextFrom(req), collection, paramId(req), req.body) });
  });

  cmsRouter.post(`${base}/:id/publish`, requirePermission(info.publish), async (req, res) => {
    ok(res, { [info.one]: await togglePublish(contextFrom(req), collection, paramId(req)) });
  });

  cmsRouter.delete(`${base}/:id`, requirePermission(info.publish), async (req, res) => {
    await deleteEntry(contextFrom(req), collection, paramId(req));
    noContent(res);
  });
}

/* Page copy ---------------------------------------------------------------- */

cmsRouter.get('/content/pages', requirePermission('website:read'), async (_req, res) => {
  ok(res, await listPages());
});

cmsRouter.get('/content/:page', requirePermission('website:read'), async (req, res) => {
  const page = String(req.params.page ?? '');
  if (!isWebsitePage(page)) throw ApiError.badRequest('Invalid page key');
  ok(res, await getPage(page));
});

cmsRouter.put('/content/:page', requirePermission('website:write'), async (req, res) => {
  const page = String(req.params.page ?? '');
  if (!isWebsitePage(page)) throw ApiError.badRequest('Invalid page key');
  ok(res, await updatePage(contextFrom(req), page, req.body));
});

/* Images ------------------------------------------------------------------- */

cmsRouter.post('/media', requireAnyPermission('website:write', 'jobPostings:write'), async (req, res) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  created(res, { url: await saveImage(contextFrom(req), dataUrl) });
});

/* Browser error reports from the public website (diagnostics) ---------------- */

cmsRouter.get('/client-errors', requirePermission('settings:read'), async (_req, res) => {
  ok(res, { errors: await listClientErrors() });
});

/* Website messages (contact and brochure forms) ----------------------------- */

cmsRouter.get('/messages', requirePermission('leads:read'), async (req, res) => {
  const result = await listMessages({
    status: queryText(req, 'status'),
    source: queryText(req, 'source'),
    interest: queryText(req, 'interest'),
    search: queryText(req, 'search'),
    from: queryText(req, 'from'),
    to: queryText(req, 'to'),
  });
  ok(res, result, { page: 1, limit: result.messages.length, total: result.messages.length, totalPages: 1 });
});

cmsRouter.get('/messages/:id', requirePermission('leads:read'), async (req, res) => {
  ok(res, await getMessage(paramId(req)));
});

cmsRouter.post('/messages/:id/read', requirePermission('leads:read'), async (req, res) => {
  ok(res, await toggleMessageRead(contextFrom(req), paramId(req)));
});

cmsRouter.post('/messages/:id/resolve', requirePermission('leads:write'), async (req, res) => {
  ok(res, await resolveMessage(contextFrom(req), paramId(req)));
});

cmsRouter.post('/messages/:id/remarks', requirePermission('leads:write'), async (req, res) => {
  ok(res, await saveMessageRemarks(contextFrom(req), paramId(req), req.body));
});

cmsRouter.delete('/messages/:id', requirePermission('leads:write'), async (req, res) => {
  await deleteMessage(contextFrom(req), paramId(req));
  noContent(res);
});

/* Job applications ---------------------------------------------------------- */

cmsRouter.get('/applications', requirePermission('applications:read'), async (req, res) => {
  const result = await listApplications({
    status: queryText(req, 'status'),
    search: queryText(req, 'search'),
    job: queryText(req, 'job'),
    role: queryText(req, 'role'),
    from: queryText(req, 'from'),
    to: queryText(req, 'to'),
  });
  ok(res, result, { page: 1, limit: result.applications.length, total: result.applications.length, totalPages: 1 });
});

cmsRouter.get('/applications/:id', requirePermission('applications:read'), async (req, res) => {
  ok(res, await getApplication(paramId(req)));
});

cmsRouter.post('/applications/:id/status', requirePermission('applications:write'), async (req, res) => {
  ok(res, await updateApplication(contextFrom(req), paramId(req), req.body));
});

cmsRouter.delete('/applications/:id', requirePermission('applications:write'), async (req, res) => {
  await deleteApplication(contextFrom(req), paramId(req));
  noContent(res);
});

/**
 * `?inline=1` shows a PDF in the admin's preview pane (a frame on this site,
 * so only this site may frame it); otherwise the file downloads.
 */
cmsRouter.get('/applications/:id/resume', requirePermission('applications:read'), async (req, res) => {
  const file = await downloadResume(contextFrom(req), paramId(req));
  const inline = req.query.inline === '1';
  if (inline) {
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'self'");
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  }
  sendDownload(res, file, inline ? 'inline' : 'attachment');
});
