/**
 * Receipts written with the standalone receipt generator, before it became
 * part of this application. That tool kept them only in the browser it ran in
 * (localStorage key "digitalReceipt_receipts"); scripts/etl/receipt-generator
 * imports a copy of that list once. They are kept read-only, so a receipt a
 * student still holds can be found; every new receipt is a payment.
 */

import { FEE_HEADS, type FeeHead } from '@ims/shared';
import { desc, eq, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db';
import { legacyReceipts, type LegacyReceipt } from '../../db/schema';
import { containsText } from '../../utils/pagination';
import { first } from '../../db/query';

/** Rupees (as the generator stored them, possibly with paise) to minor units. */
const minor = (rupees: number) => Math.round(rupees * 100);

const generatorReceiptSchema = z.object({
  id: z.string().min(1).max(100),
  receiptNumber: z.coerce.number().int().min(0),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  studentName: z.string().trim().min(1).max(200),
  courseName: z.string().max(200).optional().default(''),
  address: z.string().max(1000).optional().default(''),
  fees: z.record(z.string(), z.coerce.number().min(0)).default({}),
  total: z.coerce.number().min(0),
  amountInWords: z.string().max(500).optional().default(''),
  paymentMethod: z.string().max(40).optional().default(''),
  transactionReference: z.string().max(200).optional().default(''),
  status: z.string().optional(),
  issuer: z.record(z.string(), z.unknown()).optional(),
});

export interface LegacyImportResult {
  imported: number;
  alreadyThere: number;
  drafts: number;
  invalid: number;
}

/** Import a copy of the generator's receipt list. Drafts are left out; re-running changes nothing. */
export async function importGeneratorReceipts(list: unknown): Promise<LegacyImportResult> {
  if (!Array.isArray(list)) throw new Error('Expected the list of receipts (a JSON array).');
  const result: LegacyImportResult = { imported: 0, alreadyThere: 0, drafts: 0, invalid: 0 };
  for (const raw of list) {
    const parsed = generatorReceiptSchema.safeParse(raw);
    if (!parsed.success) {
      result.invalid += 1;
      continue;
    }
    const r = parsed.data;
    if (r.status && r.status !== 'Completed') {
      result.drafts += 1;
      continue;
    }
    if (first(await db.select({ id: legacyReceipts.id }).from(legacyReceipts).where(eq(legacyReceipts.legacyId, r.id)))) {
      result.alreadyThere += 1;
      continue;
    }
    const feeHeads = FEE_HEADS.filter((h) => (r.fees[h] ?? 0) > 0).map((head: FeeHead) => ({ head, amountMinor: minor(r.fees[head]!) }));
    const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 1000) : null);
    const issuer = r.issuer
      ? {
          name: text(r.issuer.instituteName) ?? '',
          address: text(r.issuer.address),
          cin: text(r.issuer.cin),
          taxId: text(r.issuer.gstin),
          phone: text(r.issuer.phone),
          email: text(r.issuer.email),
          website: text(r.issuer.website),
          receiptNote: text(r.issuer.receiptNote),
          signatoryName: text(r.issuer.signatoryName),
        }
      : null;
    await db
      .insert(legacyReceipts)
      .values({
        receiptNumber: r.receiptNumber,
        receiptDate: r.date,
        studentName: r.studentName,
        courseName: r.courseName || null,
        address: r.address || null,
        feeHeads,
        totalMinor: minor(r.total),
        amountInWords: r.amountInWords || null,
        paymentMethod: r.paymentMethod || null,
        transactionReference: r.transactionReference || null,
        issuer,
        legacyId: r.id,
      })
      ;
    result.imported += 1;
  }
  return result;
}

function toDto(r: LegacyReceipt) {
  return {
    id: r.id,
    receiptNumber: r.receiptNumber,
    receiptDate: r.receiptDate,
    studentName: r.studentName,
    courseName: r.courseName,
    address: r.address,
    feeHeads: r.feeHeads,
    totalMinor: r.totalMinor,
    amountInWords: r.amountInWords,
    paymentMethod: r.paymentMethod,
    transactionReference: r.transactionReference,
  };
}

export type LegacyReceiptDto = ReturnType<typeof toDto>;

/** Search by receipt number or name; newest first. */
export async function listLegacyReceipts(q: string | undefined): Promise<LegacyReceiptDto[]> {
  const term = q?.trim().slice(0, 100);
  const number = term && /^\d+$/.test(term) ? Number(term) : null;
  const where = term
    ? or(containsText(legacyReceipts.studentName, term), containsText(legacyReceipts.courseName, term), number !== null ? eq(legacyReceipts.receiptNumber, number) : sql`false`)
    : undefined;
  const rows = await db.select().from(legacyReceipts).where(where).orderBy(desc(legacyReceipts.receiptDate), desc(legacyReceipts.receiptNumber)).limit(500);
  return rows.map(toDto);
}
