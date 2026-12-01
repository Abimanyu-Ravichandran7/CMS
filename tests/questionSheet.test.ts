import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { parseQuestionSheet, questionTemplateWorkbook } from '../src/server/modules/recruitment/questionSheet';

async function xlsxFromRows(rows: (string | number)[][], extraSheet?: { name: string; rows: (string | number)[][] }): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Questions');
  for (const row of rows) ws.addRow(row);
  if (extraSheet) {
    const ws2 = wb.addWorksheet(extraSheet.name);
    for (const row of extraSheet.rows) ws2.addRow(row);
  }
  return Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer);
}

describe('questionSheet Excel & CSV parser', () => {
  it('generates an Excel template that round-trips cleanly through parseQuestionSheet', async () => {
    const buf = await questionTemplateWorkbook();
    const res = await parseQuestionSheet({ buffer: buf, originalname: 'assessment-questions-template.xlsx' });

    expect(res.sheetNames).toEqual(['Questions', 'Field Guide']);
    expect(res.sheetName).toBe('Questions');
    expect(res.skipped).toEqual([]);
    expect(res.questions).toHaveLength(1);
    expect(res.questions[0]).toMatchObject({
      marks: 1,
      options: [
        { text: 'GET', isCorrect: false },
        { text: 'PUT', isCorrect: true },
        { text: 'HEAD', isCorrect: false },
        { text: 'TRACE', isCorrect: false },
      ],
    });
  });

  it('supports letters (A-H), numbers (1-8), exact option text, default marks, and reports invalid rows cleanly', async () => {
    const buf = await xlsxFromRows(
      [
        ['Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct Answer', 'Marks'],
        ['What is 2 + 2?', '3', '4', '5', '6', 'B', 2],
        ['Largest planet?', 'Mars', 'Venus', 'Jupiter', '', '3', ''],
        ['Capital of Tamil Nadu?', 'Madurai', 'Chennai', 'Coimbatore', '', 'Chennai', 5],
        ['Broken row without answer', 'Opt 1', 'Opt 2', '', '', '', 1],
        ['Bad marks row', 'Opt 1', 'Opt 2', '', '', 'A', 'zero'],
      ],
      {
        name: 'Python Set',
        rows: [
          ['Prompt', 'Option 1', 'Option 2', 'Answer'],
          ['Immutable sequence in Python?', 'list', 'tuple', 'Option 2'],
        ],
      },
    );

    const primary = await parseQuestionSheet({ buffer: buf, originalname: 'bank.xlsx' });
    expect(primary.questions).toHaveLength(3);
    expect(primary.questions[0]).toMatchObject({ text: 'What is 2 + 2?', marks: 2 });
    expect(primary.questions[0]!.options.find((o) => o.isCorrect)?.text).toBe('4');
    expect(primary.questions[1]).toMatchObject({ text: 'Largest planet?', marks: 1 });
    expect(primary.questions[1]!.options.find((o) => o.isCorrect)?.text).toBe('Jupiter');
    expect(primary.questions[2]).toMatchObject({ text: 'Capital of Tamil Nadu?', marks: 5 });
    expect(primary.questions[2]!.options.find((o) => o.isCorrect)?.text).toBe('Chennai');

    expect(primary.skipped).toHaveLength(2);
    expect(primary.skipped[0]!.reason).toContain('Correct Answer is blank');
    expect(primary.skipped[1]!.reason).toContain('Marks');

    const secondary = await parseQuestionSheet({ buffer: buf, originalname: 'bank.xlsx' }, 'Python Set');
    expect(secondary.sheetName).toBe('Python Set');
    expect(secondary.questions).toHaveLength(1);
    expect(secondary.questions[0]!.options.find((o) => o.isCorrect)?.text).toBe('tuple');
  });

  it('parses CSV question files', async () => {
    const csv = [
      'Question,Option A,Option B,Correct Answer,Marks',
      '"Is React a UI library?",Yes,No,A,2',
    ].join('\r\n');
    const res = await parseQuestionSheet({ buffer: Buffer.from(csv, 'utf8'), originalname: 'questions.csv' });
    expect(res.skipped).toEqual([]);
    expect(res.questions).toHaveLength(1);
    expect(res.questions[0]).toMatchObject({
      text: 'Is React a UI library?',
      marks: 2,
      options: [
        { text: 'Yes', isCorrect: true },
        { text: 'No', isCorrect: false },
      ],
    });
  });
});
