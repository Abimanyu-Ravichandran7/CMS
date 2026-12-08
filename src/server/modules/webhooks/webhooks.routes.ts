/**
 * Public inbound webhooks for Justdial leads, Indeed applications, and
 * generic lead capture tools (Zapier / Make / Pabbly / Google Apps Script).
 *
 * Mounted on v1Router before csrfProtection and authenticate. Requests must
 * present the institute's `leadWebhookSecret` via X-Webhook-Secret, Bearer
 * token, or ?secret= query parameter.
 */

import { Router, type Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../../config/env';
import { ApiError } from '../../utils/ApiError';
import { created, ok } from '../../utils/respond';
import { ingestWebhookLead, verifyLeadWebhookSecret } from './leadWebhook.service';

export const webhooksRouter = Router();

const webhookLimiter = rateLimit({
  windowMs: 60_000,
  limit: env.NODE_ENV === 'test' ? 10_000 : 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many webhook requests')),
});

webhooksRouter.use(webhookLimiter);

function mergedPayload(req: Request): Record<string, unknown> {
  const query = (req.query ?? {}) as Record<string, unknown>;
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? (req.body as Record<string, unknown>) : {};
  const combined = { ...query, ...body };
  delete combined.secret;
  delete combined.token;
  return combined;
}

function extractSecret(req: Request): string | undefined {
  const headerSecret = req.get('x-webhook-secret') || req.get('x-qaroo-secret');
  if (headerSecret) return headerSecret;
  const auth = req.get('authorization');
  if (auth && /^bearer\s+/i.test(auth)) return auth.replace(/^bearer\s+/i, '').trim();
  const qSecret = typeof req.query.secret === 'string' ? req.query.secret : typeof req.query.token === 'string' ? req.query.token : undefined;
  if (qSecret) return qSecret;
  const body = req.body as Record<string, unknown> | undefined;
  if (body && typeof body.secret === 'string') return body.secret;
  return undefined;
}

function isPingOnly(req: Request, payload: Record<string, unknown>): boolean {
  if (req.method === 'GET' && (payload.ping === '1' || payload.test === 'ping' || Object.keys(payload).length === 0)) {
    return true;
  }
  return false;
}

async function handleProvider(provider: 'justdial' | 'indeed' | 'generic', req: Request, res: import('express').Response) {
  await verifyLeadWebhookSecret(extractSecret(req));
  const payload = mergedPayload(req);
  if (isPingOnly(req, payload)) {
    ok(res, { ok: true, provider, ready: true });
    return;
  }
  const result = await ingestWebhookLead(provider, payload, { ip: req.ip, userAgent: req.get('user-agent') });
  if (result.created) created(res, result);
  else ok(res, result);
}

webhooksRouter.all('/justdial', async (req, res) => {
  await handleProvider('justdial', req, res);
});

webhooksRouter.all('/indeed', async (req, res) => {
  await handleProvider('indeed', req, res);
});

webhooksRouter.post('/leads', async (req, res) => {
  await handleProvider('generic', req, res);
});
