import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../server/utils/ApiError';
import { buildExportFile, buildTemplateWorkbook, parseCsv, readTable, toCsv } from '../../server/services/tabular';
import { normaliseBatchTiming, normaliseDate, normaliseMoneyCell } from '../../server/modules/import/importNormalisers';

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
});
