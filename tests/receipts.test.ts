/**
 * Receipts as the institute prints them: an optional fee breakdown, the
 * issuer's details frozen at the moment of issue, a public check that needs
 * the code printed on the receipt, and the old receipt generator's receipts
 * kept read-only.
 */

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { importGeneratorReceipts } from '../src/server/modules/finance/legacyReceipts.service';
import { bootstrap, clientWith, ownerClient, type Client } from './support';

let app: Awaited<ReturnType<typeof bootstrap>>;
let owner: Client;
let courseId: string;
let counter = 0;

const DAY = '2026-10-01';

async function admission() {
  counter += 1;
  const res = await owner
    .post('/api/v1/admissions', {
      courseId,
      admissionDate: DAY,
      listFeeMinor: 5_000_000,
      discountMinor: 0,
      admissionFeeRequiredMinor: 1_000_000,
      newStudent: { fullName: `Reena Thomas ${counter}`, phone: `91000${String(counter).padStart(5, '0')}` },
    })
    .expect(201);
  return res.body.data as { id: string };
}

const pay = (admissionId: string, amountMinor: number, extra: Record<string, unknown> = {}) =>
  owner.post('/api/v1/payments', { admissionId, paymentDate: '2026-10-02', amountMinor, method: 'upi', ...extra });

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-10T06:30:00Z'));
  app = await bootstrap();
  owner = await ownerClient(app);
  courseId = (await owner.post('/api/v1/courses', { code: 'RC-01', name: 'Receipt Course', standardFeeMinor: 5_000_000 }).expect(201)).body.data.id;
  await owner.patch('/api/v1/settings', { cin: 'U00000TZ2023PTC000001', signatoryName: 'Accounts Desk', receiptNote: 'Fees once paid are not refundable', receiptTerms: 'TERMS\n1. First term' }).expect(200);
});

afterAll(() => {
  vi.useRealTimers();
});

describe('fee breakdown', () => {
  it('itemises a receipt when the heads add up to the amount', async () => {
    const a = await admission();
    const payment = (await pay(a.id, 150_000, { feeHeads: [{ head: 'registration', amountMinor: 50_000 }, { head: 'book', amountMinor: 100_000 }] }).expect(201)).body.data;
    expect(payment.feeHeads).toEqual([{ head: 'registration', amountMinor: 50_000 }, { head: 'book', amountMinor: 100_000 }]);
    expect(payment.verifyCode).toMatch(/^[0-9a-f]{10}$/);

    const pdf = await owner.get(`/api/v1/payments/${payment.id}/receipt.pdf`).expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
  });

  it('refuses a breakdown that does not add up, or repeats a head', async () => {
    const a = await admission();
    const short = await pay(a.id, 150_000, { feeHeads: [{ head: 'tuition', amountMinor: 100_000 }] }).expect(422);
    expect(JSON.stringify(short.body.error.fields)).toContain('add up');
    await pay(a.id, 100_000, { feeHeads: [{ head: 'tuition', amountMinor: 50_000 }, { head: 'tuition', amountMinor: 50_000 }] }).expect(422);
    await pay(a.id, 100_000, { feeHeads: [{ head: 'canteen', amountMinor: 100_000 }] }).expect(422);
  });
});

describe('issuer snapshot', () => {
  it('keeps the details a receipt was issued with when settings change later', async () => {
    const a = await admission();
    const payment = (await pay(a.id, 200_000).expect(201)).body.data;
    await owner.patch('/api/v1/settings', { cin: 'U99999TZ2030PTC999999', signatoryName: 'Someone Else' }).expect(200);

    const receipt = (await owner.get(`/api/v1/payments/${payment.id}/receipt`).expect(200)).body.data;
    expect(receipt.issuer).toMatchObject({ cin: 'U00000TZ2023PTC000001', signatoryName: 'Accounts Desk', receiptNote: 'Fees once paid are not refundable' });
    expect(receipt.verifyUrl).toContain(`/app/verify/receipt/${payment.receiptNumber}?code=${payment.verifyCode}`);

    // New receipts carry the new details.
    const later = (await pay(a.id, 100_000).expect(201)).body.data;
    const laterReceipt = (await owner.get(`/api/v1/payments/${later.id}/receipt`).expect(200)).body.data;
    expect(laterReceipt.issuer.cin).toBe('U99999TZ2030PTC999999');
    await owner.patch('/api/v1/settings', { cin: 'U00000TZ2023PTC000001', signatoryName: 'Accounts Desk' }).expect(200);
  });
});

describe('public receipt check', () => {
  it('confirms a receipt only with its printed code, masking the payer', async () => {
    const a = await admission();
    const payment = (await pay(a.id, 250_000).expect(201)).body.data;

    const ok = (await request(app).get(`/api/v1/verify/receipts/${payment.receiptNumber}?code=${payment.verifyCode}`).expect(200)).body.data;
    expect(ok).toMatchObject({ valid: true, receiptNumber: payment.receiptNumber, amountMinor: 250_000, kind: 'receipt', reversed: false });
    expect(ok.payer).toMatch(/^R\*+ T\*+/);
    expect(ok.payer).not.toContain('Reena');

    const wrong = (await request(app).get(`/api/v1/verify/receipts/${payment.receiptNumber}?code=0000000000`).expect(200)).body.data;
    expect(wrong).toEqual({ valid: false, receiptNumber: payment.receiptNumber });
    const unknown = (await request(app).get(`/api/v1/verify/receipts/RCT-1999-99999?code=${payment.verifyCode}`).expect(200)).body.data;
    expect(unknown.valid).toBe(false);
    await request(app).get(`/api/v1/verify/receipts/${payment.receiptNumber}`).expect(400);
  });

  it('says so when the receipt was reversed', async () => {
    const a = await admission();
    const payment = (await pay(a.id, 120_000).expect(201)).body.data;
    await owner.post(`/api/v1/payments/${payment.id}/reverse`, { reason: 'Entered twice' }).expect(200);
    const check = (await request(app).get(`/api/v1/verify/receipts/${payment.receiptNumber}?code=${payment.verifyCode}`).expect(200)).body.data;
    expect(check).toMatchObject({ valid: true, reversed: true });
  });
});

describe('receipts from the old receipt generator', () => {
  it('imports completed receipts once, read-only, and finds them by number or name', async () => {
    const list = [
      { id: 'gen-1', receiptNumber: 848, date: '2026-07-08', studentName: 'Legacy Student', courseName: 'Digital Marketing Intern', fees: { registration: 500, tuition: 0 }, total: 500, paymentMethod: 'Cash', status: 'Completed', issuer: { instituteName: 'QAROO', cin: 'U1' } },
      { id: 'gen-2', receiptNumber: 849, date: '2026-07-09', studentName: 'Draft Person', fees: {}, total: 0, status: 'Draft' },
      { id: 'gen-3', receiptNumber: 'not a number', date: 'yesterday', studentName: '' },
    ];
    expect(await importGeneratorReceipts(list)).toEqual({ imported: 1, alreadyThere: 0, drafts: 1, invalid: 1 });
    expect(await importGeneratorReceipts(list)).toMatchObject({ imported: 0, alreadyThere: 1 });

    const byNumber = (await owner.get('/api/v1/legacy-receipts?q=848').expect(200)).body.data;
    expect(byNumber).toHaveLength(1);
    expect(byNumber[0]).toMatchObject({ studentName: 'Legacy Student', totalMinor: 50_000, feeHeads: [{ head: 'registration', amountMinor: 50_000 }] });
    expect((await owner.get('/api/v1/legacy-receipts?q=Legacy').expect(200)).body.data).toHaveLength(1);

    const noMoney = await clientWith(app, { permissions: ['students:read'] });
    await noMoney.get('/api/v1/legacy-receipts').expect(403);
  });
});
