/**
 * Pure Monthly Report sheet classification, summary-row stripping, field
 * definitions, and template definitions (no DB imports so tests can run anywhere).
 */

import type { MonthlyReportSectionId } from '@ims/shared';
import type { TemplateFieldGuide, TemplateSheetSpec } from '../../services/tabular';
import type { FieldDef } from './importFields';

export const PAYMENT_FIELDS: FieldDef[] = [
  { key: 'receiptNumber', label: 'Receipt no.', aliases: ['receiptno', 'receiptnumber', 'receipt'] },
  { key: 'paymentDate', label: 'Payment date', aliases: ['paymentdate', 'date', 'paidon', 'receiptdate'] },
  { key: 'admissionNumber', label: 'Admission no.', aliases: ['admissionno', 'admissionnumber', 'admno'] },
  { key: 'studentName', label: 'Student name', aliases: ['student', 'studentname', 'name', 'fullname', 'learnername'] },
  { key: 'phone', label: 'Phone', aliases: ['phone', 'mobile', 'phonenumber', 'mobileno', 'contact', 'contactno'] },
  { key: 'course', label: 'Course', aliases: ['course', 'coursename', 'coursecode', 'program', 'programme'] },
  { key: 'direction', label: 'Type', aliases: ['type', 'direction', 'entrytype'] },
  { key: 'paymentType', label: 'Payment type', aliases: ['for', 'paymenttype', 'purpose', 'feehead'] },
  { key: 'method', label: 'Method', aliases: ['method', 'paymentmethod', 'mode', 'paidby', 'paymentmode'] },
  { key: 'amount', label: 'Amount (Rs)', required: true, aliases: ['amount', 'amountrs', 'paidamount', 'received', 'rs', 'inr'] },
  { key: 'referenceNumber', label: 'Reference number', aliases: ['reference', 'referencenumber', 'refno', 'utr', 'chequeno', 'transactionid'] },
  { key: 'notes', label: 'Notes', aliases: ['notes', 'note', 'remarks', 'comments'] },
];

const READONLY_REPORT_SHEETS = new Set([
  'summary',
  'trend',
  'lead sources',
  'courses',
  'counsellors',
  'placement',
  'receivables ageing',
  'payment methods',
  'expense categories',
  'field guide',
]);

const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

export function detectMonthlySection(sheetName: string | null, headers: string[]): MonthlyReportSectionId | null {
  const cleanSheet = (sheetName ?? '').trim().toLowerCase();
  if (cleanSheet && READONLY_REPORT_SHEETS.has(cleanSheet)) return null;

  if (['admissions', 'admission', 'enrolments', 'enrolment', 'enrollments', 'enrollment'].includes(cleanSheet)) {
    return 'admissions';
  }
  if (['payments', 'payment', 'receipts', 'receipt', 'collections', 'collection'].includes(cleanSheet)) {
    return 'payments';
  }
  if (['enquiries', 'enquiry', 'leads', 'lead'].includes(cleanSheet)) {
    return 'leads';
  }
  if (['expenses', 'expense', 'spends', 'spend'].includes(cleanSheet)) {
    return 'expenses';
  }

  const headerKeys = new Set(headers.map(norm));
  if (headerKeys.has('receiptno') || headerKeys.has('receiptnumber') || (headerKeys.has('admissionno') && headerKeys.has('amount'))) {
    return 'payments';
  }
  if ((headerKeys.has('category') || headerKeys.has('expensecategory')) && (headerKeys.has('description') || headerKeys.has('particulars')) && headerKeys.has('amount')) {
    return 'expenses';
  }
  if ((headerKeys.has('admissionno') || headerKeys.has('agreedfee') || headerKeys.has('listfee') || headerKeys.has('admissiondate')) && (headerKeys.has('student') || headerKeys.has('studentname'))) {
    return 'admissions';
  }
  if ((headerKeys.has('name') || headerKeys.has('fullname') || headerKeys.has('studentname')) && (headerKeys.has('phone') || headerKeys.has('mobile') || headerKeys.has('phonenumber'))) {
    return 'leads';
  }
  return null;
}

export function stripReportSummaryRows(rows: string[][]): { rows: string[][]; skipped: number } {
  let skipped = 0;
  const kept = rows.filter((cells, index) => {
    const first = (cells[0] ?? '').trim().toLowerCase();
    if (!first) return true;
    const isTotalLabel = first === 'total' || first === 'grand total';
    const isTrailingTruncatedNote = first.startsWith('showing the first ');
    if (isTrailingTruncatedNote) {
      skipped += 1;
      return false;
    }
    if (!isTotalLabel) return true;
    const rest = cells.slice(1).map((c) => c.trim()).filter(Boolean);
    const allNumericOrEmpty = rest.every((val) => /^[-+]?[\d,.\s₹$rsinr]+$/i.test(val));
    if (index === rows.length - 1 || allNumericOrEmpty) {
      skipped += 1;
      return false;
    }
    return true;
  });
  return { rows: kept, skipped };
}

export function buildMonthlyReportTemplateSpec(): {
  sheets: TemplateSheetSpec[];
  guide: (TemplateFieldGuide & { sheet: string })[];
} {
  const sheets: TemplateSheetSpec[] = [
    {
      sheetName: 'Enquiries',
      headers: ['Name', 'Phone', 'Email', 'Enquiry date', 'Source', 'Course', 'Year of passing', 'Batch timing', 'Counsellor', 'Follow-up date', 'Priority', 'Notes'],
      example: ['Asha Verma', '98765 43210', 'asha@example.com', '01/11/2026', 'Website', 'Data Analytics', '2025', '10 AM – 11 AM', '', '05/11/2026', 'high', 'Interested in weekend/morning'],
    },
    {
      sheetName: 'Admissions',
      headers: ['Admission no.', 'Student name', 'Phone', 'Email', 'Course', 'Admission date', 'List / course fee (Rs)', 'Discount (Rs)', 'Fee plan type', 'Admission fee required (Rs)', 'Instalment count', 'First instalment due date', 'Counsellor', 'Notes'],
      example: ['ADM-NOV-01', 'Rohan Nair', '98765 11223', 'rohan@example.com', 'Data Analytics', '03/11/2026', '45000', '2000', 'admission_plus_monthly', '10000', '3', '03/12/2026', '', 'November batch'],
    },
    {
      sheetName: 'Payments',
      headers: ['Receipt no.', 'Payment date', 'Admission no.', 'Student name', 'Phone', 'Course', 'Payment type', 'Method', 'Amount (Rs)', 'Reference number', 'Notes'],
      example: ['RCT-NOV-01', '03/11/2026', 'ADM-NOV-01', 'Rohan Nair', '98765 11223', 'Data Analytics', 'admission_fee', 'upi', '10000', 'UPI-4311998821', 'Booking payment'],
    },
    {
      sheetName: 'Expenses',
      headers: ['Expense date', 'Category', 'Description', 'Amount (Rs)', 'Paid by', 'Payee / vendor', 'Reference'],
      example: ['10/11/2026', 'Rent & Utilities', 'November classroom electricity bill', '8450', 'bank_transfer', 'TANGEDCO', 'UTR-20261110-12'],
    },
  ];

  const guide: (TemplateFieldGuide & { sheet: string })[] = [
    { sheet: 'Enquiries', column: 'Name / Phone / Source', required: true, example: 'Asha Verma / 98765 43210 / Website', notes: 'Core enquiry details. Source can also be picked as a fallback default on upload.' },
    { sheet: 'Admissions', column: 'Admission no.', required: false, example: 'ADM-NOV-01', notes: 'Optional spreadsheet reference used to link Payments in this workbook; existing ADM numbers flag duplicates.' },
    { sheet: 'Admissions', column: 'Student name / Phone / Course', required: true, example: 'Rohan Nair / 98765 11223 / Data Analytics', notes: 'Matches an existing student by phone/code or creates one.' },
    { sheet: 'Admissions', column: 'Fee plan & amounts', required: false, example: '45000 / 2000 / admission_plus_monthly', notes: 'Amounts in rupees. Plans: full_payment, admission_plus_monthly, internal_financing, external_financing.' },
    { sheet: 'Payments', column: 'Admission no. or Phone', required: true, example: 'ADM-NOV-01', notes: 'Matches an existing CRM admission or an admission on the Admissions tab of the same workbook.' },
    { sheet: 'Payments', column: 'Amount (Rs) / Method', required: true, example: '10000 / upi', notes: 'Positive receipt amount in rupees. Methods: cash, upi, bank_transfer, debit_card, credit_card, cheque.' },
    { sheet: 'Payments', column: 'Reference number', required: false, example: 'UTR-...', notes: 'Required when Method is bank_transfer or cheque.' },
    { sheet: 'Expenses', column: 'Category / Description / Amount (Rs)', required: true, example: 'Rent & Utilities / Electricity / 8450', notes: 'Category must exist in Settings (or choose a default on upload).' },
  ];

  return { sheets, guide };
}
