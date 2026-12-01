/**
 * Recruitment API.
 *
 *   /api/v1/recruitment          (back office) interview rounds, assessments,
 *                                invitations and results -- HR's
 *                                applications:read / applications:write
 *   /api/v1/public/assessment    (public, rate limited) a candidate taking a
 *                                test through their private link
 *
 * The candidate routes take the link's token in the request body, never the
 * URL, so it does not end up in access logs.
 */

import { hasPermission } from '@ims/shared';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { env } from '../../config/env';
import { requireAccount, requireAnyPermission, requirePermission } from '../../middleware/auth';
import { ApiError } from '../../utils/ApiError';
import { contextFrom } from '../../utils/context';
import { created, ok } from '../../utils/respond';
import { sendDownload } from '../../utils/sendFile';
import { paramId } from '../../utils/validate';
import { parseQuestionSheet, questionTemplateWorkbook } from './questionSheet';
import {
  candidateAnswer,
  candidateOverview,
  candidateStart,
  candidateSubmit,
  listPublishedAssessmentModules,
  openAssessment,
  saveAnswer,
  startAssessment,
  submitAssessment,
} from './candidate.service';
import {
  addInterview,
  copyAssessment,
  createAssessment,
  getAssessment,
  interviewerOptions,
  inviteToAssessment,
  listAssessments,
  listCompletedAssessmentCandidates,
  recruitmentFor,
  setAssessmentStatus,
  updateAssessment,
  updateInterview,
} from './recruitment.service';

export const recruitmentRouter = Router();

recruitmentRouter.get(
  '/completed-candidates',
  requireAnyPermission('leads:read', 'leads:write', 'applications:read'),
  async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    ok(res, await listCompletedAssessmentCandidates(q));
  },
);

recruitmentRouter.get('/interviewers', requirePermission('applications:read'), async (_req, res) => {
  ok(res, await interviewerOptions());
});

recruitmentRouter.get('/applications/:id', requirePermission('applications:read'), async (req, res) => {
  ok(res, await recruitmentFor(paramId(req)));
});

recruitmentRouter.post('/applications/:id/interviews', requirePermission('applications:write'), async (req, res) => {
  created(res, await addInterview(contextFrom(req), paramId(req), req.body));
});

recruitmentRouter.patch('/interviews/:id', requirePermission('applications:write'), async (req, res) => {
  ok(res, await updateInterview(contextFrom(req), paramId(req), req.body));
});

recruitmentRouter.post('/applications/:id/assessments', requirePermission('applications:write'), async (req, res) => {
  created(res, await inviteToAssessment(contextFrom(req), paramId(req), req.body));
});

/** The answer key goes only to those who may edit assessments. */
const mayEdit = (req: import('express').Request) => {
  const ctx = contextFrom(req);
  return ctx.isOwner || hasPermission(ctx.permissions, 'applications:write');
};

const uploadQuestionSheet = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 4, fieldSize: 2_000 },
}).single('file');

recruitmentRouter.get('/assessments', requirePermission('applications:read'), async (req, res) => {
  ok(res, await listAssessments(mayEdit(req)));
});

recruitmentRouter.get('/assessments/questions/template', requirePermission('applications:read'), async (_req, res) => {
  const buffer = await questionTemplateWorkbook();
  sendDownload(
    res,
    {
      buffer,
      fileName: 'assessment-questions-template.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    },
    'attachment',
  );
});

recruitmentRouter.post('/assessments/questions/import', requirePermission('applications:write'), uploadQuestionSheet, async (req, res) => {
  const sheetName = typeof req.body?.sheetName === 'string' && req.body.sheetName.trim() ? req.body.sheetName.trim() : undefined;
  ok(res, await parseQuestionSheet(req.file, sheetName));
});

recruitmentRouter.post('/assessments', requirePermission('applications:write'), async (req, res) => {
  created(res, await createAssessment(contextFrom(req), req.body));
});

recruitmentRouter.get('/assessments/:id', requirePermission('applications:read'), async (req, res) => {
  ok(res, await getAssessment(paramId(req), mayEdit(req)));
});

recruitmentRouter.put('/assessments/:id', requirePermission('applications:write'), async (req, res) => {
  ok(res, await updateAssessment(contextFrom(req), paramId(req), req.body));
});

recruitmentRouter.post('/assessments/:id/status', requirePermission('applications:write'), async (req, res) => {
  ok(res, await setAssessmentStatus(contextFrom(req), paramId(req), req.body));
});

recruitmentRouter.post('/assessments/:id/copy', requirePermission('applications:write'), async (req, res) => {
  created(res, await copyAssessment(contextFrom(req), paramId(req)));
});

/* Candidates (public) ---------------------------------------------------------- */

export const candidateAssessmentRouter = Router();

candidateAssessmentRouter.use(
  rateLimit({
    windowMs: 15 * 60_000,
    // A 200-question paper answered and re-answered stays well inside this.
    limit: env.NODE_ENV === 'test' ? 10_000 : 600,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many requests. Please wait a minute and try again.')),
  }),
  (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  },
);

candidateAssessmentRouter.get('/modules', async (_req, res) => {
  ok(res, await listPublishedAssessmentModules());
});

candidateAssessmentRouter.post('/open', async (req, res) => {
  ok(res, await openAssessment(req.body));
});

candidateAssessmentRouter.post('/start', async (req, res) => {
  ok(res, await startAssessment(req.body));
});

candidateAssessmentRouter.post('/answer', async (req, res) => {
  ok(res, await saveAnswer(req.body));
});

candidateAssessmentRouter.post('/submit', async (req, res) => {
  ok(res, await submitAssessment(req.body));
});

/* Candidate portal (signed-in candidate logins only) ------------------------------ */

export const candidatePortalRouter = Router();

candidatePortalRouter.use(requireAccount('candidate'), (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

candidatePortalRouter.get('/overview', async (req, res) => {
  ok(res, await candidateOverview(req.auth!.user.id));
});

candidatePortalRouter.post('/assessments/:id/start', async (req, res) => {
  ok(res, await candidateStart(req.auth!.user.id, paramId(req)));
});

candidatePortalRouter.post('/assessments/:id/answer', async (req, res) => {
  ok(res, await candidateAnswer(req.auth!.user.id, paramId(req), req.body));
});

candidatePortalRouter.post('/assessments/:id/submit', async (req, res) => {
  ok(res, await candidateSubmit(req.auth!.user.id, paramId(req)));
});
