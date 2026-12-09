/**
 * Staff routes for exams, study material and certificates.
 * Faculty logins are limited to their own batches and courses by the services.
 *
 * Exams        exams:read / exams:write
 *   GET  /exams                       list + stats
 *   GET  /exams/:id                   with questions and correct answers
 *   POST /exams, PUT /exams/:id
 *   POST /exams/:id/status            draft | published | closed | archived
 *   POST /exams/:id/questions         PUT/DELETE /exams/questions/:questionId   (drafts only)
 *   GET  /exams/:id/results
 *
 * Material     materials:read / materials:write
 *   GET  /materials, POST /materials (multipart: optional "file" + fields), PUT /materials/:id, DELETE /materials/:id
 *   GET  /materials/:id/open          file download, or { url } for a link   (each open is logged)
 *   GET  /materials/:id/opens         who opened it
 *
 * Certificates certificates:read / certificates:issue
 *   GET  /certificates, POST /certificates (on behalf of a student), POST /certificates/:id/decision
 *   GET  /certificates/:id/file
 *
 * Activity certificates (internships, workshops, webinars, seminars)   certificates:read / certificates:issue
 *   GET  /certificates/activities                 list (q, kind, status, batchId)
 *   GET  /certificates/activities/batches         batches with counts
 *   GET  /certificates/activities/batches/:id/file?part=  the issued certificates of a batch in one PDF (300 a part)
 *   POST /certificates/activities/preview         multipart: "file" (.xlsx/.csv) + batchName, defaultKind, defaultField, issuedOn
 *   POST /certificates/activities/batches         the same, issues the ready rows
 *   POST /certificates/activities                 one certificate, typed in
 *   POST /certificates/activities/email           { batchId | ids, resend? }: the next few by email
 *   GET  /certificates/activities/:id/file        the PDF
 *   POST /certificates/activities/:id/revoke      { reason }
 *
 * Public
 *   GET  /verify/certificates/:reference?code=    (code: from an activity certificate's QR link)
 */

import { activityCertificateListQuerySchema, certificateListQuerySchema, examListQuerySchema, materialListQuerySchema } from '@ims/shared';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { env } from '../config/env';
import { requirePermission } from '../middleware/auth';
import { ApiError } from '../utils/ApiError';
import { contextFrom } from '../utils/context';
import { created, ok } from '../utils/respond';
import { sendDownload } from '../utils/sendFile';
import { paramId, parseQuery } from '../utils/validate';
import {
  activityCertificateFile,
  batchCertificatesFile,
  deleteActivityCertificate,
  emailActivityCertificates,
  issueActivityCertificate,
  issueActivitySheet,
  listActivityCertificates,
  listCertificateBatches,
  previewActivitySheet,
  revokeActivityCertificate,
  updateActivityCertificate,
} from './certificates/activityCertificates.service';
import { certificateFile, decideCertificate, deleteCertificate, listCertificates, requestCertificate, updateCertificate, verifyCertificate } from './certificates/certificates.service';
import { addQuestion, addQuestionsFromSheet, createExam, examResults, getExam, listExams, removeQuestion, setExamStatus, updateExam, updateQuestion } from './exams/exams.service';
import { createMaterial, deleteMaterial, listMaterials, materialOpens, openMaterial, updateMaterial } from './materials/materials.service';
import { questionTemplateWorkbook } from './recruitment/questionSheet';

/* Exams ---------------------------------------------------------------- */

const uploadExamSheet = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 4, fieldSize: 2_000 },
}).single('file');

export const examsRouter = Router();

examsRouter.get('/questions/template', requirePermission('exams:read'), async (_req, res) => {
  const buffer = await questionTemplateWorkbook();
  sendDownload(
    res,
    {
      buffer,
      fileName: 'exam-questions-template.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    },
    'attachment',
  );
});

examsRouter.get('/', requirePermission('exams:read'), async (req, res) => {
  ok(res, await listExams(contextFrom(req), parseQuery(examListQuerySchema, req)));
});
examsRouter.post('/', requirePermission('exams:write'), async (req, res) => {
  created(res, await createExam(contextFrom(req), req.body));
});
examsRouter.put('/questions/:questionId', requirePermission('exams:write'), async (req, res) => {
  ok(res, await updateQuestion(contextFrom(req), paramId(req, 'questionId'), req.body));
});
examsRouter.delete('/questions/:questionId', requirePermission('exams:write'), async (req, res) => {
  ok(res, await removeQuestion(contextFrom(req), paramId(req, 'questionId')));
});
examsRouter.get('/:id', requirePermission('exams:read'), async (req, res) => {
  ok(res, await getExam(contextFrom(req), paramId(req)));
});
examsRouter.put('/:id', requirePermission('exams:write'), async (req, res) => {
  ok(res, await updateExam(contextFrom(req), paramId(req), req.body));
});
examsRouter.post('/:id/status', requirePermission('exams:write'), async (req, res) => {
  ok(res, await setExamStatus(contextFrom(req), paramId(req), req.body));
});
examsRouter.post('/:id/questions', requirePermission('exams:write'), async (req, res) => {
  created(res, await addQuestion(contextFrom(req), paramId(req), req.body));
});
examsRouter.post('/:id/questions/import', requirePermission('exams:write'), uploadExamSheet, async (req, res) => {
  created(res, await addQuestionsFromSheet(contextFrom(req), paramId(req), req.file, req.body));
});
examsRouter.get('/:id/results', requirePermission('exams:read'), async (req, res) => {
  ok(res, await examResults(contextFrom(req), paramId(req)));
});

/* Material ------------------------------------------------------------- */

const uploadMaterial = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Math.max(env.MAX_UPLOAD_MB, 25) * 1024 * 1024, files: 1, fields: 12, fieldSize: 10_000 },
}).single('file');

export const materialsRouter = Router();

materialsRouter.get('/', requirePermission('materials:read'), async (req, res) => {
  ok(res, await listMaterials(contextFrom(req), parseQuery(materialListQuerySchema, req)));
});
materialsRouter.post('/', requirePermission('materials:write'), uploadMaterial, async (req, res) => {
  created(res, await createMaterial(contextFrom(req), req.file, req.body));
});
materialsRouter.put('/:id', requirePermission('materials:write'), async (req, res) => {
  ok(res, await updateMaterial(contextFrom(req), paramId(req), req.body));
});
materialsRouter.delete('/:id', requirePermission('materials:write'), async (req, res) => {
  await deleteMaterial(contextFrom(req), paramId(req));
  ok(res, { deleted: true });
});
materialsRouter.get('/:id/open', requirePermission('materials:read'), async (req, res) => {
  const opened = await openMaterial(contextFrom(req), paramId(req), null);
  if (opened.file) sendDownload(res, opened.file);
  else ok(res, { url: opened.url });
});
materialsRouter.get('/:id/opens', requirePermission('materials:read'), async (req, res) => {
  ok(res, await materialOpens(contextFrom(req), paramId(req)));
});

/* Certificates --------------------------------------------------------- */

export const certificatesRouter = Router();

/* Activity certificates: mounted before the course certificate routes, so
   "/activities/..." is never read as a course certificate id. */

const uploadSheet = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 10, fieldSize: 2_000 },
}).single('file');

const activitiesRouter = Router();

activitiesRouter.get('/', requirePermission('certificates:read'), async (req, res) => {
  ok(res, await listActivityCertificates(parseQuery(activityCertificateListQuerySchema, req)));
});
activitiesRouter.get('/batches', requirePermission('certificates:read'), async (_req, res) => {
  ok(res, await listCertificateBatches());
});
activitiesRouter.get('/batches/:id/file', requirePermission('certificates:read'), async (req, res) => {
  const part = req.query.part === undefined ? 1 : Number(req.query.part);
  sendDownload(res, await batchCertificatesFile(contextFrom(req), paramId(req), part), 'inline');
});
activitiesRouter.post('/preview', requirePermission('certificates:issue'), uploadSheet, async (req, res) => {
  ok(res, await previewActivitySheet(req.file, req.body));
});
activitiesRouter.post('/batches', requirePermission('certificates:issue'), uploadSheet, async (req, res) => {
  created(res, await issueActivitySheet(contextFrom(req), req.file, req.body));
});
activitiesRouter.post('/', requirePermission('certificates:issue'), async (req, res) => {
  created(res, await issueActivityCertificate(contextFrom(req), req.body));
});
activitiesRouter.post('/email', requirePermission('certificates:issue'), async (req, res) => {
  ok(res, await emailActivityCertificates(contextFrom(req), req.body));
});
activitiesRouter.get('/:id/file', requirePermission('certificates:read'), async (req, res) => {
  sendDownload(res, await activityCertificateFile(paramId(req), null), 'inline');
});
activitiesRouter.patch('/:id', requirePermission('certificates:issue'), async (req, res) => {
  ok(res, await updateActivityCertificate(contextFrom(req), paramId(req), req.body));
});
activitiesRouter.delete('/:id', requirePermission('certificates:issue'), async (req, res) => {
  ok(res, await deleteActivityCertificate(contextFrom(req), paramId(req)));
});
activitiesRouter.post('/:id/revoke', requirePermission('certificates:issue'), async (req, res) => {
  ok(res, await revokeActivityCertificate(contextFrom(req), paramId(req), req.body));
});

certificatesRouter.use('/activities', activitiesRouter);

certificatesRouter.get('/', requirePermission('certificates:read'), async (req, res) => {
  ok(res, await listCertificates(parseQuery(certificateListQuerySchema, req)));
});
certificatesRouter.post('/', requirePermission('certificates:issue'), async (req, res) => {
  created(res, await requestCertificate(contextFrom(req), req.body, null));
});
certificatesRouter.patch('/:id', requirePermission('certificates:issue'), async (req, res) => {
  ok(res, await updateCertificate(contextFrom(req), paramId(req), req.body));
});
certificatesRouter.delete('/:id', requirePermission('certificates:issue'), async (req, res) => {
  ok(res, await deleteCertificate(contextFrom(req), paramId(req)));
});
certificatesRouter.post('/:id/decision', requirePermission('certificates:issue'), async (req, res) => {
  ok(res, await decideCertificate(contextFrom(req), paramId(req), req.body));
});
certificatesRouter.get('/:id/file', requirePermission('certificates:read'), async (req, res) => {
  sendDownload(res, await certificateFile(paramId(req), null), 'inline');
});

/* Public verification ---------------------------------------------------- */

export const verifyRouter = Router();

const verifyLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many checks. Please wait a few minutes.')),
});

verifyRouter.get('/certificates/:reference', verifyLimiter, async (req, res) => {
  const reference = String(req.params.reference ?? '');
  if (!/^[A-Za-z0-9-]{4,40}$/.test(reference)) throw ApiError.badRequest('That is not a certificate reference');
  const code = typeof req.query.code === 'string' && /^[0-9a-fA-F]{6,40}$/.test(req.query.code) ? req.query.code : undefined;
  res.setHeader('Cache-Control', 'no-store');
  ok(res, await verifyCertificate(reference, code));
});
