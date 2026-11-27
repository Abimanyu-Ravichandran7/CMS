/**
 * /api/v1/my-interviews -- the interviewer's own rounds (interviews:feedback).
 * Each route also checks, on the server, that the round is assigned to the
 * person asking.
 *
 *   GET   /                 my upcoming and past interviews
 *   GET   /:id              one of them, with the candidate's details
 *   GET   /:id/resume       the candidate's resume (?inline=1 to preview)
 *   PATCH /:id/feedback     my outcome, rating and feedback
 */

import { Router } from 'express';
import { requirePermission } from '../../middleware/auth';
import { contextFrom } from '../../utils/context';
import { ok } from '../../utils/respond';
import { sendDownload } from '../../utils/sendFile';
import { paramId } from '../../utils/validate';
import { getMyInterview, giveFeedback, listMyInterviews, myInterviewResume } from './myInterviews.service';

export const myInterviewsRouter = Router();

myInterviewsRouter.use(requirePermission('interviews:feedback'));

myInterviewsRouter.get('/', async (req, res) => {
  ok(res, await listMyInterviews(contextFrom(req)));
});

myInterviewsRouter.get('/:id', async (req, res) => {
  ok(res, await getMyInterview(contextFrom(req), paramId(req)));
});

myInterviewsRouter.get('/:id/resume', async (req, res) => {
  const file = await myInterviewResume(contextFrom(req), paramId(req));
  const inline = req.query.inline === '1';
  if (inline) {
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'self'");
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  }
  sendDownload(res, file, inline ? 'inline' : 'attachment');
});

myInterviewsRouter.patch('/:id/feedback', async (req, res) => {
  ok(res, await giveFeedback(contextFrom(req), paramId(req), req.body));
});
