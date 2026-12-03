/**
 * Reading and writing tabular files (.csv and .xlsx) for bulk import and list exports.
 */

import ExcelJS from 'exceljs';
import { ApiError } from '../utils/ApiError';
import { sanitizeCell } from '../modules/reports/render/excel';

export interface Table {
  headers: string[];
  rows: string[][];
  sheetName: string | null;
  sheetNames: string[];
  /** 1-based spreadsheet row where headers were detected. */
  headerRow: number;
}

export interface ReadTableOptions {
  sheetName?: string;
}

/** RFC 4180 CSV: quoted fields, doubled quotes, CRLF or LF, optional BOM. */
export function parseCsv(text: string): string[][] {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]!;
    if (quoted) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === '') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    // Excel dates are stored as UTC midnight for a calendar day.
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'object') {
    if ('richText' in value) return value.richText.map((r) => r.text).join('');
    if ('text' in value && typeof value.text === 'string') return value.text;
    if ('result' in value) return cellText(value.result as ExcelJS.CellValue);
    if ('error' in value) return '';
  }
  return String(value);
}

/** Legacy Excel 97-2003 OLE2 binary magic bytes: D0 CF 11 E0 A1 B1 1A E1. */
function isLegacyXls(buffer: Buffer, fileName: string): boolean {
  if (fileName.toLowerCase().endsWith('.xls')) return true;
  return (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0
  );
}

/** Skip top banner/title/note lines (single filled cell) when a clean multi-column header appears near the top. */
function detectHeaderIndex(rawRows: { rowNumber: number; cells: string[] }[]): number {
  if (rawRows.length <= 1) return 0;
  const nonEmptyCount = (cells: string[]) => cells.filter((c) => c.trim() !== '').length;
  if (nonEmptyCount(rawRows[0]!.cells) >= 2) return 0;
  const candidate = rawRows.slice(1, 12).findIndex((r) => nonEmptyCount(r.cells) >= 2);
  return candidate >= 0 ? candidate + 1 : 0;
}

export async function readXlsx(buffer: Buffer, sheetName?: string): Promise<string[][]> {
  const table = await readXlsxTable(buffer, sheetName);
  return table.headers.length ? [table.headers, ...table.rows] : [];
}

function extractWorksheetTable(ws: ExcelJS.Worksheet, sheetNames: string[]): Table {
  const width = Math.max(ws.columnCount, ws.actualColumnCount);
  const rawRows: { rowNumber: number; cells: string[] }[] = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const cells: string[] = [];
    for (let c = 1; c <= width; c += 1) cells.push(cellText(row.getCell(c).value).trim());
    if (cells.some((v) => v !== '')) rawRows.push({ rowNumber, cells });
  });
  if (rawRows.length === 0) return { headers: [], rows: [], sheetName: ws.name, sheetNames, headerRow: 1 };

  const headerIdx = detectHeaderIndex(rawRows);
  const headerEntry = rawRows[headerIdx]!;
  // Trim trailing empty columns that came from formatting past the used table.
  let usedWidth = headerEntry.cells.length;
  while (usedWidth > 0 && headerEntry.cells[usedWidth - 1]!.trim() === '') {
    const anyValueInCol = rawRows.slice(headerIdx + 1).some((r) => (r.cells[usedWidth - 1] ?? '').trim() !== '');
    if (anyValueInCol) break;
    usedWidth -= 1;
  }
  const headers = headerEntry.cells.slice(0, usedWidth).map((h, i) => h.trim() || `Column ${i + 1}`);
  const rows = rawRows.slice(headerIdx + 1).map((r) => r.cells.slice(0, usedWidth));
  return { headers, rows, sheetName: ws.name, sheetNames, headerRow: headerEntry.rowNumber };
}

async function readXlsxTable(buffer: Buffer, requestedSheet?: string): Promise<Table> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheetNames = wb.worksheets.map((s) => s.name);
  const ws =
    (requestedSheet ? wb.getWorksheet(requestedSheet) : undefined) ??
    wb.worksheets.find((s) => s.rowCount > 0) ??
    wb.worksheets[0];
  if (!ws) return { headers: [], rows: [], sheetName: null, sheetNames, headerRow: 1 };
  return extractWorksheetTable(ws, sheetNames);
}

export async function readAllSheets(buffer: Buffer, fileName: string): Promise<Table[]> {
  if (isLegacyXls(buffer, fileName)) {
    throw ApiError.validation([
      {
        path: 'file',
        message: 'Legacy .xls files (Excel 97-2003) are not supported directly. Open it in Excel and click Save As -> Excel Workbook (.xlsx) or CSV (.csv), then upload again.',
      },
    ]);
  }
  if (fileName.toLowerCase().endsWith('.xlsx')) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheetNames = wb.worksheets.map((s) => s.name);
    return wb.worksheets
      .map((ws) => extractWorksheetTable(ws, sheetNames))
      .filter((t) => t.headers.length > 0 && t.rows.length > 0);
  }
  const csvTable = await readTable(buffer, fileName);
  return csvTable.headers.length > 0 && csvTable.rows.length > 0 ? [csvTable] : [];
}

export async function readTable(buffer: Buffer, fileName: string, options: ReadTableOptions = {}): Promise<Table> {
  if (isLegacyXls(buffer, fileName)) {
    throw ApiError.validation([
      {
        path: 'file',
        message: 'Legacy .xls files (Excel 97-2003) are not supported directly. Open it in Excel and click Save As -> Excel Workbook (.xlsx) or CSV (.csv), then upload again.',
      },
    ]);
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.xlsx')) return await readXlsxTable(buffer, options.sheetName);

  const raw = parseCsv(buffer.toString('utf8'));
  const rawRows = raw.map((cells, i) => ({ rowNumber: i + 1, cells }));
  if (rawRows.length === 0) return { headers: [], rows: [], sheetName: null, sheetNames: [], headerRow: 1 };
  const headerIdx = detectHeaderIndex(rawRows);
  const headers = rawRows[headerIdx]!.cells.map((h, i) => h.trim() || `Column ${i + 1}`);
  return {
    headers,
    rows: rawRows.slice(headerIdx + 1).map((r) => r.cells),
    sheetName: null,
    sheetNames: [],
    headerRow: rawRows[headerIdx]!.rowNumber,
  };
}

/** CSV with every field quoted and formula triggers neutralised. */
export function toCsv(headers: string[], rows: (string | number | boolean | null | undefined)[][]): string {
  const quote = (v: string | number | boolean | null | undefined) => {
    const text = v === null || v === undefined ? '' : typeof v === 'string' ? sanitizeCell(v) : String(v);
    return `"${text.replace(/"/g, '""')}"`;
  };
  // BOM so Excel opens UTF-8 (₹, names in Indian scripts) correctly.
  return `\uFEFF${[headers.map(quote).join(','), ...rows.map((r) => r.map(quote).join(','))].join('\r\n')}\r\n`;
}

export interface TabularExportOptions {
  format: 'xlsx' | 'csv';
  sheetName: string;
  fileBase: string;
  stamp: string;
  headers: string[];
  rows: (string | number | boolean | null | undefined)[][];
  totalRows?: number;
  entityLabel?: string;
}

export async function buildExportFile(options: TabularExportOptions): Promise<{ buffer: Buffer; fileName: string; mimeType: string }> {
  const { format, sheetName, fileBase, stamp, headers, rows, totalRows, entityLabel = 'rows' } = options;
  if (format === 'csv') {
    return {
      buffer: Buffer.from(toCsv(headers, rows), 'utf8'),
      fileName: `${fileBase}-${stamp}.csv`,
      mimeType: 'text/csv; charset=utf-8',
    };
  }
  const wb = new ExcelJS.Workbook();
  wb.creator = 'QAROO CRM';
  const ws = wb.addWorksheet(sheetName);
  const headerRow = ws.addRow(headers);
  headerRow.font = { bold: true, color: { argb: 'FF0F172A' } };
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF6' } };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FF94A3B8' } } };
  });

  const widths = headers.map((h) => Math.max(h.length + 3, 12));
  for (const row of rows) {
    const cleaned = row.map((v, i) => {
      const str = v === null || v === undefined ? '' : String(v);
      widths[i] = Math.min(42, Math.max(widths[i] ?? 12, str.length + 2));
      return typeof v === 'string' ? sanitizeCell(v) : v ?? '';
    });
    ws.addRow(cleaned);
  }
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.columns.forEach((col, i) => {
    col.width = widths[i] ?? 16;
  });
  if (rows.length) {
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: headers.length } };
  }
  if (totalRows !== undefined && totalRows > rows.length) {
    const noteRow = ws.addRow([`Showing ${rows.length} of ${totalRows} ${entityLabel}. Narrow your search or date filters to export the rest.`]);
    noteRow.font = { italic: true, color: { argb: 'FF92400E' } };
  }
  const buffer = Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer);
  return {
    buffer,
    fileName: `${fileBase}-${stamp}.xlsx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
}

export interface TemplateFieldGuide {
  column: string;
  required: boolean;
  example: string;
  notes: string;
}

export interface TemplateSheetSpec {
  sheetName: string;
  headers: string[];
  example: string[];
}

function addStyledTemplateSheet(wb: ExcelJS.Workbook, spec: TemplateSheetSpec) {
  const ws = wb.addWorksheet(spec.sheetName);
  const headerRow = ws.addRow(spec.headers);
  headerRow.font = { bold: true, color: { argb: 'FF0F172A' } };
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF6' } };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FF94A3B8' } } };
  });
  ws.addRow(spec.example.map((v) => sanitizeCell(v)));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.columns.forEach((col, i) => {
    const len = Math.max(spec.headers[i]?.length ?? 10, spec.example[i]?.length ?? 10);
    col.width = Math.min(36, Math.max(14, len + 4));
  });
}

function addFieldGuideSheet(wb: ExcelJS.Workbook, guide: (TemplateFieldGuide & { sheet?: string })[]) {
  const includeSheetCol = guide.some((g) => Boolean(g.sheet));
  const guideSheet = wb.addWorksheet('Field Guide');
  const headers = includeSheetCol
    ? ['Sheet', 'Column name', 'Required?', 'Example value', 'Instructions & accepted values']
    : ['Column name', 'Required?', 'Example value', 'Instructions & accepted values'];
  const gHeader = guideSheet.addRow(headers);
  gHeader.font = { bold: true, color: { argb: 'FF0F172A' } };
  gHeader.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF6' } };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FF94A3B8' } } };
  });
  for (const item of guide) {
    const row = [
      ...(includeSheetCol ? [item.sheet ?? ''] : []),
      item.column,
      item.required ? 'Required' : 'Optional',
      sanitizeCell(item.example),
      item.notes,
    ];
    guideSheet.addRow(row);
  }
  guideSheet.views = [{ state: 'frozen', ySplit: 1 }];
  if (includeSheetCol) {
    guideSheet.getColumn(1).width = 16;
    guideSheet.getColumn(2).width = 24;
    guideSheet.getColumn(3).width = 12;
    guideSheet.getColumn(4).width = 24;
    guideSheet.getColumn(5).width = 64;
  } else {
    guideSheet.getColumn(1).width = 24;
    guideSheet.getColumn(2).width = 12;
    guideSheet.getColumn(3).width = 24;
    guideSheet.getColumn(4).width = 64;
  }
}

export async function buildTemplateWorkbook(options: {
  sheetName: string;
  headers: string[];
  example: string[];
  guide: TemplateFieldGuide[];
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'QAROO CRM';
  addStyledTemplateSheet(wb, options);
  addFieldGuideSheet(wb, options.guide);
  return Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer);
}

export async function buildMultiSheetTemplateWorkbook(options: {
  sheets: TemplateSheetSpec[];
  guide: (TemplateFieldGuide & { sheet: string })[];
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'QAROO CRM';
  for (const sheet of options.sheets) {
    addStyledTemplateSheet(wb, sheet);
  }
  addFieldGuideSheet(wb, options.guide);
  return Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer);
}
