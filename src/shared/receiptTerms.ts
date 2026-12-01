export type TermsEntry =
  | { kind: 'heading'; text: string }
  | { kind: 'item'; number: string; text: string };

export const DEFAULT_RECEIPT_NOTE = 'Fees once paid will not be refunded under any circumstances';

export const DEFAULT_RECEIPT_TERMS = `TERMS & CONDITIONS
1. Every student should comply with the set rules and regulations of QAROO Learnings India Private Limited
2. Students are expected to maintain proper discipline and decorum in and outside the classroom and display decent behavior.
3. If any student fails to attend the class or discontinues the course in between, the Institute will not refund fees
4. All the rights to make any changes in the timetable, faculty members, and venue of the class are reserved with the Institute.
5. There might be a change in class duration, timing/days of the regular classes due to special classes or events.
6. All decisions related to the Institute, including class schedule, timetable, faculty, admission, syllabus, and others, will be made by the director and will be final.
7. No candidate is allowed to re-attend the same class.
8. The Institute can use Photographs of candidates pasted in the admission form for Advertisement, Marketing/PR activities.
9. All the disputes are subjected to Coimbatore, Tamilnadu Jurisdiction.
REFUND OF FEE
1. Students are advised to go through every detail before joining the classes to avoid disappointment and financial loss as the fees once paid cannot be refunded.
2. As per the decision taken on June 10th, 2010 by the National Consumer Redressed Commission, the submitted fees minus the processing fee could be refunded in a condition of availability of a new student against the seat and before starting the course.`;

const ITEM_PATTERN = /^(\d+)[.)]\s*(.*)$/;

/** A line with letters and no lowercase characters, e.g. "TERMS & CONDITIONS". */
const isHeading = (line: string) => /[A-Z]/.test(line) && line === line.toUpperCase() && !ITEM_PATTERN.test(line);

/**
 * Parses terms text: CAPITALISED lines become headings, "1." lines become numbered
 * items, and any other line continues the previous item (so hard-wrapped text works).
 */
export function parseTerms(text: string): TermsEntry[] {
  const entries: TermsEntry[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const item = ITEM_PATTERN.exec(line);
    const last = entries[entries.length - 1];
    if (item) entries.push({ kind: 'item', number: item[1]!, text: item[2]! });
    else if (isHeading(line)) entries.push({ kind: 'heading', text: line });
    else if (last?.kind === 'item') last.text = `${last.text} ${line}`;
    else entries.push({ kind: 'item', number: '', text: line });
  }
  return entries;
}

/** Splits entries into two columns of roughly equal text length, never leaving a heading at a column end. */
export function splitTermsIntoColumns(entries: TermsEntry[]): [TermsEntry[], TermsEntry[]] {
  const weight = (e: TermsEntry) => e.text.length + 40;
  const total = entries.reduce((sum, e) => sum + weight(e), 0);
  let running = 0;
  let splitAt = entries.length;
  for (let i = 0; i < entries.length; i++) {
    if (running >= total / 2) {
      splitAt = i;
      break;
    }
    running += weight(entries[i]!);
  }
  while (splitAt > 0 && splitAt < entries.length && entries[splitAt - 1]!.kind === 'heading') splitAt--;
  return [entries.slice(0, splitAt), entries.slice(splitAt)];
}
