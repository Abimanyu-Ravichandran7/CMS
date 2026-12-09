/**
 * Reading an Excel sheet (or CSV) of certificate holders, the way the old
 * certificate generator did: any column order, headers matched without
 * regard to case or punctuation, dates day-first (10-08-2026) or real Excel
 * dates, and a reason for every row that cannot be issued instead of failing
 * the whole sheet.
 *
 *   Student Name* | University/College Name | Attend Date* | End Date |
 *   Issuance Date | Email | Phone | Certificate Type | Field | ID
 *
 * Pure: no database. The service adds duplicate and student matching.
 */

import {
  ACTIVITY_CERTIFICATE_LABELS,
  ACTIVITY_SHEET_MAX_ROWS,
  emailSchema,
  type ActivityCertificateKind,
} from '@ims/shared';
import { ApiError } from '../../utils/ApiError';

export type SheetColumn = 'name' | 'institution' | 'department' | 'startDate' | 'endDate' | 'issuedOn' | 'grade' | 'email' | 'phone' | 'kind' | 'field' | 'externalId';

export const COLUMN_LABELS: Record<SheetColumn, string> = {
  name: 'Student name',
  institution: 'College / university',
  department: 'Department',
  startDate: 'Attended date',
  endDate: 'End date',
  issuedOn: 'Issue date',
  grade: 'Grade',
  email: 'Email',
  phone: 'Phone',
  kind: 'Certificate type',
  field: 'Field',
  externalId: 'ID',
};

/** Exact header names, after normalising. */
const ALIASES: Record<SheetColumn, string[]> = {
  name: ['student name', 'name', 'participant name', 'participant', 'full name', 'candidate name', 'student', 'name of the student', 'student full name'],
  institution: ['university/college name', 'college/university name', 'university college name', 'college name', 'university name', 'college', 'university', 'institution', 'institute', 'college/university', 'university/college', 'institution name'],
  department: ['department', 'dept', 'branch', 'stream', 'degree'],
  startDate: ['attend date', 'attended date', 'attended on', 'attendance date', 'date', 'start date', 'from date', 'from', 'event date', 'webinar date', 'seminar date', 'workshop date', 'internship start date', 'date of attendance'],
  endDate: ['end date', 'to date', 'to', 'till', 'until', 'internship end date', 'completion date', 'date to'],
  issuedOn: ['issuance date', 'issue date', 'issued on', 'issued date', 'certificate date', 'date of issue', 'issuing date'],
  grade: ['grade', 'score grade', 'result grade'],
  email: ['email', 'email id', 'e-mail', 'e mail', 'mail', 'email address', 'mail id', 'e-mail id'],
  phone: ['phone', 'mobile', 'phone number', 'mobile number', 'contact', 'contact number', 'whatsapp', 'whatsapp number', 'mobile no', 'phone no'],
  kind: ['certificate type', 'type', 'certificate', 'program type', 'programme type', 'event type', 'type of certificate'],
  field: ['field', 'domain', 'internship domain', 'topic', 'subject', 'field of study', 'specialisation', 'specialization', 'track', 'program', 'programme'],
  externalId: ['id', 'roll no', 'roll number', 'register number', 'reg no', 'registration number', 'student id', 'student id number', 'external id', 'reg number', 'roll'],
};

/** Looser rules, for headers like "Name of the Participant" or "College Name (Full)". Order matters. */
const KEYWORDS: [SheetColumn, RegExp][] = [
  ['email', /e-?\s?mail/],
  ['phone', /phone|mobile|whatsapp|contact/],
  ['department', /department|dept|branch|stream/],
  ['grade', /\bgrade\b/],
  ['issuedOn', /issu/],
  ['institution', /college|university|institut/],
  ['endDate', /\bend\b|\bto\b|till|until/],
  ['startDate', /date|attend/],
  ['kind', /type/],
  ['field', /field|domain|topic|track|speciali/],
  ['externalId', /\bid\b|roll|reg/],
  ['name', /name|participant|student/],
];

/** "Student Name *" -> "student name", "University / College Name" -> "university/college name". */
export function normaliseHeader(header: string): string {
  return header
    .toLowerCase()
    .replace(/[*:()[\]._#]/g, ' ')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Which column holds what: exact names first, then keywords, each column used once. */
export function mapColumns(headers: string[]): Partial<Record<SheetColumn, number>> {
  const map: Partial<Record<SheetColumn, number>> = {};
  const used = new Set<number>();
  const normal = headers.map(normaliseHeader);
  for (const column of Object.keys(ALIASES) as SheetColumn[]) {
    const index = normal.findIndex((h, i) => !used.has(i) && ALIASES[column].includes(h));
    if (index >= 0) {
      map[column] = index;
      used.add(index);
    }
  }
  for (const [column, pattern] of KEYWORDS) {
    if (map[column] !== undefined) continue;
    const index = normal.findIndex((h, i) => h !== '' && !used.has(i) && pattern.test(h));
    if (index >= 0) {
      map[column] = index;
      used.add(index);
    }
  }
  return map;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function day(year: number, month: number, date: number): string | null {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || date < 1 || date > 31) return null;
  const value = `${year}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value) ? value : null;
}

/**
 * A sheet date as 'YYYY-MM-DD', or null. Excel date cells arrive as
 * 2026-08-10; typed dates are read day first (10-08-2026, 10/8/26,
 * 10.08.2026, 10 Aug 2026), as in India. An Excel serial number works too.
 */
export function parseSheetDate(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(v);
  if (m) return day(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(v);
  if (m) return day(m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3,9})[\s,-]+(\d{4})$/i.exec(v);
  if (m) {
    const month = MONTHS.indexOf(m[2]!.slice(0, 3).toLowerCase());
    return month >= 0 ? day(Number(m[3]), month + 1, Number(m[1])) : null;
  }
  if (/^\d{5}(\.\d+)?$/.test(v)) {
    const serial = Math.floor(Number(v));
    const date = new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000);
    return day(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  }
  return null;
}

/** "Internship", "intern", "WEBINAR" -> the kind; anything else -> null. */
export function parseKind(raw: string): ActivityCertificateKind | null {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (v.startsWith('intern')) return 'internship';
  if (v.includes('workshop')) return 'workshop';
  if (v.includes('webinar') || v.includes('web inar')) return 'webinar';
  if (v.includes('seminar')) return 'seminar';
  return null;
}

const tidy = (value: string | undefined, max: number) => {
  const text = (value ?? '').replace(/\s+/g, ' ').trim();
  return text === '' ? null : text.slice(0, max);
};

export interface SheetDefaults {
  kind: ActivityCertificateKind;
  field: string | null;
  /** Used where a row has no issue date. */
  issuedOn: string;
  /** The institute's today: nothing may be dated after it. */
  today: string;
}

export interface ParsedRow {
  rowNumber: number;
  recipientName: string;
  institution: string | null;
  department: string | null;
  kind: ActivityCertificateKind;
  field: string | null;
  startDate: string;
  endDate: string | null;
  issuedOn: string;
  grade: string | null;
  email: string | null;
  phone: string | null;
  externalId: string | null;
  notes: string[];
}

export interface ParsedSheet {
  totalRows: number;
  rows: ParsedRow[];
  skipped: { rowNumber: number; reason: string }[];
  /** Header text -> what it was read as. */
  columns: Record<string, string>;
}

/** Rows of a table (header row first) into certificates to issue, and the rows that cannot be. */
export function parseActivitySheet(headers: string[], rows: string[][], defaults: SheetDefaults): ParsedSheet {
  const map = mapColumns(headers);
  if (map.name === undefined) {
    throw ApiError.badRequest('No student name column found. The first row should hold the column names, for example "Student Name".');
  }
  if (map.startDate === undefined) {
    throw ApiError.badRequest('No date column found. Add an "Attend Date" column (the day of the webinar, or the internship start).');
  }
  if (rows.length > ACTIVITY_SHEET_MAX_ROWS) {
    throw ApiError.badRequest(`The sheet has ${rows.length} rows; one sheet can issue at most ${ACTIVITY_SHEET_MAX_ROWS}. Split it into smaller sheets.`);
  }

  const columns: Record<string, string> = {};
  for (const [column, index] of Object.entries(map) as [SheetColumn, number][]) columns[headers[index] ?? `Column ${index + 1}`] = COLUMN_LABELS[column];

  const cell = (row: string[], column: SheetColumn) => (map[column] === undefined ? '' : (row[map[column]!] ?? ''));
  const parsed: ParsedRow[] = [];
  const skipped: ParsedSheet['skipped'] = [];

  rows.forEach((row, index) => {
    const rowNumber = index + 2; // the header is row 1
    const skip = (reason: string) => skipped.push({ rowNumber, reason });
    const notes: string[] = [];

    const recipientName = tidy(cell(row, 'name'), 200);
    if (!recipientName) return skip('No name');
    if (recipientName.length > 160) return skip('Name is longer than 160 characters');

    const startRaw = cell(row, 'startDate').trim();
    if (!startRaw) return skip('No attended date');
    const startDate = parseSheetDate(startRaw);
    if (!startDate) return skip(`Attended date "${startRaw}" is not a date (use DD-MM-YYYY)`);
    if (startDate > defaults.today) return skip('Attended date is in the future');

    const endRaw = cell(row, 'endDate').trim();
    let endDate: string | null = null;
    if (endRaw) {
      endDate = parseSheetDate(endRaw);
      if (!endDate) return skip(`End date "${endRaw}" is not a date (use DD-MM-YYYY)`);
      if (endDate < startDate) return skip('End date is before the attended date');
      if (endDate > defaults.today) return skip('End date is in the future');
      if (endDate === startDate) endDate = null;
    }

    const issuedRaw = cell(row, 'issuedOn').trim();
    let issuedOn = defaults.issuedOn;
    if (issuedRaw) {
      const value = parseSheetDate(issuedRaw);
      if (!value) return skip(`Issue date "${issuedRaw}" is not a date (use DD-MM-YYYY)`);
      issuedOn = value;
    }
    if (issuedOn > defaults.today) return skip('Issue date is in the future');
    if (issuedOn < (endDate ?? startDate)) return skip(endDate ? 'Issue date is before the end date' : 'Issue date is before the attended date');

    const kindRaw = cell(row, 'kind').trim();
    let kind = defaults.kind;
    if (kindRaw) {
      const value = parseKind(kindRaw);
      if (value) kind = value;
      else notes.push(`Type "${kindRaw}" not recognised: issued as ${ACTIVITY_CERTIFICATE_LABELS[defaults.kind]}`);
    }

    const emailRaw = cell(row, 'email').trim();
    let email: string | null = null;
    if (emailRaw) {
      const result = emailSchema.safeParse(emailRaw);
      if (result.success) email = result.data;
      else notes.push(`Email "${emailRaw}" is not valid: it will not be emailed`);
    }

    const phoneDigits = cell(row, 'phone').replace(/\D/g, '');
    parsed.push({
      rowNumber,
      recipientName,
      institution: tidy(cell(row, 'institution'), 200),
      department: tidy(cell(row, 'department'), 160),
      kind,
      field: tidy(cell(row, 'field'), 160) ?? defaults.field,
      startDate,
      endDate,
      issuedOn,
      grade: tidy(cell(row, 'grade'), 40),
      email,
      phone: phoneDigits.length >= 7 ? phoneDigits.slice(-15) : null,
      externalId: tidy(cell(row, 'externalId'), 60),
      notes,
    });
  });

  return { totalRows: rows.length, rows: parsed, skipped, columns };
}

/** Same person, same activity: name, college, type, field and dates, ignoring case and spacing. */
export function duplicateKey(row: { recipientName: string; institution: string | null; kind: string; field: string | null; startDate: string; endDate: string | null }): string {
  const n = (v: string | null) => (v ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  return [n(row.recipientName), n(row.institution), row.kind, n(row.field), row.startDate, row.endDate ?? ''].join('|');
}
