/**
 * GET  /students              students:read   paginated + filters
 * GET  /students/duplicates   students:read   ?phone&email&excludeId
 * GET  /students/:id          students:read   profile: admissions, leads, timeline
 * POST /students              students:write  409 DUPLICATE_STUDENT unless allowDuplicate
 * PUT  /students/:id          students:write  full replace
 */

import { duplicateQuerySchema, studentListQuerySchema } from '@ims/shared';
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
import { createStudent, getStudentProfile, listStudents, studentsForExport, updateStudent } from './students.service';

export const studentsRouter = Router();

studentsRouter.get('/', requirePermission('students:read'), async (req, res) => {
  ok(res, await listStudents(parseQuery(studentListQuerySchema, req)));
});

studentsRouter.get('/export', requirePermission('students:read'), async (req, res) => {
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  const query = parseQuery(studentListQuerySchema, req);
  const { rows, total } = await studentsForExport(query);
  const ctx = contextFrom(req);
  const headers = [
    'Student code',
    'Full name',
    'Phone',
    'Email',
    'Gender',
    'Date of birth',
    'Qualification',
    'Year of passing',
    'Address',
    'City',
    'State',
    'PIN code',
    'Guardian name',
    'Guardian phone',
    'Emergency contact name',
    'Emergency contact phone',
    'Status',
    'Admissions',
    'Latest course',
    'Outstanding (Rs)',
    'Registered on',
    'Notes',
  ];
  const values = rows.map((s) => [
    s.studentCode,
    s.fullName,
    s.phone,
    s.email,
    s.gender ? s.gender.replace(/_/g, ' ') : null,
    s.dateOfBirth,
    s.qualification,
    s.yearOfPassing,
    s.address,
    s.city,
    s.state,
    s.pincode,
    s.guardianName,
    s.guardianPhone,
    s.emergencyContactName,
    s.emergencyContactPhone,
    s.status.replace(/_/g, ' '),
    s.admissionCount,
    s.latestCourseName,
    Number((s.outstandingMinor / 100).toFixed(2)),
    s.createdAt.slice(0, 10),
    s.notes,
  ]);
  await recordAudit(db, ctx, { action: 'export', entityType: 'student', summary: `Exported ${rows.length} of ${total} students as ${format.toUpperCase()}`, after: { ...req.query } });
  sendDownload(
    res,
    await buildExportFile({ format, sheetName: 'Students', fileBase: 'students', stamp: instituteToday(), headers, rows: values, totalRows: total, entityLabel: 'students' }),
  );
});

studentsRouter.get('/duplicates', requirePermission('students:read'), async (req, res) => {
  const query = parseQuery(duplicateQuerySchema, req);
  ok(res, await findDuplicates({ phone: query.phone, email: query.email, excludeStudentId: query.excludeId }));
});

studentsRouter.get('/:id', requirePermission('students:read'), async (req, res) => {
  ok(res, await getStudentProfile(paramId(req)));
});

studentsRouter.post('/', requirePermission('students:write'), async (req, res) => {
  created(res, await createStudent(contextFrom(req), req.body));
});

studentsRouter.put('/:id', requirePermission('students:write'), async (req, res) => {
  ok(res, await updateStudent(contextFrom(req), paramId(req), req.body));
});
