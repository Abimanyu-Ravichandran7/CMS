import { describe, expect, it } from 'vitest';
import { DEFAULT_RECEIPT_TERMS, parseTerms, splitTermsIntoColumns } from './receiptTerms';

describe('receipt terms parser', () => {
  it('parses uppercase headings and numbered clauses from DEFAULT_RECEIPT_TERMS', () => {
    const entries = parseTerms(DEFAULT_RECEIPT_TERMS);
    const headings = entries.filter((e) => e.kind === 'heading').map((e) => e.text);
    const items = entries.filter((e) => e.kind === 'item');
    expect(headings).toEqual(['TERMS & CONDITIONS', 'REFUND OF FEE']);
    expect(items).toHaveLength(11);
    expect(items[0]).toMatchObject({ kind: 'item', number: '1' });
  });

  it('balances clauses into two columns without leaving an orphaned heading at the end of column 1', () => {
    const [left, right] = splitTermsIntoColumns(parseTerms(DEFAULT_RECEIPT_TERMS));
    expect(left.length).toBeGreaterThan(0);
    expect(right.length).toBeGreaterThan(0);
    expect(left[left.length - 1]!.kind).not.toBe('heading');
  });
});
