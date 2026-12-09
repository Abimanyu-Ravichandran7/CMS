/**
 * Bulk import across Enquiries (leads), Students, Courses, Admissions, and
 * Expenses from CSV / Excel (.xlsx), in two safe steps:
 *
 *   1. preview -- parse sheet/headers, auto-map columns (with manual override +
 *      fallback defaults), normalise Indian dates / batch timings / currency,
 *      validate every row with the same schemas the CRM forms use, and flag
 *      duplicates. Nothing is written.
 *   2. commit  -- confirms only the checked valid rows through the standard
 *      create services (sequential codes, ledger invariants, audit trail).
 */

import { randomBytes } from 'node:crypto';
import {
  addDays,
  admissionCreateSchema,
  courseSchema,
  expenseSchema,
  FEE_PLAN_TYPES,
  formatCode,
  importCommitSchema,
  leadSchema,
  normalisePhone,
  STUDENT_STATUSES,
  studentSchema,
  type ImportColumnInfo,
  type ImportEntity,
  type ImportFieldSpec,
  type ImportPreview,
  type ImportResult,
  type ImportRowResult,
} from '@ims/shared';
import {
  normaliseBatchTiming,
  normaliseBoolean,
  normaliseDate,
  normaliseGender,
  normaliseMoneyCell,
  normalisePaymentMethod,
  normalisePlanType,
  normalisePriority,
  normaliseTrack,
} from './importNormalisers';
export { normaliseBatchTiming, normaliseDate, normaliseMoneyCell };
import { and, eq, gt, lt, ne } from 'drizzle-orm';
import { db } from '../../db';
import { first } from '../../db/query';
import { admissions, courses, expenseCategories, importPreviews, leadActivities, leadSources, leads, payments, students, users } from '../../db/schema';
import { recordAudit } from '../../services/audit';
import { instituteToday } from '../../services/clock';
import { nextSequenceRange } from '../../services/sequences';
import { getSettings } from '../../services/settings';
import { readTable } from '../../services/tabular';
import { ApiError } from '../../utils/ApiError';
import type { RequestContext } from '../../utils/context';
import { mapSeries } from '../../utils/series';
import { createAdmission } from '../admissions/admissions.service';
import { createCourse } from '../courses/courses.routes';
import type { UploadedFile } from '../documents/documents.service';
import { createExpense } from '../expenses/expenses.routes';
import { createStudent } from '../students/students.service';
import { assembleLeadNotes, cleanImportedPhone, normaliseLeadSourceAlias, type FieldDef } from './importFields';
export type { FieldDef };

export const MAX_IMPORT_ROWS = 15_000;
export const IMPORT_PREVIEW_TTL_MS = 30 * 60_000;

export interface ImportOptions {
  sheetName?: string;
  /** Optional column-index -> CRM field key overrides from the UI mapper. */
  mapping?: Record<string, string | null>;
  /** Optional fallback defaults applied when a row leaves a field empty or unmapped. */
  defaults?: {
    sourceId?: string;
    courseId?: string;
    counsellorId?: string;
    batchTiming?: string;
    priority?: string;
    categoryId?: string;
    paymentMethod?: string;
    planType?: string;
  };
}

export const ENTITY_FIELDS: Record<ImportEntity, FieldDef[]> = {
  leads: [
    { key: 'name', label: 'Name', required: true, aliases: ['name', 'fullname', 'leadname', 'studentname', 'candidatename', 'applicantname', 'enquiryname', 'callername', 'enquirername', 'customername', 'candidate'] },
    { key: 'phone', label: 'Phone', required: true, aliases: ['phone', 'mobile', 'phonenumber', 'mobilenumber', 'mobileno', 'mobno', 'mob', 'phoneno', 'phno', 'ph', 'tel', 'telephone', 'cell', 'contact', 'contactnumber', 'contactno', 'whatsapp', 'whatsappnumber', 'candidatephone', 'applicantphone'] },
    { key: 'source', label: 'Lead source', required: true, hint: 'Required unless a default source is chosen below', aliases: ['source', 'leadsource', 'channel', 'enquirysource', 'referredby', 'howdidyouhear'] },
    { key: 'email', label: 'Email', aliases: ['email', 'emailaddress', 'emailid', 'mail', 'candidateemail', 'applicantemail'] },
    { key: 'enquiryDate', label: 'Enquiry date', aliases: ['enquirydate', 'inquirydate', 'date', 'enquiredon', 'createdon', 'timestamp', 'entrydate', 'dateapplied', 'appliedon', 'applieddate', 'applicationdate', 'searchdate'] },
    { key: 'course', label: 'Course', aliases: ['course', 'interestedcourse', 'program', 'programme', 'coursename', 'courseapplied', 'coursecode'] },
    { key: 'yearOfPassing', label: 'Year of passing', aliases: ['yearofpassing', 'passingyear', 'passoutyear', 'graduationyear', 'yop', 'year'] },
    { key: 'batchTiming', label: 'Batch timing', aliases: ['batchtiming', 'preferredtiming', 'timing', 'slot', 'batchslot', 'preferredslot'] },
    { key: 'counsellor', label: 'Counsellor', aliases: ['counsellor', 'counselor', 'assignedto', 'owner', 'handledby'] },
    { key: 'followUpDate', label: 'Follow-up date', aliases: ['followupdate', 'followup', 'nextfollowup', 'nextfollowupdate'] },
    { key: 'priority', label: 'Priority', aliases: ['priority', 'urgency'] },
    { key: 'campaignName', label: 'Campaign', aliases: ['campaign', 'campaignname', 'jobtitle', 'job', 'role', 'position', 'category', 'requirement'] },
    { key: 'adReference', label: 'Ad reference', aliases: ['ad', 'adreference', 'adname', 'adid'] },
    { key: 'utmSource', label: 'UTM source', aliases: ['utmsource'] },
    { key: 'utmMedium', label: 'UTM medium', aliases: ['utmmedium'] },
    { key: 'utmCampaign', label: 'UTM campaign', aliases: ['utmcampaign'] },
    { key: 'utmTerm', label: 'UTM term', aliases: ['utmterm'] },
    { key: 'utmContent', label: 'UTM content', aliases: ['utmcontent'] },
    { key: 'notes', label: 'Notes', aliases: ['notes', 'note', 'remarks', 'comments', 'comment', 'feedback'] },
    { key: 'portalStatus', label: 'Portal status (Notes)', aliases: ['status', 'applicationstatus'] },
    { key: 'candidateLocation', label: 'Candidate location (Notes)', aliases: ['candidatelocation', 'location', 'city', 'area'] },
    { key: 'relevantExperience', label: 'Experience (Notes)', aliases: ['relevantexperience', 'experience'] },
    { key: 'education', label: 'Education (Notes)', aliases: ['education', 'qualification'] },
    { key: 'jobLocation', label: 'Job location (Notes)', aliases: ['joblocation'] },
    { key: 'interestLevel', label: 'Interest level (Notes)', aliases: ['interestlevel'] },
  ],
  students: [
    { key: 'fullName', label: 'Full name', required: true, aliases: ['name', 'fullname', 'studentname', 'learnername'] },
    { key: 'phone', label: 'Phone', required: true, aliases: ['phone', 'mobile', 'phonenumber', 'mobilenumber', 'mobileno', 'mobno', 'mob', 'phoneno', 'phno', 'ph', 'tel', 'telephone', 'cell', 'contact', 'contactnumber', 'contactno', 'whatsapp'] },
    { key: 'email', label: 'Email', aliases: ['email', 'emailaddress', 'emailid', 'mail'] },
    { key: 'gender', label: 'Gender', aliases: ['gender', 'sex'] },
    { key: 'dateOfBirth', label: 'Date of birth', aliases: ['dateofbirth', 'dob', 'birthdate'] },
    { key: 'qualification', label: 'Qualification', aliases: ['qualification', 'degree', 'education', 'highestqualification'] },
    { key: 'yearOfPassing', label: 'Year of passing', aliases: ['yearofpassing', 'passingyear', 'passoutyear', 'graduationyear', 'yop'] },
    { key: 'address', label: 'Address', aliases: ['address', 'streetaddress', 'residentialaddress'] },
    { key: 'city', label: 'City', aliases: ['city', 'town', 'location'] },
    { key: 'state', label: 'State', aliases: ['state', 'province'] },
    { key: 'pincode', label: 'PIN code', aliases: ['pincode', 'pin', 'postalcode', 'zip', 'zipcode'] },
    { key: 'guardianName', label: 'Guardian name', aliases: ['guardianname', 'parentname', 'fathername', 'mothername'] },
    { key: 'guardianPhone', label: 'Guardian phone', aliases: ['guardianphone', 'parentphone', 'fatherphone', 'parentcontact'] },
    { key: 'emergencyContactName', label: 'Emergency contact name', aliases: ['emergencycontactname', 'emergencycontact'] },
    { key: 'emergencyContactPhone', label: 'Emergency contact phone', aliases: ['emergencycontactphone', 'emergencyphone'] },
    { key: 'status', label: 'Status', aliases: ['status', 'studentstatus'] },
    { key: 'notes', label: 'Notes', aliases: ['notes', 'note', 'remarks', 'comments', 'comment'] },
  ],
  courses: [
    { key: 'code', label: 'Course code', required: true, aliases: ['code', 'coursecode', 'id'] },
    { key: 'name', label: 'Course name', required: true, aliases: ['name', 'coursename', 'title', 'program', 'programme'] },
    { key: 'standardFee', label: 'Standard fee (Rs)', required: true, aliases: ['fee', 'standardfee', 'coursefee', 'totalfee', 'fees', 'amount', 'listfee'] },
    { key: 'defaultAdmissionFee', label: 'Default admission fee (Rs)', aliases: ['admissionfee', 'defaultadmissionfee', 'registrationfee', 'bookingfee'] },
    { key: 'defaultInstalmentCount', label: 'Default instalments', aliases: ['instalmentcount', 'installmentcount', 'instalments', 'installments', 'defaultinstalmentcount', 'emis'] },
    { key: 'durationWeeks', label: 'Duration (weeks)', aliases: ['duration', 'durationweeks', 'weeks'] },
    { key: 'placementTrack', label: 'Placement track', aliases: ['track', 'placementtrack'] },
    { key: 'modules', label: 'Modules (comma-separated)', aliases: ['modules', 'syllabus', 'topics'] },
    { key: 'description', label: 'Description', aliases: ['description', 'details', 'summary'] },
    { key: 'isActive', label: 'Active', aliases: ['active', 'isactive', 'status'] },
  ],
  admissions: [
    { key: 'studentName', label: 'Student name', required: true, hint: 'Matched to an existing student by code or phone, or creates a new profile', aliases: ['studentname', 'student', 'fullname', 'name', 'learnername'] },
    { key: 'phone', label: 'Phone', required: true, aliases: ['phone', 'mobile', 'phonenumber', 'mobilenumber', 'mobileno', 'mobno', 'mob', 'phoneno', 'phno', 'ph', 'tel', 'telephone', 'contact', 'contactnumber', 'contactno'] },
    { key: 'course', label: 'Course', required: true, hint: 'Course name or code; can also set a default course below', aliases: ['course', 'coursename', 'coursecode', 'program', 'programme'] },
    { key: 'admissionNumber', label: 'Admission no.', aliases: ['admissionno', 'admissionnumber', 'admno'] },
    { key: 'studentCode', label: 'Existing student code', aliases: ['studentcode', 'rollno', 'regno'] },
    { key: 'email', label: 'Email', aliases: ['email', 'emailaddress', 'emailid'] },
    { key: 'admissionDate', label: 'Admission date', aliases: ['admissiondate', 'date', 'enrolledon', 'joiningdate'] },
    { key: 'listFee', label: 'List / course fee (Rs)', aliases: ['listfee', 'agreedfee', 'coursefee', 'totalfee', 'fee', 'standardfee'] },
    { key: 'discount', label: 'Discount (Rs)', aliases: ['discount', 'concession', 'scholarship'] },
    { key: 'admissionFeeRequired', label: 'Admission fee required (Rs)', aliases: ['admissionfee', 'admissionfeerequired', 'registrationfee', 'upfrontfee'] },
    { key: 'planType', label: 'Fee plan type', aliases: ['plantype', 'feeplan', 'paymentplan'] },
    { key: 'instalmentCount', label: 'Instalment count', aliases: ['instalmentcount', 'installmentcount', 'instalments', 'emis'] },
    { key: 'firstDueDate', label: 'First instalment due date', aliases: ['firstduedate', 'duedate', 'nextduedate'] },
    { key: 'expectedDisbursementDate', label: 'Expected loan date', aliases: ['expecteddisbursementdate', 'loandate', 'disbursementdate'] },
    { key: 'counsellor', label: 'Counsellor', aliases: ['counsellor', 'counselor', 'owner'] },
    { key: 'city', label: 'City', aliases: ['city', 'town'] },
    { key: 'state', label: 'State', aliases: ['state', 'province'] },
    { key: 'qualification', label: 'Qualification', aliases: ['qualification', 'degree', 'education'] },
    { key: 'yearOfPassing', label: 'Year of passing', aliases: ['yearofpassing', 'passingyear', 'passoutyear', 'yop'] },
    { key: 'notes', label: 'Notes', aliases: ['notes', 'note', 'remarks', 'comments'] },
  ],
  expenses: [
    { key: 'expenseDate', label: 'Expense date', aliases: ['date', 'expensedate', 'billdate', 'paidon'] },
    { key: 'category', label: 'Category', required: true, hint: 'Must match an expense category in Settings (or choose a default below)', aliases: ['category', 'expensecategory', 'head', 'type'] },
    { key: 'description', label: 'Description', required: true, aliases: ['description', 'particulars', 'details', 'item', 'purpose', 'notes', 'note'] },
    { key: 'amount', label: 'Amount (Rs)', required: true, aliases: ['amount', 'total', 'expenseamount', 'cost', 'rs', 'inr'] },
    { key: 'paymentMethod', label: 'Paid by (method)', aliases: ['method', 'paymentmethod', 'mode', 'paidby', 'paymentmode'] },
    { key: 'payee', label: 'Payee / vendor', aliases: ['payee', 'vendor', 'paidto', 'supplier', 'party'] },
    { key: 'referenceNumber', label: 'Reference / bill no', aliases: ['reference', 'referencenumber', 'refno', 'utr', 'billno', 'invoiceno'] },
  ],
};

export async function prunePreviews(now = new Date()) {
  await db.delete(importPreviews).where(lt(importPreviews.expiresAt, now));
}

const norm = (header: string) => header.toLowerCase().replace(/[^a-z0-9]/g, '');

export function resolveColumnMap(
  headers: string[],
  fields: FieldDef[],
  override?: Record<string, string | null>,
): Map<number, string> {
  const allowedKeys = new Set(fields.map((f) => f.key));
  const map = new Map<number, string>();
  const usedFields = new Set<string>();

  if (override && Object.keys(override).length > 0) {
    headers.forEach((_h, index) => {
      const chosen = override[String(index)];
      if (chosen && allowedKeys.has(chosen) && !usedFields.has(chosen)) {
        map.set(index, chosen);
        usedFields.add(chosen);
      }
    });
    return map;
  }

  headers.forEach((header, index) => {
    const key = norm(header);
    const field = fields.find((f) => f.aliases.includes(key));
    if (field && !usedFields.has(field.key)) {
      map.set(index, field.key);
      usedFields.add(field.key);
    }
  });
  return map;
}

export interface AdmissionLookupRecord {
  id: string;
  admissionNumber: string;
  studentId: string;
  courseId: string;
  studentName: string;
  phoneNormalized: string;
  courseName: string;
}

export type ImportLookups = Awaited<ReturnType<typeof loadLookups>>;

export async function loadLookups() {
  const [sources, courseRows, people, categoryRows, studentRows, leadRows, existingAdmissions, existingPayments] = await Promise.all([
    db.select({ id: leadSources.id, name: leadSources.name, isActive: leadSources.isActive }).from(leadSources),
    db.select({ id: courses.id, name: courses.name, code: courses.code, isActive: courses.isActive, standardFeeMinor: courses.standardFeeMinor, defaultAdmissionFeeMinor: courses.defaultAdmissionFeeMinor, defaultInstalmentCount: courses.defaultInstalmentCount }).from(courses),
    db.select({ id: users.id, name: users.name, email: users.email, isActive: users.isActive }).from(users),
    db.select({ id: expenseCategories.id, name: expenseCategories.name, isActive: expenseCategories.isActive }).from(expenseCategories),
    db.select({ id: students.id, studentCode: students.studentCode, fullName: students.fullName, phoneNormalized: students.phoneNormalized, email: students.email }).from(students),
    db.select({ id: leads.id, leadCode: leads.leadCode, name: leads.name, phoneNormalized: leads.phoneNormalized, email: leads.email }).from(leads),
    db.select({ id: admissions.id, admissionNumber: admissions.admissionNumber, studentId: admissions.studentId, courseId: admissions.courseId, status: admissions.status }).from(admissions).where(ne(admissions.status, 'cancelled')),
    db.select({ receiptNumber: payments.receiptNumber }).from(payments),
  ]);

  const byName = <T extends { name: string }>(list: T[], value: string, extra?: (item: T) => string[]) =>
    list.find((item) => [item.name, ...(extra?.(item) ?? [])].some((v) => v.trim().toLowerCase() === value.trim().toLowerCase()));

  const activeSources = sources.filter((s) => s.isActive);
  const activePeople = people.filter((p) => p.isActive);
  const activeCategories = categoryRows.filter((c) => c.isActive);

  const studentsById = new Map(studentRows.map((s) => [s.id, s]));
  const coursesById = new Map(courseRows.map((c) => [c.id, c]));
  const studentsByCode = new Map(studentRows.map((s) => [s.studentCode.toLowerCase(), s]));
  const studentsByPhone = new Map<string, (typeof studentRows)[number]>();
  const studentsByPhoneList = new Map<string, (typeof studentRows)[number][]>();
  const studentsByEmailList = new Map<string, (typeof studentRows)[number][]>();
  for (const s of studentRows) {
    if (s.phoneNormalized) {
      if (!studentsByPhone.has(s.phoneNormalized)) studentsByPhone.set(s.phoneNormalized, s);
      const list = studentsByPhoneList.get(s.phoneNormalized) ?? [];
      list.push(s);
      studentsByPhoneList.set(s.phoneNormalized, list);
    }
    const email = s.email?.trim().toLowerCase();
    if (email) {
      const list = studentsByEmailList.get(email) ?? [];
      list.push(s);
      studentsByEmailList.set(email, list);
    }
  }
  const leadsByPhoneList = new Map<string, (typeof leadRows)[number][]>();
  const leadsByEmailList = new Map<string, (typeof leadRows)[number][]>();
  for (const l of leadRows) {
    if (l.phoneNormalized) {
      const list = leadsByPhoneList.get(l.phoneNormalized) ?? [];
      list.push(l);
      leadsByPhoneList.set(l.phoneNormalized, list);
    }
    const email = l.email?.trim().toLowerCase();
    if (email) {
      const list = leadsByEmailList.get(email) ?? [];
      list.push(l);
      leadsByEmailList.set(email, list);
    }
  }
  const activeAdmissionKeys = new Set(existingAdmissions.map((a) => `${a.studentId}:${a.courseId}`));
  const admissionRecords: AdmissionLookupRecord[] = existingAdmissions.map((a) => {
    const st = studentsById.get(a.studentId);
    const cr = coursesById.get(a.courseId);
    return {
      id: a.id,
      admissionNumber: a.admissionNumber,
      studentId: a.studentId,
      courseId: a.courseId,
      studentName: st?.fullName ?? '',
      phoneNormalized: st?.phoneNormalized ?? '',
      courseName: cr?.name ?? '',
    };
  });
  const admissionsByNumber = new Map(admissionRecords.map((a) => [a.admissionNumber.trim().toUpperCase(), a]));
  const receiptNumbers = new Set(existingPayments.map((p) => p.receiptNumber.trim().toUpperCase()));

  const matchInMemoryDuplicates = (phone: string, email: string | undefined, includeLeads: boolean) => {
    const normPhone = phone ? normalisePhone(phone) : '';
    const normEmail = (email ?? '').trim().toLowerCase();
    const hits = new Map<string, { kind: 'lead' | 'student'; code: string; name: string; matchedOn: Set<'phone' | 'email'> }>();
    const pushHit = (kind: 'lead' | 'student', id: string, code: string, name: string, on: 'phone' | 'email') => {
      const key = `${kind}:${id}`;
      const existing = hits.get(key);
      if (existing) existing.matchedOn.add(on);
      else hits.set(key, { kind, code, name, matchedOn: new Set([on]) });
    };
    if (normPhone.length >= 7) {
      for (const s of studentsByPhoneList.get(normPhone) ?? []) pushHit('student', s.id, s.studentCode, s.fullName, 'phone');
      if (includeLeads) {
        for (const l of leadsByPhoneList.get(normPhone) ?? []) pushHit('lead', l.id, l.leadCode, l.name, 'phone');
      }
    }
    if (normEmail) {
      for (const s of studentsByEmailList.get(normEmail) ?? []) pushHit('student', s.id, s.studentCode, s.fullName, 'email');
      if (includeLeads) {
        for (const l of leadsByEmailList.get(normEmail) ?? []) pushHit('lead', l.id, l.leadCode, l.name, 'email');
      }
    }
    return [...hits.values()].map((h) => ({ ...h, matchedOn: [...h.matchedOn] }));
  };

  return {
    source: (v: string) => byName(activeSources, v),
    sourceById: (id: string) => activeSources.find((s) => s.id === id),
    course: (v: string) => byName(courseRows, v, (c) => [c.code]),
    courseById: (id: string) => courseRows.find((c) => c.id === id),
    counsellor: (v: string) => byName(activePeople, v, (p) => [p.email]),
    counsellorById: (id: string) => activePeople.find((p) => p.id === id),
    category: (v: string) => byName(activeCategories, v),
    categoryById: (id: string) => activeCategories.find((c) => c.id === id),
    existingCourseCode: (code: string) => courseRows.find((c) => c.code.toUpperCase() === code.trim().toUpperCase()),
    studentByCode: (code: string) => studentsByCode.get(code.trim().toLowerCase()),
    studentByPhone: (phone: string) => studentsByPhone.get(normalisePhone(phone)),
    leadDuplicates: (phone: string, email?: string) => matchInMemoryDuplicates(phone, email, true),
    studentDuplicates: (phone: string, email?: string) => matchInMemoryDuplicates(phone, email, false),
    hasAdmission: (studentId: string, courseId: string) => activeAdmissionKeys.has(`${studentId}:${courseId}`),
    admissionByNumber: (admNo: string) => admissionsByNumber.get(admNo.trim().toUpperCase()),
    admissionsForPhoneAndCourse: (phone: string, courseId?: string) => {
      const p = normalisePhone(phone);
      if (!p) return [];
      return admissionRecords.filter((a) => a.phoneNormalized === p && (!courseId || a.courseId === courseId));
    },
    admissionsForNameAndCourse: (studentName: string, courseId?: string) => {
      const target = studentName.trim().toLowerCase();
      if (!target) return [];
      return admissionRecords.filter((a) => a.studentName.trim().toLowerCase() === target && (!courseId || a.courseId === courseId));
    },
    hasReceiptNumber: (receiptNo: string) => receiptNumbers.has(receiptNo.trim().toUpperCase()),
  };
}

export function pushSchemaIssues(
  issues: { path: (string | number)[]; message: string }[],
  errors: ImportRowResult['errors'],
  fieldRename: Record<string, string> = {},
) {
  for (const issue of issues) {
    const rawField = String(issue.path[0] ?? 'row');
    const field = fieldRename[rawField] ?? rawField;
    if (errors.some((e) => e.field === field && e.message === issue.message)) continue;
    errors.push({ field, message: issue.message });
  }
}

export function buildColumnInfo(headers: string[], rows: string[][], columns: Map<number, string>): ImportColumnInfo[] {
  return headers.map((header, index) => {
    const samples: string[] = [];
    for (const row of rows) {
      const val = (row[index] ?? '').trim();
      if (val && !samples.includes(val)) samples.push(val);
      if (samples.length >= 2) break;
    }
    return { index, header, mappedField: columns.get(index) ?? null, samples };
  });
}

export async function previewImport(
  ctx: RequestContext,
  entity: ImportEntity,
  file: UploadedFile | undefined,
  options: ImportOptions = {},
): Promise<ImportPreview> {
  if (!file) throw ApiError.validation([{ path: 'file', message: 'Choose a CSV or Excel (.xlsx) file' }]);
  const lower = file.originalname.toLowerCase();
  if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
    throw ApiError.validation([{ path: 'file', message: 'Use a .csv or .xlsx file' }]);
  }

  let table;
  try {
    table = await readTable(file.buffer, file.originalname, { sheetName: options.sheetName });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw ApiError.validation([{ path: 'file', message: 'The file could not be read. Save it again as Excel (.xlsx) or CSV (UTF-8).' }]);
  }
  if (table.rows.length === 0) throw ApiError.validation([{ path: 'file', message: 'The selected sheet has headers but no data rows' }]);
  if (table.rows.length > MAX_IMPORT_ROWS) {
    throw ApiError.validation([{ path: 'file', message: `At most ${MAX_IMPORT_ROWS} rows per import; this file has ${table.rows.length}` }]);
  }

  const fields = ENTITY_FIELDS[entity];
  const columns = resolveColumnMap(table.headers, fields, options.mapping);
  const mappedFields = new Set(columns.values());
  const defaults = options.defaults ?? {};

  const requiredKeys = fields
    .filter((f) => {
      if (!f.required) return false;
      if (entity === 'leads' && f.key === 'source' && defaults.sourceId) return false;
      if (entity === 'admissions' && f.key === 'course' && defaults.courseId) return false;
      if (entity === 'admissions' && f.key === 'studentName' && mappedFields.has('studentCode')) return false;
      if (entity === 'admissions' && f.key === 'phone' && mappedFields.has('studentCode')) return false;
      if (entity === 'expenses' && f.key === 'category' && defaults.categoryId) return false;
      return true;
    })
    .map((f) => f.key);
  const missingRequired = requiredKeys.filter((k) => !mappedFields.has(k));

  const detectedColumns = buildColumnInfo(table.headers, table.rows, columns);

  const availableFields: ImportFieldSpec[] = fields.map((f) => ({
    key: f.key,
    label: f.label,
    required: Boolean(f.required),
    hint: f.hint,
  }));

  const find = await loadLookups();
  const rows = await evaluateEntityRows(entity, table.rows, columns, options, find);

  await prunePreviews();
  const token = randomBytes(18).toString('base64url');
  const expiresAt = Date.now() + IMPORT_PREVIEW_TTL_MS;
  await db.insert(importPreviews).values({
    token,
    entity,
    userId: ctx.actorId,
    fileName: file.originalname,
    rows,
    expiresAt: new Date(expiresAt),
  });

  const invalid = rows.filter((r) => r.errors.length > 0).length;
  return {
    token,
    entity,
    fileName: file.originalname,
    sheetName: table.sheetName,
    sheetNames: table.sheetNames,
    headerRow: table.headerRow,
    expiresAt: new Date(expiresAt).toISOString(),
    columns: [...columns.values()],
    detectedColumns,
    availableFields,
    missingRequired,
    rows,
    summary: {
      total: rows.length,
      valid: rows.length - invalid,
      invalid,
      duplicates: rows.filter((r) => r.duplicates.length > 0).length,
    },
  };
}

export async function evaluateEntityRows(
  entity: ImportEntity,
  tableRows: string[][],
  columns: Map<number, string>,
  options: ImportOptions,
  find: ImportLookups,
): Promise<ImportRowResult[]> {
  const defaults = options.defaults ?? {};
  const today = instituteToday();
  const seenPhones = new Map<string, number>();
  const seenEmails = new Map<string, number>();
  const seenCourseCodes = new Map<string, number>();
  const seenAdmissionKeys = new Map<string, number>();

  const defaultSource = defaults.sourceId ? find.sourceById(defaults.sourceId) : undefined;
  const defaultCourse = defaults.courseId ? find.courseById(defaults.courseId) : undefined;
  const defaultCounsellor = defaults.counsellorId ? find.counsellorById(defaults.counsellorId) : undefined;
  const defaultCategory = defaults.categoryId ? find.categoryById(defaults.categoryId) : undefined;

  return await mapSeries(tableRows, async (cells, index) => {
    const rowNumber = index + 1;
    const raw: Record<string, string> = {};
    columns.forEach((field, col) => {
      raw[field] = (cells[col] ?? '').trim();
    });

    const errors: ImportRowResult['errors'] = [];
    const duplicates: ImportRowResult['duplicates'] = [];
    let data: Record<string, unknown> = {};

    if (entity === 'leads') {
      const hasIndeedContext = Boolean(raw.candidateLocation || raw.jobLocation || raw.portalStatus || raw.relevantExperience || raw.education || raw.interestLevel);
      const sourceAlias = raw.source ? normaliseLeadSourceAlias(raw.source, hasIndeedContext) : { lookupName: '', isIndeedChannel: false };
      const source = sourceAlias.lookupName ? find.source(sourceAlias.lookupName) : defaultSource;
      const pendingIndeedSource = Boolean(!source && sourceAlias.isIndeedChannel);

      if (raw.source && !source && !pendingIndeedSource) errors.push({ field: 'source', message: `Unknown lead source "${raw.source}"` });
      if (!raw.source && !source) errors.push({ field: 'source', message: 'Lead source is required (add a Source column or choose a default above)' });

      const cleanedPhone = cleanImportedPhone(raw.phone ?? '');

      const course = raw.course ? find.course(raw.course) : defaultCourse;
      if (raw.course && !course) errors.push({ field: 'course', message: `Unknown course "${raw.course}"` });

      const counsellor = raw.counsellor ? find.counsellor(raw.counsellor) : defaultCounsellor;
      if (raw.counsellor && !counsellor) errors.push({ field: 'counsellor', message: `No active staff member "${raw.counsellor}"` });

      const batchTimingRaw = raw.batchTiming || defaults.batchTiming || '';
      const batchTiming = batchTimingRaw ? normaliseBatchTiming(batchTimingRaw) : undefined;
      if (batchTimingRaw && !batchTiming) {
        errors.push({ field: 'batchTiming', message: `Unknown batch timing "${batchTimingRaw}". Use e.g. 9 AM – 10 AM` });
      }

      const yearRaw = raw.yearOfPassing?.trim();
      const parsedYear = yearRaw ? Number(yearRaw) : undefined;
      if (yearRaw && (!Number.isInteger(parsedYear) || parsedYear! < 1950 || parsedYear! > 2100)) {
        errors.push({ field: 'yearOfPassing', message: `Invalid year of passing "${yearRaw}"` });
      }

      const combinedNotes = assembleLeadNotes(raw, sourceAlias.subChannelNote);

      data = {
        name: raw.name ?? '',
        phone: cleanedPhone,
        email: raw.email || undefined,
        enquiryDate: raw.enquiryDate ? normaliseDate(raw.enquiryDate) : today,
        leadSourceId: source?.id ?? (pendingIndeedSource ? '00000000-0000-4000-8000-000000000000' : ''),
        interestedCourseId: course?.id,
        counsellorId: counsellor?.id,
        followUpDate: raw.followUpDate ? normaliseDate(raw.followUpDate) : undefined,
        yearOfPassing: parsedYear && Number.isInteger(parsedYear) ? parsedYear : undefined,
        batchTiming,
        priority: normalisePriority(raw.priority || defaults.priority || '') ?? 'medium',
        campaignName: raw.campaignName || undefined,
        adReference: raw.adReference || undefined,
        utmSource: raw.utmSource || undefined,
        utmMedium: raw.utmMedium || undefined,
        utmCampaign: raw.utmCampaign || undefined,
        utmTerm: raw.utmTerm || undefined,
        utmContent: raw.utmContent || undefined,
        notes: combinedNotes,
      };
      const parsed = leadSchema.safeParse(data);
      if (!parsed.success) {
        pushSchemaIssues(parsed.error.issues as { path: (string | number)[]; message: string }[], errors, {
          leadSourceId: 'source',
        });
      } else {
        data = parsed.data;
      }
      data = {
        ...data,
        ...(pendingIndeedSource ? { leadSourceId: '', __ensureIndeedSource: true } : {}),
        sourceName: source?.name ?? (pendingIndeedSource ? 'Indeed' : (raw.source || null)),
        courseName: course?.name ?? (raw.course || null),
        counsellorName: counsellor?.name ?? (raw.counsellor || null),
      };

      const phone = cleanedPhone ? normalisePhone(cleanedPhone) : '';
      const email = (raw.email ?? '').toLowerCase();
      if (phone.length >= 7 || email) {
        const matches = find.leadDuplicates(cleanedPhone, raw.email || undefined);
        for (const m of matches.slice(0, 3)) {
          duplicates.push({ kind: 'existing', label: `${m.kind === 'lead' ? 'Lead' : 'Student'} ${m.code} · ${m.name} (${m.matchedOn.join(' & ')})` });
        }
        const earlier = (phone.length >= 7 && seenPhones.get(phone)) || (email && seenEmails.get(email));
        if (earlier) duplicates.push({ kind: 'in_file', label: `Same ${seenPhones.get(phone) === earlier ? 'phone' : 'email'} as row ${earlier}` });
        if (phone.length >= 7 && !seenPhones.has(phone)) seenPhones.set(phone, rowNumber);
        if (email && !seenEmails.has(email)) seenEmails.set(email, rowNumber);
      }
    } else if (entity === 'students') {
      const yearRaw = raw.yearOfPassing?.trim();
      const parsedYear = yearRaw ? Number(yearRaw) : undefined;
      if (yearRaw && (!Number.isInteger(parsedYear) || parsedYear! < 1950 || parsedYear! > 2100)) {
        errors.push({ field: 'yearOfPassing', message: `Invalid year of passing "${yearRaw}"` });
      }
      const statusRaw = raw.status?.trim().toLowerCase();
      const status = statusRaw && (STUDENT_STATUSES as readonly string[]).includes(statusRaw) ? statusRaw : statusRaw || 'active';

      data = {
        fullName: raw.fullName ?? '',
        phone: raw.phone ?? '',
        email: raw.email || undefined,
        gender: normaliseGender(raw.gender ?? ''),
        dateOfBirth: raw.dateOfBirth ? normaliseDate(raw.dateOfBirth) : undefined,
        qualification: raw.qualification || undefined,
        yearOfPassing: parsedYear && Number.isInteger(parsedYear) ? parsedYear : undefined,
        address: raw.address || undefined,
        city: raw.city || undefined,
        state: raw.state || undefined,
        pincode: raw.pincode || undefined,
        guardianName: raw.guardianName || undefined,
        guardianPhone: raw.guardianPhone || undefined,
        emergencyContactName: raw.emergencyContactName || undefined,
        emergencyContactPhone: raw.emergencyContactPhone || undefined,
        status,
        notes: raw.notes || undefined,
      };
      const parsed = studentSchema.safeParse(data);
      if (!parsed.success) {
        pushSchemaIssues(parsed.error.issues as { path: (string | number)[]; message: string }[], errors);
      } else {
        data = parsed.data;
      }

      const phone = raw.phone ? normalisePhone(raw.phone) : '';
      const email = (raw.email ?? '').toLowerCase();
      if (phone.length >= 7 || email) {
        const matches = find.studentDuplicates(raw.phone ?? '', raw.email || undefined);
        for (const m of matches.slice(0, 3)) duplicates.push({ kind: 'existing', label: `Student ${m.code} · ${m.name} (${m.matchedOn.join(' & ')})` });
        const earlier = (phone.length >= 7 && seenPhones.get(phone)) || (email && seenEmails.get(email));
        if (earlier) duplicates.push({ kind: 'in_file', label: `Same ${seenPhones.get(phone) === earlier ? 'phone' : 'email'} as row ${earlier}` });
        if (phone.length >= 7 && !seenPhones.has(phone)) seenPhones.set(phone, rowNumber);
        if (email && !seenEmails.has(email)) seenEmails.set(email, rowNumber);
      }
    } else if (entity === 'courses') {
      const code = (raw.code ?? '').trim().toUpperCase();
      const feeRes = raw.standardFee ? normaliseMoneyCell(raw.standardFee, 'Standard fee') : { error: 'Standard fee is required' };
      if (feeRes.error) errors.push({ field: 'standardFee', message: feeRes.error });

      const admFeeRes = raw.defaultAdmissionFee ? normaliseMoneyCell(raw.defaultAdmissionFee, 'Admission fee') : {};
      if (admFeeRes.error) errors.push({ field: 'defaultAdmissionFee', message: admFeeRes.error });

      const modules = raw.modules
        ? raw.modules.split(/[,;|]+/).map((m) => m.trim()).filter(Boolean)
        : [];

      const candidate = {
        code,
        name: raw.name ?? '',
        description: raw.description || undefined,
        durationWeeks: raw.durationWeeks || undefined,
        standardFeeMinor: feeRes.minor ?? 0,
        defaultAdmissionFeeMinor: admFeeRes.minor,
        defaultInstalmentCount: raw.defaultInstalmentCount || undefined,
        placementTrack: normaliseTrack(raw.placementTrack ?? '') ?? null,
        modules,
        isActive: normaliseBoolean(raw.isActive ?? '', true),
      };
      const parsed = courseSchema.safeParse(candidate);
      if (!parsed.success) {
        pushSchemaIssues(parsed.error.issues as { path: (string | number)[]; message: string }[], errors, {
          standardFeeMinor: 'standardFee',
          defaultAdmissionFeeMinor: 'defaultAdmissionFee',
        });
      }
      data = {
        ...(parsed.success ? parsed.data : candidate),
        standardFeeDisplay: raw.standardFee || '',
      };

      if (code) {
        const existing = find.existingCourseCode(code);
        if (existing) duplicates.push({ kind: 'existing', label: `Course ${existing.code} · ${existing.name} already exists` });
        const earlier = seenCourseCodes.get(code);
        if (earlier) duplicates.push({ kind: 'in_file', label: `Same course code as row ${earlier}` });
        else seenCourseCodes.set(code, rowNumber);
      }
    } else if (entity === 'admissions') {
      const course = raw.course ? find.course(raw.course) : defaultCourse;
      if (raw.course && !course) errors.push({ field: 'course', message: `Unknown course "${raw.course}"` });
      if (!raw.course && !course) errors.push({ field: 'course', message: 'Course is required (map a Course column or pick a default above)' });
      if (course && !course.isActive) errors.push({ field: 'course', message: `${course.name} is inactive` });

      const matchedStudent =
        (raw.studentCode ? find.studentByCode(raw.studentCode) : undefined) ??
        (raw.phone && normalisePhone(raw.phone).length >= 7 ? find.studentByPhone(raw.phone) : undefined);
      if (raw.studentCode && !matchedStudent) {
        errors.push({ field: 'studentCode', message: `Student "${raw.studentCode}" not found` });
      }

      const counsellor = raw.counsellor ? find.counsellor(raw.counsellor) : defaultCounsellor;
      if (raw.counsellor && !counsellor) errors.push({ field: 'counsellor', message: `No active staff member "${raw.counsellor}"` });

      const admissionDate = raw.admissionDate ? normaliseDate(raw.admissionDate) : today;
      const listFeeRes = raw.listFee
        ? normaliseMoneyCell(raw.listFee, 'List fee')
        : { minor: course?.standardFeeMinor ?? 0 };
      if (listFeeRes.error) errors.push({ field: 'listFee', message: listFeeRes.error });

      const discountRes = raw.discount ? normaliseMoneyCell(raw.discount, 'Discount') : { minor: 0 };
      if (discountRes.error) errors.push({ field: 'discount', message: discountRes.error });

      const listFeeMinor = listFeeRes.minor ?? 0;
      const discountMinor = discountRes.minor ?? 0;
      const agreedMinor = Math.max(0, listFeeMinor - discountMinor);

      const planType = (normalisePlanType(raw.planType || defaults.planType || '') ?? 'full_payment') as (typeof FEE_PLAN_TYPES)[number];
      const admFeeRes = raw.admissionFeeRequired
        ? normaliseMoneyCell(raw.admissionFeeRequired, 'Admission fee')
        : {
            minor:
              planType === 'full_payment'
                ? agreedMinor
                : Math.min(agreedMinor, course?.defaultAdmissionFeeMinor ?? 0),
          };
      if (admFeeRes.error) errors.push({ field: 'admissionFeeRequired', message: admFeeRes.error });
      const admissionFeeRequiredMinor = admFeeRes.minor ?? 0;

      const parsedInstCount = raw.instalmentCount ? Number(raw.instalmentCount) : (course?.defaultInstalmentCount ?? 3);
      const isMonthly = planType === 'admission_plus_monthly' || planType === 'internal_financing';

      let feePlan: Record<string, unknown> = { planType, startDate: admissionDate };
      if (isMonthly) {
        feePlan = {
          planType,
          startDate: admissionDate,
          instalmentCount: Number.isInteger(parsedInstCount) && parsedInstCount >= 1 ? parsedInstCount : 3,
          firstDueDate: raw.firstDueDate ? normaliseDate(raw.firstDueDate) : addDays(admissionDate, 30),
        };
      } else if (planType === 'external_financing') {
        feePlan = {
          planType,
          startDate: admissionDate,
          expectedDisbursementDate: raw.expectedDisbursementDate ? normaliseDate(raw.expectedDisbursementDate) : addDays(admissionDate, 14),
        };
      } else if (planType === 'admission_plus_flexible') {
        const remaining = Math.max(0, agreedMinor - admissionFeeRequiredMinor);
        feePlan = {
          planType,
          startDate: admissionDate,
          schedule: remaining > 0 ? [{ dueDate: raw.firstDueDate ? normaliseDate(raw.firstDueDate) : addDays(admissionDate, 30), amountMinor: remaining }] : [],
        };
      }

      const yearRaw = raw.yearOfPassing?.trim();
      const parsedYear = yearRaw && Number.isInteger(Number(yearRaw)) ? Number(yearRaw) : undefined;

      const payload: Record<string, unknown> = {
        courseId: course?.id ?? '',
        admissionDate,
        listFeeMinor,
        discountMinor,
        admissionFeeRequiredMinor,
        counsellorId: counsellor?.id,
        feePlan,
        notes: raw.notes || undefined,
      };
      if (matchedStudent) {
        payload.studentId = matchedStudent.id;
      } else {
        payload.newStudent = {
          fullName: raw.studentName ?? '',
          phone: raw.phone ?? '',
          email: raw.email || undefined,
          city: raw.city || undefined,
          state: raw.state || undefined,
          qualification: raw.qualification || undefined,
          yearOfPassing: parsedYear,
        };
      }

      const parsed = admissionCreateSchema.safeParse(payload);
      if (!parsed.success) {
        pushSchemaIssues(parsed.error.issues as { path: (string | number)[]; message: string }[], errors, {
          courseId: 'course',
          newStudent: 'student',
        });
      }
      data = {
        ...(parsed.success ? parsed.data : payload),
        admissionNumber: raw.admissionNumber || undefined,
        studentName: matchedStudent ? `${matchedStudent.fullName} (${matchedStudent.studentCode})` : (raw.studentName || ''),
        phone: raw.phone || '',
        courseName: course?.name ?? (raw.course || ''),
        agreedFeeDisplay: `Rs ${Math.round(agreedMinor / 100).toLocaleString('en-IN')}`,
        planLabel: planType.replace(/_/g, ' '),
      };

      const existingByNumber = raw.admissionNumber ? find.admissionByNumber(raw.admissionNumber) : undefined;
      if (existingByNumber) {
        duplicates.push({ kind: 'existing', label: `Existing admission ${existingByNumber.admissionNumber} (${existingByNumber.studentName})` });
      }
      if (matchedStudent && course && find.hasAdmission(matchedStudent.id, course.id)) {
        duplicates.push({ kind: 'existing', label: `${matchedStudent.fullName} already has an admission in ${course.code}` });
      }
      const dedupeKey = course ? `${matchedStudent?.id ?? normalisePhone(raw.phone ?? '')}:${course.id}` : '';
      if (dedupeKey && seenAdmissionKeys.has(dedupeKey)) {
        duplicates.push({ kind: 'in_file', label: `Same student + course as row ${seenAdmissionKeys.get(dedupeKey)}` });
      } else if (dedupeKey) {
        seenAdmissionKeys.set(dedupeKey, rowNumber);
      }
    } else if (entity === 'expenses') {
      const category = raw.category ? find.category(raw.category) : defaultCategory;
      if (raw.category && !category) errors.push({ field: 'category', message: `Unknown expense category "${raw.category}"` });
      if (!raw.category && !category) errors.push({ field: 'category', message: 'Category is required (map a Category column or pick a default above)' });

      const amtRes = raw.amount ? normaliseMoneyCell(raw.amount, 'Amount') : { error: 'Amount is required' };
      if (amtRes.error) errors.push({ field: 'amount', message: amtRes.error });

      const method = normalisePaymentMethod(raw.paymentMethod || defaults.paymentMethod || 'bank_transfer') ?? 'bank_transfer';
      const candidate = {
        expenseDate: raw.expenseDate ? normaliseDate(raw.expenseDate) : today,
        categoryId: category?.id ?? '',
        description: raw.description ?? '',
        amountMinor: amtRes.minor ?? 0,
        paymentMethod: method,
        payee: raw.payee || undefined,
        referenceNumber: raw.referenceNumber || undefined,
      };
      const parsed = expenseSchema.safeParse(candidate);
      if (!parsed.success) {
        pushSchemaIssues(parsed.error.issues as { path: (string | number)[]; message: string }[], errors, {
          categoryId: 'category',
          amountMinor: 'amount',
        });
      }
      data = {
        ...(parsed.success ? parsed.data : candidate),
        categoryName: category?.name ?? (raw.category || ''),
        amountDisplay: raw.amount || '',
      };
    }

    return { row: rowNumber, data, errors, duplicates };
  });
}

export async function commitImport(ctx: RequestContext, entity: ImportEntity, raw: unknown): Promise<ImportResult> {
  const input = importCommitSchema.parse(raw);
  await prunePreviews();
  // Claim and delete in one statement: one commit per preview, so a double
  // click (or two instances) cannot import twice.
  const preview = first(
    await db
      .delete(importPreviews)
      .where(and(eq(importPreviews.token, input.token), eq(importPreviews.userId, ctx.actorId), eq(importPreviews.entity, entity), gt(importPreviews.expiresAt, new Date())))
      .returning(),
  );
  if (!preview || (preview.rows[0]?.data as Record<string, unknown> | undefined)?.__monthlyReport) {
    throw ApiError.conflict('This preview has expired or belongs to someone else. Upload the file again.', 'PREVIEW_EXPIRED');
  }

  const wanted = new Set(input.rows);
  const result: ImportResult = { created: 0, skipped: 0, codes: [], failures: [] };

  if (entity === 'leads') {
    const validLeadRows: { rowNumber: number; data: Record<string, unknown> }[] = [];
    for (const row of preview.rows) {
      if (!wanted.has(row.row)) continue;
      if (row.errors.length > 0) {
        result.skipped += 1;
        result.failures.push({ row: row.row, message: row.errors.map((e) => `${e.field}: ${e.message}`).join('; ') });
        continue;
      }
      if (row.duplicates.length > 0 && !input.allowDuplicates) {
        result.skipped += 1;
        result.failures.push({ row: row.row, message: `Possible duplicate: ${row.duplicates.map((d) => d.label).join('; ')}` });
        continue;
      }
      validLeadRows.push({ rowNumber: row.row, data: row.data });
    }

    if (validLeadRows.length > 0) {
      const prefix = getSettings().leadCodePrefix;
      const seqName = prefix.toUpperCase();
      await db.transaction(async (tx) => {
        let indeedSourceId: string | null = null;
        if (validLeadRows.some((r) => Boolean(r.data.__ensureIndeedSource))) {
          const existingSources = await tx.select({ id: leadSources.id, name: leadSources.name, isActive: leadSources.isActive }).from(leadSources);
          const matched = existingSources.find((s) => s.name.trim().toLowerCase() === 'indeed');
          if (matched) {
            if (!matched.isActive) await tx.update(leadSources).set({ isActive: true }).where(eq(leadSources.id, matched.id));
            indeedSourceId = matched.id;
          } else {
            const createdSource = first(
              await tx.insert(leadSources).values({ name: 'Indeed', isActive: true }).returning({ id: leadSources.id }),
            );
            indeedSourceId = createdSource?.id ?? null;
          }
        }

        const countByYear = new Map<number, number>();
        for (const entry of validLeadRows) {
          const enquiryDate = String(entry.data.enquiryDate ?? instituteToday());
          const year = Number(enquiryDate.slice(0, 4)) || new Date().getFullYear();
          countByYear.set(year, (countByYear.get(year) ?? 0) + 1);
        }

        const nextSeqByYear = new Map<number, number>();
        for (const [year, count] of countByYear) {
          nextSeqByYear.set(year, await nextSequenceRange(tx, seqName, year, count));
        }

        const insertValues: (typeof leads.$inferInsert)[] = [];
        for (const entry of validLeadRows) {
          const { sourceName: _s, courseName: _c, counsellorName: _n, __ensureIndeedSource: _ens, ...cleanData } = entry.data;
          const resolvedSourceId = (cleanData.leadSourceId as string) || indeedSourceId || '';
          const parsed = leadSchema.parse({ ...cleanData, leadSourceId: resolvedSourceId });
          const year = Number(parsed.enquiryDate.slice(0, 4)) || new Date().getFullYear();
          const seqNum = nextSeqByYear.get(year)!;
          nextSeqByYear.set(year, seqNum + 1);
          const leadCode = formatCode(prefix, year, seqNum);
          insertValues.push({
            leadCode,
            name: parsed.name,
            phone: parsed.phone,
            phoneNormalized: normalisePhone(parsed.phone),
            email: parsed.email ?? null,
            enquiryDate: parsed.enquiryDate,
            leadSourceId: parsed.leadSourceId,
            campaignName: parsed.campaignName ?? null,
            adReference: parsed.adReference ?? null,
            utmSource: parsed.utmSource ?? null,
            utmMedium: parsed.utmMedium ?? null,
            utmCampaign: parsed.utmCampaign ?? null,
            utmTerm: parsed.utmTerm ?? null,
            utmContent: parsed.utmContent ?? null,
            interestedCourseId: parsed.interestedCourseId ?? null,
            counsellorId: parsed.counsellorId ?? null,
            followUpDate: parsed.followUpDate ?? null,
            yearOfPassing: parsed.yearOfPassing ?? null,
            batchTiming: parsed.batchTiming ?? null,
            priority: parsed.priority,
            notes: parsed.notes ?? null,
            createdById: ctx.actorId,
          });
        }

        const CHUNK_SIZE = 500;
        const activityValues: (typeof leadActivities.$inferInsert)[] = [];
        for (let i = 0; i < insertValues.length; i += CHUNK_SIZE) {
          const chunk = insertValues.slice(i, i + CHUNK_SIZE);
          const inserted = await tx
            .insert(leads)
            .values(chunk)
            .returning({ id: leads.id, leadCode: leads.leadCode, counsellorId: leads.counsellorId, followUpDate: leads.followUpDate });
          for (const lead of inserted) {
            result.codes.push(lead.leadCode);
            result.created += 1;
            if (lead.counsellorId) {
              activityValues.push({
                leadId: lead.id,
                type: 'assignment',
                metadata: { counsellorId: lead.counsellorId },
                actorId: ctx.actorId || null,
              });
            }
            if (lead.followUpDate) {
              activityValues.push({
                leadId: lead.id,
                type: 'follow_up_set',
                note: `Follow-up on ${lead.followUpDate}`,
                actorId: ctx.actorId || null,
              });
            }
          }
        }
        for (let i = 0; i < activityValues.length; i += CHUNK_SIZE) {
          await tx.insert(leadActivities).values(activityValues.slice(i, i + CHUNK_SIZE));
        }
      });
    }

    await recordAudit(db, ctx, {
      action: 'import',
      entityType: 'lead',
      summary: `Imported ${result.created} leads from ${preview.fileName}${result.skipped ? ` (${result.skipped} skipped)` : ''}`,
      after: { fileName: preview.fileName, created: result.created, skipped: result.skipped, allowDuplicates: input.allowDuplicates },
    });
    return result;
  }

  for (const row of preview.rows) {
    if (!wanted.has(row.row)) continue;
    if (row.errors.length > 0) {
      result.skipped += 1;
      result.failures.push({ row: row.row, message: row.errors.map((e) => `${e.field}: ${e.message}`).join('; ') });
      continue;
    }
    if (row.duplicates.length > 0 && !input.allowDuplicates) {
      result.skipped += 1;
      result.failures.push({ row: row.row, message: `Possible duplicate: ${row.duplicates.map((d) => d.label).join('; ')}` });
      continue;
    }
    try {
      if (entity === 'students') {
        result.codes.push((await createStudent(ctx, { ...row.data, allowDuplicate: input.allowDuplicates })).studentCode);
      } else if (entity === 'courses') {
        const { standardFeeDisplay: _f, ...data } = row.data;
        result.codes.push((await createCourse(ctx, data)).code);
      } else if (entity === 'admissions') {
        const { admissionNumber: _an, studentName: _sn, phone: _ph, courseName: _cn, agreedFeeDisplay: _ag, planLabel: _pl, ...data } = row.data;
        const createdAdm = await createAdmission(ctx, { ...data, allowDuplicate: input.allowDuplicates });
        result.codes.push(createdAdm.admission.admissionNumber);
      } else if (entity === 'expenses') {
        const { categoryName: _cat, amountDisplay: _amt, ...data } = row.data;
        result.codes.push((await createExpense(ctx, data)).expenseCode);
      }
      result.created += 1;
    } catch (error) {
      result.skipped += 1;
      result.failures.push({ row: row.row, message: error instanceof Error ? error.message : 'Could not be saved' });
    }
  }

  const entityTypeMap: Record<ImportEntity, string> = {
    leads: 'lead',
    students: 'student',
    courses: 'course',
    admissions: 'admission',
    expenses: 'expense',
  };
  await recordAudit(db, ctx, {
    action: 'import',
    entityType: entityTypeMap[entity],
    summary: `Imported ${result.created} ${entity} from ${preview.fileName}${result.skipped ? ` (${result.skipped} skipped)` : ''}`,
    after: { fileName: preview.fileName, created: result.created, skipped: result.skipped, allowDuplicates: input.allowDuplicates },
  });
  return result;
}
