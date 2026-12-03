/**
 * Pure spreadsheet value normalisers shared across preview validation and unit tests.
 */

import {
  BATCH_TIMINGS,
  FEE_PLAN_TYPES,
  GENDERS,
  LEAD_PRIORITIES,
  PAYMENT_METHODS,
  PLACEMENT_TRACKS,
  toMinor,
  type BatchTiming,
} from '@ims/shared';

/** 'YYYY-MM-DD', 'DD/MM/YYYY', 'DD-MM-YYYY', 'DD.MM.YYYY' or with trailing timestamp -> 'YYYY-MM-DD'. */
export function normaliseDate(value: string): string {
  const firstToken = value.trim().split(/[T\s]+/)[0] ?? '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(firstToken)) return firstToken;
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(firstToken);
  if (m) {
    const rawYear = m[3]!;
    const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    return `${year}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  }
  return value.trim();
}

/** Matches inputs like "9-10", "9am - 10am", "14:00-15:00" to exact CRM BATCH_TIMINGS. */
export function normaliseBatchTiming(value: string): BatchTiming | undefined {
  const clean = value.trim().toLowerCase().replace(/[–—-]/g, '-').replace(/\s+/g, ' ');
  if (!clean) return undefined;
  const exact = BATCH_TIMINGS.find((slot) => slot.toLowerCase().replace(/[–—-]/g, '-').replace(/\s+/g, ' ') === clean);
  if (exact) return exact;
  const match = /^(\d{1,2})(?::00)?\s*(am|pm)?\s*(?:-|to)\s*(\d{1,2})(?::00)?\s*(am|pm)?$/i.exec(clean);
  if (!match) return undefined;
  const start = Number(match[1]);
  const end = Number(match[3]);
  const slotByStart: Record<number, BatchTiming> = {
    9: '9 AM – 10 AM',
    10: '10 AM – 11 AM',
    11: '11 AM – 12 PM',
    12: '12 PM – 1 PM',
    1: '1 PM – 2 PM',
    13: '1 PM – 2 PM',
    2: '2 PM – 3 PM',
    14: '2 PM – 3 PM',
    3: '3 PM – 4 PM',
    15: '3 PM – 4 PM',
    4: '4 PM – 5 PM',
    16: '4 PM – 5 PM',
    5: '5 PM – 6 PM',
    17: '5 PM – 6 PM',
    6: '6 PM – 7 PM',
    18: '6 PM – 7 PM',
    7: '7 PM – 8 PM',
    19: '7 PM – 8 PM',
  };
  const candidate = slotByStart[start];
  if (!candidate) return undefined;
  const slotEndMap: Record<number, number> = {
    9: 10,
    10: 11,
    11: 12,
    12: 1,
    1: 2,
    13: 14,
    2: 3,
    14: 15,
    3: 4,
    15: 16,
    4: 5,
    16: 17,
    5: 6,
    17: 18,
    6: 7,
    18: 19,
    7: 8,
    19: 20,
  };
  if (end !== slotEndMap[start] && !(start >= 13 && end === slotEndMap[start - 12])) return undefined;
  return candidate;
}

export function normaliseMoneyCell(value: string, label: string): { minor?: number; error?: string } {
  const cleaned = value.trim().replace(/^(rs\.?|inr|₹)\s*/i, '').trim();
  if (!cleaned) return {};
  try {
    return { minor: toMinor(cleaned, label) };
  } catch (err) {
    return { error: err instanceof Error ? err.message : `Invalid ${label}` };
  }
}

export function normaliseGender(value: string): (typeof GENDERS)[number] | string | undefined {
  const v = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!v) return undefined;
  if (v === 'm') return 'male';
  if (v === 'f') return 'female';
  if (v === 'o') return 'other';
  if (['na', 'prefer_not', 'prefer_not_to_say', 'not_specified'].includes(v)) return 'prefer_not_to_say';
  return v;
}

export function normalisePriority(value: string): string | undefined {
  const v = value.trim().toLowerCase();
  if (!v) return undefined;
  if (v === 'h' || v === 'urgent') return 'high';
  if (v === 'm' || v === 'normal') return 'medium';
  if (v === 'l') return 'low';
  return (LEAD_PRIORITIES as readonly string[]).includes(v) ? v : v;
}

export function normaliseTrack(value: string): string | undefined {
  const v = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!v) return undefined;
  if (['tech', 'it', 'technical'].includes(v)) return 'technical';
  if (['nontech', 'non_tech', 'non_technical'].includes(v)) return 'non_technical';
  if ((PLACEMENT_TRACKS as readonly string[]).includes(v)) return v;
  return v;
}

export function normaliseBoolean(value: string, fallback = true): boolean {
  const v = value.trim().toLowerCase();
  if (!v) return fallback;
  if (['false', '0', 'no', 'n', 'inactive', 'disabled'].includes(v)) return false;
  if (['true', '1', 'yes', 'y', 'active', 'enabled'].includes(v)) return true;
  return fallback;
}

export function normalisePaymentMethod(value: string): string | undefined {
  const v = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!v) return undefined;
  const aliases: Record<string, string> = {
    bank: 'bank_transfer',
    neft: 'bank_transfer',
    imps: 'bank_transfer',
    rtgs: 'bank_transfer',
    gpay: 'upi',
    phonepe: 'upi',
    paytm: 'upi',
    card: 'debit_card',
    check: 'cheque',
    finance: 'finance_disbursement',
    loan: 'finance_disbursement',
  };
  const resolved = aliases[v] ?? v;
  return (PAYMENT_METHODS as readonly string[]).includes(resolved) ? resolved : resolved;
}

export function normalisePaymentType(value: string): string | undefined {
  const v = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!v) return undefined;
  const aliases: Record<string, string> = {
    admission: 'admission_fee',
    booking: 'admission_fee',
    registration: 'admission_fee',
    emi: 'instalment',
    installment: 'instalment',
    full: 'full_payment',
    part: 'part_payment',
    partial: 'part_payment',
    disbursement: 'loan_disbursement',
    loan: 'loan_disbursement',
  };
  return aliases[v] ?? v;
}

export function normalisePlanType(value: string): string | undefined {
  const v = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!v) return undefined;
  if (['full', 'one_time', 'onetime', 'lumpsum', 'lump_sum'].includes(v)) return 'full_payment';
  if (['monthly', 'emi', 'instalments', 'installments', 'instalment', 'installment'].includes(v)) return 'admission_plus_monthly';
  if (['flexible', 'custom'].includes(v)) return 'admission_plus_flexible';
  if (['internal', 'internal_emi'].includes(v)) return 'internal_financing';
  if (['loan', 'external', 'external_loan', 'financing'].includes(v)) return 'external_financing';
  return (FEE_PLAN_TYPES as readonly string[]).includes(v) ? v : v;
}
