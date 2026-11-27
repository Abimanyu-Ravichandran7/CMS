/**
 * /api/v1/console -- the Super Admin console's overview, login history and
 * user activity. Owners (Super Admin) only.
 */

import { Router } from 'express';
import { requireOwner } from '../../middleware/auth';
import { ApiError } from '../../utils/ApiError';
import { contextFrom } from '../../utils/context';
import { ok } from '../../utils/respond';
import { paramId } from '../../utils/validate';
import { inboxCounts } from '../requests/requests.service';
import { loginHistory, overview, userActivity } from './console.service';

export const consoleRouter = Router();

consoleRouter.use(requireOwner);

const text = (v: unknown) => (typeof v === 'string' ? v : undefined);

consoleRouter.get('/overview', async (req, res) => {
  ok(res, { ...(await overview()), requests: await inboxCounts(contextFrom(req)) });
});

consoleRouter.get('/login-history', async (req, res) => {
  ok(res, await loginHistory({ userId: text(req.query.userId), outcome: text(req.query.outcome), search: text(req.query.search), from: text(req.query.from), to: text(req.query.to) }));
});

consoleRouter.get('/users/:id/activity', async (req, res) => {
  const activity = await userActivity(paramId(req));
  if (!activity) throw ApiError.notFound('User');
  ok(res, activity);
});
