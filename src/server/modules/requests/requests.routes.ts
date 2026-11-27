/**
 * /api/v1/requests -- requests and messages to the Super Admin. Every kind
 * of signed-in account (staff, faculty, students, candidates); what each may
 * send, see and change is decided in requests.service.
 *
 *   GET    /                   my requests                         anyone
 *   POST   /                   open a request                      anyone but the Super Admin
 *   GET    /unread-count       requests with something new         anyone
 *   GET    /inbox              every request                       Super Admin
 *   GET    /:id                a request and its conversation      requester, Super Admin
 *   POST   /:id/messages       reply                               requester, Super Admin
 *   POST   /:id/read           mark read                           requester, Super Admin
 *   DELETE /:id/read           mark unread                         requester, Super Admin
 *   POST   /:id/status         change the status (approve, ...)    Super Admin; the requester may close
 */

import { Router } from 'express';
import { requireOwner } from '../../middleware/auth';
import { contextFrom } from '../../utils/context';
import { created, ok } from '../../utils/respond';
import { paramId } from '../../utils/validate';
import { changeStatus, createRequest, getRequest, listInbox, listMine, reply, setRead, unreadCount } from './requests.service';

export const requestsRouter = Router();

requestsRouter.get('/', async (req, res) => {
  ok(res, await listMine(contextFrom(req), req.query));
});

requestsRouter.post('/', async (req, res) => {
  created(res, await createRequest(contextFrom(req), req.body));
});

requestsRouter.get('/unread-count', async (req, res) => {
  ok(res, { count: await unreadCount(contextFrom(req)) });
});

requestsRouter.get('/inbox', requireOwner, async (req, res) => {
  ok(res, await listInbox(contextFrom(req), req.query));
});

requestsRouter.get('/:id', async (req, res) => {
  ok(res, await getRequest(contextFrom(req), paramId(req)));
});

requestsRouter.post('/:id/messages', async (req, res) => {
  created(res, await reply(contextFrom(req), paramId(req), req.body));
});

requestsRouter.post('/:id/read', async (req, res) => {
  ok(res, await setRead(contextFrom(req), paramId(req), true));
});

requestsRouter.delete('/:id/read', async (req, res) => {
  ok(res, await setRead(contextFrom(req), paramId(req), false));
});

requestsRouter.post('/:id/status', async (req, res) => {
  ok(res, await changeStatus(contextFrom(req), paramId(req), req.body));
});
