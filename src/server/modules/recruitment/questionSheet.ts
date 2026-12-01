import { ApiError } from '../../utils/ApiError';
import { buildTemplateWorkbook, readTable } from '../../services/tabular';

export interface ParsedQuestion {
  text: string;
  marks: number;
  options: { text: string; isCorrect: boolean }[];
}

export interface SkippedQuestionRow {
  row: number;
  reason: string;
}

export interface QuestionSheetResult {
  questions: ParsedQuestion[];
  skipped: SkippedQuestionRow[];
  totalRows: number;
  sheetName: string | null;
  sheetNames: string[];
}

const OPTION_SLOTS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;

const HEADER_ALIASES = {
  question: new Set(['question', 'questiontext', 'prompt', 'statement', 'q', 'questionprompt']),
  answer: new Set(['correctanswer', 'correctoption', 'correct', 'answer', 'ans', 'answerkey', 'key']),
  marks: new Set(['marks', 'mark', 'score', 'points', 'point', 'weight']),
};

function normHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function optionSlotForHeader(norm: string): number {
  for (let i = 0; i < OPTION_SLOTS.length; i += 1) {
    const letter = OPTION_SLOTS[i]!.toLowerCase();
    const num = String(i + 1);
    if (
      norm === letter ||
      norm === num ||
      norm === `option${letter}` ||
      norm === `opt${letter}` ||
      norm === `choice${letter}` ||
      norm === `option${num}` ||
      norm === `opt${num}` ||
      norm === `choice${num}`
    ) {
      return i;
    }
  }
  return -1;
}

function resolveCorrectSlotIndex(
  rawAnswer: string,
  slots: { slotIndex: number; text: string }[],
): number {
  const answer = rawAnswer.trim();
  if (!answer) return -1;

  // Allow formats like "A", "Option A", "Choice B", "a)", "B."
  const upper = answer.toUpperCase();
  const letterMatch = upper.match(/^(?:OPTION|OPT|CHOICE)?\s*([A-H])[.):\s]*$/);
  if (letterMatch) {
    const idx = OPTION_SLOTS.indexOf(letterMatch[1] as (typeof OPTION_SLOTS)[number]);
    const found = slots.findIndex((s) => s.slotIndex === idx && s.text.length > 0);
    if (found >= 0) return found;
  }

  // Allow formats like "1", "Option 2", "2)"
  const numMatch = upper.match(/^(?:OPTION|OPT|CHOICE)?\s*([1-8])[.):\s]*$/);
  if (numMatch) {
    const targetSlot = Number(numMatch[1]) - 1;
    const bySlot = slots.findIndex((s) => s.slotIndex === targetSlot && s.text.length > 0);
    if (bySlot >= 0) return bySlot;
    // If columns weren't labelled A..H contiguously, fall back to filled option ordinal (1-based)
    const filled = slots.filter((s) => s.text.length > 0);
    if (targetSlot >= 0 && targetSlot < filled.length) {
      return slots.indexOf(filled[targetSlot]!);
    }
  }

  // Exact option text match (case-insensitive)
  const lower = answer.toLowerCase();
  const byText = slots.findIndex((s) => s.text.toLowerCase() === lower && s.text.length > 0);
  return byText;
}

/**
 * Parse an uploaded `.xlsx` or `.csv` question sheet into validated MCQ items.
 */
export async function parseQuestionSheet(
  file: { buffer: Buffer; originalname: string } | undefined,
  sheetName?: string,
): Promise<QuestionSheetResult> {
  if (!file?.buffer || file.buffer.length === 0) {
    throw ApiError.badRequest('Upload an Excel (.xlsx) or CSV (.csv) question file.');
  }

  const table = await readTable(file.buffer, file.originalname || 'questions.xlsx', { sheetName });
  if (table.headers.length === 0 || table.rows.length === 0) {
    throw ApiError.badRequest('The uploaded file has no question rows.');
  }

  let questionCol = -1;
  let answerCol = -1;
  let marksCol = -1;
  const optionCols: number[] = Array(OPTION_SLOTS.length).fill(-1);

  table.headers.forEach((raw, colIdx) => {
    const n = normHeader(raw);
    if (questionCol < 0 && HEADER_ALIASES.question.has(n)) {
      questionCol = colIdx;
      return;
    }
    if (answerCol < 0 && HEADER_ALIASES.answer.has(n)) {
      answerCol = colIdx;
      return;
    }
    if (marksCol < 0 && HEADER_ALIASES.marks.has(n)) {
      marksCol = colIdx;
      return;
    }
    const optIdx = optionSlotForHeader(n);
    if (optIdx >= 0 && optionCols[optIdx] === -1) {
      optionCols[optIdx] = colIdx;
    }
  });

  if (questionCol < 0) {
    throw ApiError.badRequest('Missing "Question" column. Download the Excel template to see the expected column names.');
  }
  if (optionCols.filter((c) => c >= 0).length < 2) {
    throw ApiError.badRequest('Include at least two option columns (e.g. Option A and Option B).');
  }
  if (answerCol < 0) {
    throw ApiError.badRequest('Missing "Correct Answer" column (accepts A/B/C/D, 1/2/3/4, or exact option text).');
  }

  const questions: ParsedQuestion[] = [];
  const skipped: SkippedQuestionRow[] = [];

  for (let i = 0; i < table.rows.length; i += 1) {
    const row = table.rows[i]!;
    const rowNum = table.headerRow + 1 + i;
    const text = (row[questionCol] ?? '').trim();
    if (!text) {
      skipped.push({ row: rowNum, reason: 'Question prompt is empty' });
      continue;
    }
    if (text.length > 4_000) {
      skipped.push({ row: rowNum, reason: 'Question prompt exceeds 4,000 characters' });
      continue;
    }

    let marks = 1;
    if (marksCol >= 0) {
      const rawMarks = (row[marksCol] ?? '').trim();
      if (rawMarks !== '') {
        const parsed = Number(rawMarks);
        if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
          skipped.push({ row: rowNum, reason: `Marks "${rawMarks}" must be a whole number from 1 to 100` });
          continue;
        }
        marks = parsed;
      }
    }

    const slots = optionCols
      .map((colIdx, slotIndex) => ({
        slotIndex,
        text: colIdx >= 0 ? (row[colIdx] ?? '').trim() : '',
      }))
      .filter((s) => s.text.length > 0);

    if (slots.length < 2) {
      skipped.push({ row: rowNum, reason: 'Provide at least 2 non-empty options' });
      continue;
    }
    if (slots.some((s) => s.text.length > 500)) {
      skipped.push({ row: rowNum, reason: 'An option exceeds 500 characters' });
      continue;
    }

    const rawAnswer = (row[answerCol] ?? '').trim();
    const correctPos = resolveCorrectSlotIndex(rawAnswer, slots);
    if (correctPos < 0) {
      skipped.push({
        row: rowNum,
        reason: rawAnswer
          ? `Correct Answer "${rawAnswer}" does not match any non-empty option`
          : 'Correct Answer is blank',
      });
      continue;
    }

    if (questions.length >= 200) {
      skipped.push({ row: rowNum, reason: 'Maximum 200 questions allowed per assessment' });
      continue;
    }

    questions.push({
      text,
      marks,
      options: slots.map((s, idx) => ({ text: s.text, isCorrect: idx === correctPos })),
    });
  }

  return {
    questions,
    skipped,
    totalRows: table.rows.length,
    sheetName: table.sheetName,
    sheetNames: table.sheetNames,
  };
}

/** Ready-to-fill `.xlsx` template workbook with sample rows and a Field Guide tab. */
export async function questionTemplateWorkbook(): Promise<Buffer> {
  return await buildTemplateWorkbook({
    sheetName: 'Questions',
    headers: ['Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct Answer', 'Marks'],
    example: [
      'Which HTTP method is used to update an existing resource in REST?',
      'GET',
      'PUT',
      'HEAD',
      'TRACE',
      'B',
      '1',
    ],
    guide: [
      { column: 'Question', required: true, example: 'What does SQL stand for?', notes: 'Question prompt text (max 4,000 characters).' },
      { column: 'Option A', required: true, example: 'Structured Query Language', notes: 'First option choice (max 500 chars). Minimum 2 options required.' },
      { column: 'Option B', required: true, example: 'Simple Question List', notes: 'Second option choice (max 500 chars).' },
      { column: 'Option C', required: false, example: 'System Query Link', notes: 'Optional 3rd choice. You can also add Option E through Option H columns.' },
      { column: 'Option D', required: false, example: 'Sequential Query Logic', notes: 'Optional 4th choice.' },
      { column: 'Correct Answer', required: true, example: 'A', notes: 'Accepts option letter (A, B, C, D...), number (1, 2, 3, 4...), or the exact option text.' },
      { column: 'Marks', required: false, example: '1', notes: 'Whole number from 1 to 100. Defaults to 1 if left blank.' },
    ],
  });
}
