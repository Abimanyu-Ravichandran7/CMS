import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../server/utils/ApiError';
import { buildExportFile, buildMultiSheetTemplateWorkbook, buildTemplateWorkbook, parseCsv, readAllSheets, readTable, toCsv } from '../../server/services/tabular';
import { normaliseBatchTiming, normaliseDate, normaliseMoneyCell, normalisePaymentMethod, normalisePaymentType } from '../../server/modules/import/importNormalisers';
import { buildMonthlyReportTemplateSpec, detectMonthlySection, stripReportSummaryRows } from '../../server/modules/import/monthlyReportHelpers';
import { assembleLeadNotes, cleanImportedPhone, normaliseLeadSourceAlias } from '../../server/modules/import/importFields';

describe('tabular Excel & CSV helpers', () => {
  it('parses RFC 4180 CSV with UTF-8 BOM and quoted commas', () => {
    const rows = parseCsv('\uFEFFName,Notes\r\n"Asha, Verma","Wants ""weekend"" batch"\r\n');
    expect(rows).toEqual([
      ['Name', 'Notes'],
      ['Asha, Verma', 'Wants "weekend" batch'],
    ]);
  });

  it('auto-skips a single-cell banner row and reads selected sheet from Excel workbooks', async () => {
    const wb = new ExcelJS.Workbook();
    const s1 = wb.addWorksheet('Summary');
    s1.addRow(['Total', '10']);
    const s2 = wb.addWorksheet('Leads Data');
    s2.addRow(['QAROO INDIA ENQUIRIES REPORT 2026']);
    s2.addRow(['Student Name', 'Mob No', 'Year of Passing', 'Preferred Timing']);
    s2.addRow(['Karthik Raja', 9876543210, 2024, '9am - 10am']);
    const buf = Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer);

    const table = await readTable(buf, 'leads.xlsx', { sheetName: 'Leads Data' });
    expect(table.sheetName).toBe('Leads Data');
    expect(table.sheetNames).toEqual(['Summary', 'Leads Data']);
    expect(table.headerRow).toBe(2);
    expect(table.headers).toEqual(['Student Name', 'Mob No', 'Year of Passing', 'Preferred Timing']);
    expect(table.rows).toEqual([['Karthik Raja', '9876543210', '2024', '9am - 10am']]);
  });

  it('rejects legacy .xls files with a clear save-as-.xlsx validation issue', async () => {
    let caught: unknown;
    try {
      await readTable(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), 'old.xls');
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).fields?.[0]?.path).toBe('file');
    expect((caught as ApiError).fields?.[0]?.message).toMatch(/Save As -> Excel Workbook \(\.xlsx\)/);
  });

  it('builds Excel templates with data and Field Guide sheets and round-trips cleanly', async () => {
    const buffer = await buildTemplateWorkbook({
      sheetName: 'Courses',
      headers: ['Code', 'Name', 'Standard fee (Rs)'],
      example: ['DA-101', 'Data Analytics', '45000'],
      guide: [{ column: 'Code', required: true, example: 'DA-101', notes: 'Course code' }],
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Courses', 'Field Guide']);
    const table = await readTable(buffer, 'courses-template.xlsx');
    expect(table.headers).toEqual(['Code', 'Name', 'Standard fee (Rs)']);
    expect(table.rows).toEqual([['DA-101', 'Data Analytics', '45000']]);
  });

  it('neutralises formula triggers in CSV and Excel exports', async () => {
    const csv = toCsv(['Name'], [['=HYPERLINK("http://evil.com")']]);
    expect(csv).toContain('"\'=HYPERLINK(""http://evil.com"")"');

    const xlsx = await buildExportFile({
      format: 'xlsx',
      sheetName: 'Students',
      fileBase: 'students',
      stamp: '2026-11-30',
      headers: ['Name', 'Outstanding (Rs)'],
      rows: [['+SUM(A1)', 15000]],
    });
    const table = await readTable(xlsx.buffer, xlsx.fileName);
    expect(table.rows[0]).toEqual(["'+SUM(A1)", '15000']);
  });
});

describe('import field normalisers', () => {
  it('normalises Indian dates and date-timestamps to YYYY-MM-DD', () => {
    expect(normaliseDate('12/10/2026')).toBe('2026-10-12');
    expect(normaliseDate('5-4-25 14:30')).toBe('2025-04-05');
    expect(normaliseDate('2026-11-30T09:15:00Z')).toBe('2026-11-30');
  });

  it('maps informal batch timings to the exact CRM 11-slot schedule', () => {
    expect(normaliseBatchTiming('9-10')).toBe('9 AM – 10 AM');
    expect(normaliseBatchTiming('10am - 11am')).toBe('10 AM – 11 AM');
    expect(normaliseBatchTiming('14:00-15:00')).toBe('2 PM – 3 PM');
    expect(normaliseBatchTiming('7 PM – 8 PM')).toBe('7 PM – 8 PM');
    expect(normaliseBatchTiming('midnight')).toBeUndefined();
  });

  it('parses Indian currency strings to minor units', () => {
    expect(normaliseMoneyCell('₹ 1,25,000.50', 'Fee')).toEqual({ minor: 12500050 });
    expect(normaliseMoneyCell('Rs. 45000', 'Fee')).toEqual({ minor: 4500000 });
    expect(normaliseMoneyCell('abc', 'Fee').error).toBeTruthy();
  });

  it('normalises payment methods and payment types cleanly', () => {
    expect(normalisePaymentMethod('gpay')).toBe('upi');
    expect(normalisePaymentMethod('Debit Card')).toBe('debit_card');
    expect(normalisePaymentMethod('Card')).toBe('debit_card');
    expect(normalisePaymentType('Admission fee')).toBe('admission_fee');
    expect(normalisePaymentType('emi')).toBe('instalment');
  });
});

describe('monthly report workbook parser & classifier', () => {
  it('reads QAROO report sheets with 5-row preambles and strips trailing Total rows', async () => {
    const wb = new ExcelJS.Workbook();
    const summary = wb.addWorksheet('Summary');
    summary.addRow(['Qaroo India Pvt Ltd']);
    summary.addRow(['Summary']);
    summary.addRow(['Metric', 'This period']);
    summary.addRow(['Total collections', '100000']);

    const payments = wb.addWorksheet('Payments');
    payments.addRow(['Qaroo India Pvt Ltd']);
    payments.addRow(['Receipts and refunds in the period']);
    payments.addRow(['This month: 01 Nov 2026 - 30 Nov 2026']);
    payments.addRow(['Generated 2026-11-30']);
    payments.addRow(['Showing the first 100 rows.']);
    payments.addRow(['Receipt no.', 'Date', 'Student', 'Admission no.', 'Course', 'Type', 'For', 'Method', 'Amount']);
    payments.addRow(['RCT-2026-00010', new Date(Date.UTC(2026, 10, 5)), 'Asha Verma', 'ADM-2026-00010', 'Data Analytics', 'Receipt', 'Admission fee', 'UPI', 15000]);
    payments.addRow(['Total', null, null, null, null, null, null, null, { formula: 'SUM(I7:I7)', result: 15000 }]);

    const buf = Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer);
    const tables = await readAllSheets(buf, 'monthly-report.xlsx');
    expect(tables.map((t) => t.sheetName)).toEqual(['Summary', 'Payments']);

    expect(detectMonthlySection('Summary', tables[0]!.headers)).toBeNull();
    const paymentsTable = tables[1]!;
    expect(detectMonthlySection(paymentsTable.sheetName, paymentsTable.headers)).toBe('payments');
    expect(paymentsTable.headers).toEqual(['Receipt no.', 'Date', 'Student', 'Admission no.', 'Course', 'Type', 'For', 'Method', 'Amount']);

    const stripped = stripReportSummaryRows(paymentsTable.rows);
    expect(stripped.skipped).toBe(1);
    expect(stripped.rows).toHaveLength(1);
    expect(stripped.rows[0]![0]).toBe('RCT-2026-00010');
    expect(stripped.rows[0]![1]).toBe('2026-11-05');
    expect(stripped.rows[0]![8]).toBe('15000');
  });

  it('builds a multi-sheet Monthly Report template workbook that round-trips cleanly', async () => {
    const spec = buildMonthlyReportTemplateSpec();
    const buffer = await buildMultiSheetTemplateWorkbook(spec);
    const tables = await readAllSheets(buffer, 'monthly-report-import-template.xlsx');
    expect(tables.map((t) => t.sheetName)).toEqual(['Enquiries', 'Admissions', 'Payments', 'Expenses', 'Field Guide']);
    expect(tables.map((t) => detectMonthlySection(t.sheetName, t.headers))).toEqual(['leads', 'admissions', 'payments', 'expenses', null]);
  });

  it('infers Monthly Report sections by column headers when sheet name is generic or CSV', () => {
    expect(detectMonthlySection(null, ['Expense date', 'Category', 'Description', 'Amount'])).toBe('expenses');
    expect(detectMonthlySection('Sheet1', ['Receipt no.', 'Admission no.', 'Amount', 'Method'])).toBe('payments');
    expect(detectMonthlySection('Sheet1', ['Student name', 'Phone', 'Course', 'Admission date'])).toBe('admissions');
    expect(detectMonthlySection('Sheet1', ['Name', 'Phone', 'Source'])).toBe('leads');
  });

  it('normalises Indeed 12-column candidate CSV cells cleanly without losing metadata', () => {
    expect(cleanImportedPhone("'+91 90808 01346")).toBe('+91 90808 01346');
    expect(cleanImportedPhone('  9876543210  ')).toBe('9876543210');

    expect(normaliseLeadSourceAlias('Indeed')).toEqual({
      lookupName: 'Indeed',
      isIndeedChannel: true,
    });
    const sponsored = normaliseLeadSourceAlias('Sponsored Job Link', true);
    expect(sponsored).toEqual({
      lookupName: 'Indeed',
      subChannelNote: 'Source channel: Sponsored Job Link',
      isIndeedChannel: true,
    });

    const notes = assembleLeadNotes(
      {
        portalStatus: 'Awaiting Review',
        candidateLocation: 'Chennai, Tamil Nadu',
        jobLocation: 'Coimbatore, Tamil Nadu',
        education: 'B.E. CSE',
        relevantExperience: '1 year',
        interestLevel: 'High',
      },
      sponsored.subChannelNote,
    );
    expect(notes).toContain('Portal status: Awaiting Review');
    expect(notes).toContain('Candidate location: Chennai, Tamil Nadu');
    expect(notes).toContain('Job location: Coimbatore, Tamil Nadu');
    expect(notes).toContain('Education: B.E. CSE');
    expect(notes).toContain('Relevant experience: 1 year');
    expect(notes).toContain('Interest level: High');
    expect(notes).toContain('Source channel: Sponsored Job Link');
  });
});
