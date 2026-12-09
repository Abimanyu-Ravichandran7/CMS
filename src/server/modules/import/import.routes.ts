/**
 * POST /import/:entity/preview   data:import + <entity>:write   multipart "file" (.csv or .xlsx)
 * POST /import/:entity/commit    data:import + <entity>:write   { token, rows, allowDuplicates }
 * GET  /import/:entity/template  data:import                    ?format=xlsx|csv (defaults to .xlsx with Field Guide)
 *
 * :entity is "leads" | "students" | "courses" | "admissions" | "expenses".
 */

import { hasPermission, IMPORT_ENTITIES, type ImportEntity, type Permission } from '@ims/shared';
import { Router, type Request } from 'express';
import { requirePermission } from '../../middleware/auth';
import { buildMultiSheetTemplateWorkbook, buildTemplateWorkbook, toCsv, type TemplateFieldGuide } from '../../services/tabular';
import { ApiError } from '../../utils/ApiError';
import { contextFrom } from '../../utils/context';
import { created, ok } from '../../utils/respond';
import { sendDownload } from '../../utils/sendFile';
import { uploadSingle } from '../documents/documents.routes';
import { commitImport, previewImport, type ImportOptions } from './import.service';
import { buildMonthlyReportTemplateSpec } from './monthlyReportHelpers';
import {
  commitMonthlyReport,
  previewMonthlyReport,
  type MonthlyReportOptions,
} from './monthlyReportImport';

export const importRouter = Router();

const ENTITY_WRITE_PERMISSION: Record<ImportEntity, Permission> = {
  leads: 'leads:write',
  students: 'students:write',
  courses: 'courses:write',
  admissions: 'admissions:write',
  expenses: 'expenses:write',
};

function entityFrom(req: Request): ImportEntity {
  const entity = req.params.entity as ImportEntity;
  if (!(IMPORT_ENTITIES as readonly string[]).includes(entity)) throw ApiError.notFound('Import type');
  const ctx = contextFrom(req);
  if (!hasPermission(ctx.permissions, ENTITY_WRITE_PERMISSION[entity])) {
    throw ApiError.forbidden(`Importing ${entity} also needs permission to create ${entity}.`);
  }
  return entity;
}

const TEMPLATES: Record<ImportEntity, { sheetName: string; headers: string[]; example: string[]; guide: TemplateFieldGuide[] }> = {
  leads: {
    sheetName: 'Enquiries',
    headers: [
      'Name',
      'Phone',
      'Email',
      'Enquiry date',
      'Source',
      'Course',
      'Year of passing',
      'Batch timing',
      'Counsellor',
      'Follow-up date',
      'Priority',
      'Campaign',
      'Notes',
    ],
    example: [
      'Asha Verma',
      '98765 43210',
      'asha@example.com',
      '12/10/2026',
      'Website',
      'Data Analytics',
      '2025',
      '10 AM – 11 AM',
      '',
      '15/10/2026',
      'high',
      'Diwali offer',
      'Wants morning batch',
    ],
    guide: [
      { column: 'Name', required: true, example: 'Asha Verma', notes: 'Candidate or student full name.' },
      { column: 'Phone', required: true, example: '98765 43210', notes: 'Mobile number (spaces/+91 are normalised automatically).' },
      { column: 'Source', required: true, example: 'Website', notes: 'Lead source name from Institute Settings (or choose a fallback default when uploading).' },
      { column: 'Email', required: false, example: 'asha@example.com', notes: 'Optional email address.' },
      { column: 'Enquiry date', required: false, example: '12/10/2026', notes: 'DD/MM/YYYY or YYYY-MM-DD. Defaults to today if left blank.' },
      { column: 'Course', required: false, example: 'Data Analytics', notes: 'Existing course name or course code.' },
      { column: 'Year of passing', required: false, example: '2025', notes: '4-digit graduation / passing year (1950–2100).' },
      { column: 'Batch timing', required: false, example: '10 AM – 11 AM', notes: 'Hourly slot between 9 AM – 10 AM and 7 PM – 8 PM (e.g. 9-10, 10 AM – 11 AM).' },
      { column: 'Counsellor', required: false, example: '', notes: 'Active staff member name or email.' },
      { column: 'Follow-up date', required: false, example: '15/10/2026', notes: 'Next call / follow-up date (DD/MM/YYYY or YYYY-MM-DD).' },
      { column: 'Priority', required: false, example: 'high', notes: 'high, medium, or low (defaults to medium).' },
      { column: 'Campaign', required: false, example: 'Diwali offer', notes: 'Marketing campaign label.' },
      { column: 'Notes', required: false, example: 'Wants morning batch', notes: 'Any remarks or enquiry context.' },
    ],
  },
  students: {
    sheetName: 'Students',
    headers: [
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
      'Notes',
    ],
    example: [
      'Asha Verma',
      '98765 43210',
      'asha@example.com',
      'female',
      '21/04/2003',
      'B.Tech CSE',
      '2025',
      '12 MG Road',
      'Chennai',
      'Tamil Nadu',
      '600001',
      'R. Verma',
      '98765 00000',
      'R. Verma',
      '98765 00000',
      'active',
      '',
    ],
    guide: [
      { column: 'Full name', required: true, example: 'Asha Verma', notes: 'Student full legal name.' },
      { column: 'Phone', required: true, example: '98765 43210', notes: 'Primary mobile number.' },
      { column: 'Email', required: false, example: 'asha@example.com', notes: 'Optional email address.' },
      { column: 'Gender', required: false, example: 'female', notes: 'male, female, other, or prefer_not_to_say.' },
      { column: 'Date of birth', required: false, example: '21/04/2003', notes: 'DD/MM/YYYY or YYYY-MM-DD.' },
      { column: 'Qualification', required: false, example: 'B.Tech CSE', notes: 'Highest degree or education.' },
      { column: 'Year of passing', required: false, example: '2025', notes: '4-digit passing year.' },
      { column: 'Address / City / State / PIN code', required: false, example: 'Chennai, Tamil Nadu 600001', notes: 'Postal address fields.' },
      { column: 'Guardian name & phone', required: false, example: 'R. Verma / 98765 00000', notes: 'Parent / guardian details.' },
      { column: 'Status', required: false, example: 'active', notes: 'active, inactive, or alumni (defaults to active).' },
      { column: 'Notes', required: false, example: '', notes: 'Any additional remarks.' },
    ],
  },
  courses: {
    sheetName: 'Courses',
    headers: [
      'Code',
      'Name',
      'Standard fee (Rs)',
      'Admission fee (Rs)',
      'Default instalments',
      'Duration (weeks)',
      'Placement track',
      'Modules',
      'Description',
      'Active',
    ],
    example: [
      'DA-101',
      'Data Analytics Bootcamp',
      '45000',
      '10000',
      '3',
      '16',
      'technical',
      'Excel, SQL, Python, Power BI',
      'Hands-on data analytics programme',
      'yes',
    ],
    guide: [
      { column: 'Code', required: true, example: 'DA-101', notes: '2–20 uppercase letters, digits, or dashes.' },
      { column: 'Name', required: true, example: 'Data Analytics Bootcamp', notes: 'Display name of the course.' },
      { column: 'Standard fee (Rs)', required: true, example: '45000', notes: 'Full tuition fee in rupees (commas and ₹ symbol allowed).' },
      { column: 'Admission fee (Rs)', required: false, example: '10000', notes: 'Optional default upfront booking fee in rupees.' },
      { column: 'Default instalments', required: false, example: '3', notes: 'Optional default number of monthly instalments.' },
      { column: 'Duration (weeks)', required: false, example: '16', notes: 'Optional duration in weeks.' },
      { column: 'Placement track', required: false, example: 'technical', notes: 'technical, non_technical, or both.' },
      { column: 'Modules', required: false, example: 'Excel, SQL, Python', notes: 'Comma-separated syllabus modules.' },
      { column: 'Active', required: false, example: 'yes', notes: 'yes/true or no/false (defaults to yes).' },
    ],
  },
  admissions: {
    sheetName: 'Admissions',
    headers: [
      'Student name',
      'Phone',
      'Email',
      'Existing student code',
      'Course',
      'Admission date',
      'List fee (Rs)',
      'Discount (Rs)',
      'Admission fee required (Rs)',
      'Fee plan type',
      'Instalment count',
      'First due date',
      'Counsellor',
      'Notes',
    ],
    example: [
      'Asha Verma',
      '98765 43210',
      'asha@example.com',
      '',
      'Data Analytics',
      '12/10/2026',
      '45000',
      '2000',
      '10000',
      'admission_plus_monthly',
      '3',
      '12/11/2026',
      '',
      'Imported historical admission',
    ],
    guide: [
      { column: 'Student name & Phone', required: true, example: 'Asha Verma / 98765 43210', notes: 'Matches an existing student automatically by code or phone, or creates a new student profile.' },
      { column: 'Existing student code', required: false, example: 'STU-2026-00012', notes: 'Optional student code if already registered.' },
      { column: 'Course', required: true, example: 'Data Analytics', notes: 'Course name or code (or select a default course below).' },
      { column: 'Admission date', required: false, example: '12/10/2026', notes: 'Defaults to today if blank.' },
      { column: 'List fee (Rs)', required: false, example: '45000', notes: 'Defaults to the course standard fee if left blank.' },
      { column: 'Discount (Rs)', required: false, example: '2000', notes: 'Optional discount amount in rupees (defaults to 0).' },
      { column: 'Admission fee required (Rs)', required: false, example: '10000', notes: 'Upfront fee required to activate.' },
      { column: 'Fee plan type', required: false, example: 'admission_plus_monthly', notes: 'full_payment, admission_plus_monthly, internal_financing, or external_financing.' },
      { column: 'Instalment count & First due date', required: false, example: '3 / 12/11/2026', notes: 'Used for monthly / internal financing plans (defaults to 3 instalments starting +30 days).' },
    ],
  },
  expenses: {
    sheetName: 'Expenses',
    headers: ['Expense date', 'Category', 'Description', 'Amount (Rs)', 'Paid by', 'Payee / vendor', 'Reference'],
    example: ['12/10/2026', 'Rent & Utilities', 'October office electricity bill', '8450', 'bank_transfer', 'TANGEDCO', 'UTR-20261012-88'],
    guide: [
      { column: 'Expense date', required: false, example: '12/10/2026', notes: 'DD/MM/YYYY or YYYY-MM-DD (defaults to today).' },
      { column: 'Category', required: true, example: 'Rent & Utilities', notes: 'Must match an Expense Category in Institute Settings (or choose a default when uploading).' },
      { column: 'Description', required: true, example: 'Electricity bill', notes: 'What the expense was for.' },
      { column: 'Amount (Rs)', required: true, example: '8450', notes: 'Expense amount in rupees.' },
      { column: 'Paid by', required: false, example: 'bank_transfer', notes: 'cash, upi, bank_transfer, card, or cheque (defaults to bank_transfer).' },
      { column: 'Payee / vendor', required: false, example: 'TANGEDCO', notes: 'Vendor or person paid.' },
      { column: 'Reference', required: false, example: 'UTR-20261012-88', notes: 'Bill number, UTR, or cheque reference.' },
    ],
  },
};

function parseJsonField<T>(raw: unknown): T | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw ApiError.validation([{ path: 'file', message: 'Invalid import options payload' }]);
  }
}

/* Monthly report multi-sheet routes must come before /:entity/*. */
importRouter.get('/monthly-report/template', requirePermission('data:import'), async (req, res) => {
  const spec = buildMonthlyReportTemplateSpec();
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  if (format === 'csv') {
    const paymentsSheet = spec.sheets.find((s) => s.sheetName === 'Payments') ?? spec.sheets[0]!;
    sendDownload(res, {
      buffer: Buffer.from(toCsv(paymentsSheet.headers, [paymentsSheet.example]), 'utf8'),
      fileName: 'monthly-report-payments-template.csv',
      mimeType: 'text/csv; charset=utf-8',
    });
    return;
  }
  const buffer = await buildMultiSheetTemplateWorkbook(spec);
  sendDownload(res, {
    buffer,
    fileName: 'monthly-report-import-template.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
});

importRouter.post('/monthly-report/preview', requirePermission('data:import'), uploadSingle, async (req, res) => {
  const options: MonthlyReportOptions = {
    mappings: parseJsonField<MonthlyReportOptions['mappings']>(req.body?.mappings),
    defaults: parseJsonField<MonthlyReportOptions['defaults']>(req.body?.defaults),
  };
  ok(res, await previewMonthlyReport(contextFrom(req), req.file, options));
});

importRouter.post('/monthly-report/commit', requirePermission('data:import'), async (req, res) => {
  created(res, await commitMonthlyReport(contextFrom(req), req.body));
});

const INDEED_LEADS_TEMPLATE: { sheetName: string; headers: string[]; example: string[]; guide: TemplateFieldGuide[] } = {
  sheetName: 'Indeed Candidates',
  headers: [
    'name',
    'email',
    'phone',
    'status',
    'candidate location',
    'relevant experience',
    'education',
    'job title',
    'job location',
    'date',
    'interest level',
    'source',
  ],
  example: [
    'KARTHICK V M',
    'karthick@example.com',
    "'+91 90808 01346",
    'Awaiting Review',
    'Chennai, Tamil Nadu',
    'Fresher / 1 year React',
    'B.E. Computer Science',
    'Entry Level Software Freshers',
    'Coimbatore, Tamil Nadu',
    '2026-12-08',
    'Interested',
    'Indeed',
  ],
  guide: [
    { column: 'name', required: true, example: 'KARTHICK V M', notes: 'Candidate full name.' },
    { column: 'email', required: false, example: 'karthick@example.com', notes: 'Candidate or Indeed relay email address.' },
    { column: 'phone', required: true, example: "'+91 90808 01346", notes: 'Mobile number (leading apostrophes and +91 spaces are cleaned automatically).' },
    { column: 'status', required: false, example: 'Awaiting Review', notes: 'Saved in candidate Notes (e.g. Awaiting Review, Reviewed, Rejected).' },
    { column: 'candidate location', required: false, example: 'Chennai, Tamil Nadu', notes: 'Saved in candidate Notes.' },
    { column: 'relevant experience', required: false, example: 'Fresher / 1 year React', notes: 'Saved in candidate Notes.' },
    { column: 'education', required: false, example: 'B.E. Computer Science', notes: 'Saved in candidate Notes.' },
    { column: 'job title', required: false, example: 'Entry Level Software Freshers', notes: 'Saved in Campaign / Role.' },
    { column: 'job location', required: false, example: 'Coimbatore, Tamil Nadu', notes: 'Saved in candidate Notes.' },
    { column: 'date', required: false, example: '2026-12-08', notes: 'YYYY-MM-DD or DD/MM/YYYY. Defaults to today if blank.' },
    { column: 'interest level', required: false, example: 'Interested', notes: 'Saved in candidate Notes.' },
    { column: 'source', required: true, example: 'Indeed', notes: '"Indeed" or "Sponsored Job Link" (mapped automatically to your Indeed lead source).' },
  ],
};

importRouter.get('/:entity/template', requirePermission('data:import'), async (req, res) => {
  const entity = req.params.entity as ImportEntity;
  const useIndeedPreset = entity === 'leads' && req.query.preset === 'indeed';
  const template = useIndeedPreset ? INDEED_LEADS_TEMPLATE : TEMPLATES[entity];
  if (!template) throw ApiError.notFound('Import type');
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  const baseName = useIndeedPreset ? 'leads-indeed-import-template' : `${entity}-import-template`;
  if (format === 'csv') {
    sendDownload(res, {
      buffer: Buffer.from(toCsv(template.headers, [template.example]), 'utf8'),
      fileName: `${baseName}.csv`,
      mimeType: 'text/csv; charset=utf-8',
    });
    return;
  }
  const buffer = await buildTemplateWorkbook(template);
  sendDownload(res, {
    buffer,
    fileName: `${baseName}.xlsx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
});

importRouter.post('/:entity/preview', requirePermission('data:import'), uploadSingle, async (req, res) => {
  const options: ImportOptions = {
    sheetName: typeof req.body?.sheetName === 'string' && req.body.sheetName.trim() ? req.body.sheetName.trim() : undefined,
    mapping: parseJsonField<Record<string, string | null>>(req.body?.mapping),
    defaults: parseJsonField<ImportOptions['defaults']>(req.body?.defaults),
  };
  ok(res, await previewImport(contextFrom(req), entityFrom(req), req.file, options));
});

importRouter.post('/:entity/commit', requirePermission('data:import'), async (req, res) => {
  created(res, await commitImport(contextFrom(req), entityFrom(req), req.body));
});
