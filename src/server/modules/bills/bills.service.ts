/**
 * The bill generator (the old receipt generator, inside the CRM), for payers
 * without an admission: workshops, one-off certificates, short courses. Bills
 * for admitted students are recorded as payments instead, so balances stay
 * right. Only the owner, and people the owner grants bills:generate, reach it.
 *
 * Numbers continue the old generator's series (Settings > Receipts > first
 * bill number). A draft has no number; issuing gives it the next number (or
 * a typed one, if free) and freezes the issuer details. Issued bills are
 * never edited or deleted, only cancelled with a reason.
 */

import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  DEFAULT_RECEIPT_TERMS,
  FEE_HEADS,
  PAYMENT_METHODS,
  amountInWords,
  dateOnlySchema,
  formatMoney,
  nonEmptyString,
  optionalString,
  type BillStatus,
  type ReceiptVerification,
} from '@ims/shared';
import { and, desc, eq, isNotNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db';
import { bills, type Bill } from '../../db/schema';
import { recordAudit } from '../../services/audit';
import { instituteToday } from '../../services/clock';
import { getSettings } from '../../services/settings';
import { ApiError } from '../../utils/ApiError';
import type { RequestContext } from '../../utils/context';
import { containsText } from '../../utils/pagination';
import { currentIssuer, maskName, receiptVerifyUrl } from '../finance/payments.service';
import { first, one } from '../../db/query';

const billSchema = z
  .object({
    billDate: dateOnlySchema,
    payerName: nonEmptyString(160, 'Name'),
    courseName: optionalString(200),
    address: optionalString(500),
    phone: optionalString(40),
    feeHeads: z
      .array(z.object({ head: z.enum(FEE_HEADS), amountMinor: z.number().int().min(1) }))
      .min(1, 'Enter at least one fee amount')
      .max(FEE_HEADS.length),
    method: z.enum(PAYMENT_METHODS).refine((m) => m !== 'finance_disbursement', 'Choose how it was paid'),
    referenceNumber: optionalString(120),
    notes: optionalString(1000),
    terms: optionalString(6000),
  })
  .superRefine((b, issue) => {
    if (b.billDate > instituteToday()) issue.addIssue({ code: 'custom', path: ['billDate'], message: 'A bill cannot be dated in the future' });
    const heads = b.feeHeads.map((l) => l.head);
    if (new Set(heads).size !== heads.length) issue.addIssue({ code: 'custom', path: ['feeHeads'], message: 'List each fee head once' });
  });

const issueSchema = z.object({
  /** A typed bill number (the old generator allowed one); otherwise the next in the series. */
  billNumber: z.number().int().min(1).max(999_999_999).optional(),
});

function dto(b: Bill) {
  return {
    id: b.id,
    billNumber: b.billNumber,
    billDate: b.billDate,
    payerName: b.payerName,
    courseName: b.courseName,
    address: b.address,
    phone: b.phone,
    feeHeads: b.feeHeads,
    totalMinor: b.totalMinor,
    amountInWords: amountInWords(b.totalMinor),
    method: b.method,
    referenceNumber: b.referenceNumber,
    notes: b.notes,
    terms: b.issuer?.receiptTerms ?? getSettings().receiptTerms ?? DEFAULT_RECEIPT_TERMS,
    status: b.status,
    verifyCode: b.verifyCode,
    verifyUrl: b.billNumber && b.verifyCode ? receiptVerifyUrl(String(b.billNumber), b.verifyCode) : null,
    issuedAt: b.issuedAt?.toISOString() ?? null,
    cancelledAt: b.cancelledAt?.toISOString() ?? null,
    cancelReason: b.cancelReason,
    createdAt: b.createdAt.toISOString(),
  };
}

export type BillDto = ReturnType<typeof dto>;

async function row(id: string): Promise<Bill> {
  const b = first(await db.select().from(bills).where(eq(bills.id, id)));
  if (!b) throw ApiError.notFound('Bill');
  return b;
}

const columns = (input: z.output<typeof billSchema>) => ({
  billDate: input.billDate,
  payerName: input.payerName,
  courseName: input.courseName ?? null,
  address: input.address ?? null,
  phone: input.phone ?? null,
  feeHeads: input.feeHeads,
  totalMinor: input.feeHeads.reduce((sum, l) => sum + l.amountMinor, 0),
  method: input.method,
  referenceNumber: input.referenceNumber ?? null,
  notes: input.notes ?? null,
  ...(input.terms !== undefined ? { issuer: { ...currentIssuer(), receiptTerms: input.terms } } : {}),
});

export async function listBills(q: { q?: string; status?: string }) {
  const where: (SQL | undefined)[] = [];
  if (q.status && ['draft', 'issued', 'cancelled'].includes(q.status)) where.push(eq(bills.status, q.status as BillStatus));
  const term = q.q?.trim().slice(0, 100);
  if (term) {
    const number = /^\d+$/.test(term) ? Number(term) : null;
    where.push(or(containsText(bills.payerName, term), containsText(bills.courseName, term), number !== null ? eq(bills.billNumber, number) : undefined));
  }
  const rows = await db.select().from(bills).where(and(...where)).orderBy(desc(bills.createdAt)).limit(500);
  return rows.map(dto);
}

export const getBill = async (id: string) => dto(await row(id));

export async function saveDraft(ctx: RequestContext, raw: unknown, id?: string) {
  const input = billSchema.parse(raw ?? {});
  if (id) {
    const existing = await row(id);
    if (existing.status !== 'draft') throw ApiError.conflict('An issued bill cannot be changed. Cancel it and write a new one.', 'NOT_DRAFT');
    const updated = one(await db.update(bills).set(columns(input)).where(eq(bills.id, id)).returning());
    return dto(updated);
  }
  const created = one(await db.insert(bills).values({ ...columns(input), status: 'draft', createdById: ctx.actorId || null }).returning());
  await recordAudit(db, ctx, { action: 'create', entityType: 'bill', entityId: created.id, summary: `Saved a draft bill for ${created.payerName}` });
  return dto(created);
}

/** Next number: one past the highest issued, never below the configured start. */
async function nextNumber(): Promise<number> {
  const top = first(await db.select({ n: sql<number>`max(${bills.billNumber})`.mapWith(Number) }).from(bills).where(isNotNull(bills.billNumber)));
  return Math.max((top?.n ?? 0) + 1, getSettings().billStartNumber);
}

export async function issueBill(ctx: RequestContext, id: string, raw: unknown) {
  const { billNumber: typed } = issueSchema.parse(raw ?? {});
  const existing = await row(id);
  if (existing.status !== 'draft') throw ApiError.conflict('This bill has already been issued.', 'NOT_DRAFT');
  const number = typed ?? (await nextNumber());
  if (typed && (first(await db.select({ id: bills.id }).from(bills).where(and(eq(bills.billNumber, typed), ne(bills.id, id)))))) {
    throw ApiError.conflict(`Bill number ${typed} is already used.`, 'NUMBER_TAKEN');
  }
  try {
    const baseIssuer = currentIssuer();
    const frozenIssuer = {
      ...baseIssuer,
      receiptTerms: existing.issuer?.receiptTerms ?? baseIssuer.receiptTerms ?? DEFAULT_RECEIPT_TERMS,
    };
    const issued = first(await db
      .update(bills)
      .set({ status: 'issued', billNumber: number, issuer: frozenIssuer, verifyCode: randomBytes(5).toString('hex'), issuedAt: new Date(), issuedById: ctx.actorId || null })
      .where(and(eq(bills.id, id), eq(bills.status, 'draft')))
      .returning()
      );
    if (!issued) throw ApiError.conflict('This bill has already been issued.', 'NOT_DRAFT');
    await recordAudit(db, ctx, { action: 'create', entityType: 'bill', entityId: id, summary: `Issued bill ${number} to ${issued.payerName}: ${formatMoney(issued.totalMinor)}` });
    return dto(issued);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    // Two people issuing at the same moment drew the same number.
    throw ApiError.conflict('That bill number was just used. Please issue again.', 'NUMBER_TAKEN');
  }
}

/** Save and issue in one step (the usual "Save & download"). */
export async function createAndIssue(ctx: RequestContext, raw: unknown) {
  const body = (raw ?? {}) as { billNumber?: unknown };
  const draft = await saveDraft(ctx, raw);
  try {
    return await issueBill(ctx, draft.id, { billNumber: body.billNumber });
  } catch (error) {
    // Leave nothing half-done: the draft goes if the number was refused.
    await db.delete(bills).where(and(eq(bills.id, draft.id), eq(bills.status, 'draft')));
    throw error;
  }
}

export async function deleteDraft(ctx: RequestContext, id: string) {
  const existing = await row(id);
  if (existing.status !== 'draft') throw ApiError.conflict('An issued bill is never deleted; cancel it instead.', 'NOT_DRAFT');
  await db.delete(bills).where(eq(bills.id, id));
  await recordAudit(db, ctx, { action: 'delete', entityType: 'bill', entityId: id, summary: `Deleted a draft bill for ${existing.payerName}` });
}

export async function cancelBill(ctx: RequestContext, id: string, raw: unknown) {
  const { reason } = z.object({ reason: nonEmptyString(500, 'Reason').refine((v) => v.length >= 3, 'Give a reason for the audit trail') }).parse(raw ?? {});
  const existing = await row(id);
  if (existing.status !== 'issued') throw ApiError.conflict('Only an issued bill can be cancelled.', 'NOT_ISSUED');
  const cancelled = one(await db
    .update(bills)
    .set({ status: 'cancelled', cancelledAt: new Date(), cancelledById: ctx.actorId || null, cancelReason: reason })
    .where(eq(bills.id, id))
    .returning()
    );
  await recordAudit(db, ctx, { action: 'void', entityType: 'bill', entityId: id, summary: `Cancelled bill ${existing.billNumber}: ${reason}` });
  return dto(cancelled);
}

/** For the PDF: the stored bill with its frozen issuer. */
export async function billForPrint(id: string) {
  const b = await row(id);
  if (b.status === 'draft') throw ApiError.conflict('Issue the bill before printing it.', 'NOT_ISSUED');
  const current = currentIssuer();
  const issuer = b.issuer ? { ...current, ...b.issuer } : current;
  return {
    bill: dto(b),
    issuer: {
      ...issuer,
      receiptTerms: issuer.receiptTerms ?? DEFAULT_RECEIPT_TERMS,
    },
  };
}

/** The public receipt check for bill numbers (digits only), same rules as for receipts. */
export async function verifyBill(billNumber: string, code: string): Promise<ReceiptVerification> {
  const b = first(await db.select().from(bills).where(and(eq(bills.billNumber, Number(billNumber)), ne(bills.status, 'draft'))));
  const expected = Buffer.from(b?.verifyCode ?? '0'.repeat(10));
  const given = Buffer.from(code.toLowerCase().padEnd(10, '_').slice(0, 10));
  if (!b || !b.verifyCode || !timingSafeEqual(expected, given)) return { valid: false, receiptNumber: billNumber };
  const settings = getSettings();
  return {
    valid: true,
    receiptNumber: String(b.billNumber),
    paymentDate: b.billDate,
    amountMinor: b.totalMinor,
    currency: settings.currency,
    locale: settings.locale,
    kind: 'receipt',
    reversed: b.status === 'cancelled',
    payer: maskName(b.payerName),
    institute: b.issuer?.legalName || b.issuer?.name || settings.legalName || settings.name,
  };
}
