/**
 * The bill generator inside the CRM: only the owner, or someone the owner
 * grants bills:generate (no job role has it, not even Administrator); a
 * number series continuing the old generator's; drafts without numbers;
 * issued bills cancelled, never edited or deleted; the public check; and the
 * logo/signature printed on bills.
 */

import { JOB_ROLE_PERMISSIONS } from '@ims/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrap, clientWith, ownerClient, type Client } from './support';

let app: Awaited<ReturnType<typeof bootstrap>>;
let owner: Client;

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

const walkIn = (overrides: Record<string, unknown> = {}) => ({
  billDate: '2026-10-05',
  payerName: 'Reena Thomas',
  courseName: 'Digital Marketing Intern',
  address: 'Coimbatore',
  feeHeads: [
    { head: 'registration', amountMinor: 50_000 },
    { head: 'certification', amountMinor: 25_000 },
  ],
  method: 'cash',
  ...overrides,
});

beforeAll(async () => {
  app = await bootstrap();
  owner = await ownerClient(app);
});

describe('who can generate bills', () => {
  it('is the owner, and nobody else unless the owner grants it', async () => {
    expect(JOB_ROLE_PERMISSIONS.administrator).not.toContain('bills:generate');
    const administrator = await clientWith(app, { permissions: [...JOB_ROLE_PERMISSIONS.administrator] });
    await administrator.get('/api/v1/bills').expect(403);
    await administrator.post('/api/v1/bills', walkIn()).expect(403);
    // An administrator cannot hand out what they do not hold.
    await administrator
      .post('/api/v1/users', { name: 'Bill Clerk', email: `clerk-${Date.now()}@example.com`, role: 'staff', temporaryPassword: 'Temp-Pass-2026', permissions: ['bills:generate'] })
      .expect(403);

    const granted = await clientWith(app, { permissions: ['bills:generate'] });
    await granted.get('/api/v1/bills').expect(200);
    await owner.get('/api/v1/bills').expect(200);
  });
});

describe('numbering, drafts and cancelling', () => {
  it('continues the old series, accepts a free typed number, and refuses a used one', async () => {
    const first = (await owner.post('/api/v1/bills', walkIn()).expect(201)).body.data;
    expect(first).toMatchObject({ billNumber: 848, status: 'issued', totalMinor: 75_000 });
    expect(first.amountInWords).toMatch(/seven hundred fifty/i);
    expect((await owner.post('/api/v1/bills', walkIn()).expect(201)).body.data.billNumber).toBe(849);

    expect((await owner.post('/api/v1/bills', walkIn({ billNumber: 900 })).expect(201)).body.data.billNumber).toBe(900);
    expect((await owner.post('/api/v1/bills', walkIn()).expect(201)).body.data.billNumber).toBe(901);
    await owner.post('/api/v1/bills', walkIn({ billNumber: 900 })).expect(409);

    // Raising the first number moves the series forward.
    await owner.patch('/api/v1/settings', { billStartNumber: 2000 }).expect(200);
    expect((await owner.post('/api/v1/bills', walkIn()).expect(201)).body.data.billNumber).toBe(2000);
  });

  it('keeps a draft unnumbered until it is issued, then only allows cancelling', async () => {
    const draft = (await owner.post('/api/v1/bills/drafts', walkIn({ payerName: 'Draft Person' })).expect(201)).body.data;
    expect(draft).toMatchObject({ status: 'draft', billNumber: null });
    await owner.get(`/api/v1/bills/${draft.id}/pdf`).expect(409);
    const edited = (await owner.put(`/api/v1/bills/${draft.id}`, walkIn({ payerName: 'Draft Person Edited' })).expect(200)).body.data;
    expect(edited.payerName).toBe('Draft Person Edited');

    const issued = (await owner.post(`/api/v1/bills/${draft.id}/issue`, {}).expect(200)).body.data;
    expect(issued.billNumber).toBeGreaterThan(0);
    await owner.put(`/api/v1/bills/${draft.id}`, walkIn()).expect(409);
    await owner.del(`/api/v1/bills/${draft.id}`).expect(409);

    const pdf = await owner.get(`/api/v1/bills/${draft.id}/pdf`).expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');

    await owner.post(`/api/v1/bills/${draft.id}/cancel`, { reason: '' }).expect(422);
    const cancelled = (await owner.post(`/api/v1/bills/${draft.id}/cancel`, { reason: 'Wrong payer' }).expect(200)).body.data;
    expect(cancelled).toMatchObject({ status: 'cancelled', cancelReason: 'Wrong payer' });
    await owner.get(`/api/v1/bills/${draft.id}/pdf`).expect(200);

    const throwaway = (await owner.post('/api/v1/bills/drafts', walkIn()).expect(201)).body.data;
    await owner.del(`/api/v1/bills/${throwaway.id}`).expect(204);
  });

  it('refuses bills without an amount, with a repeated fee head, or by finance disbursement', async () => {
    await owner.post('/api/v1/bills', walkIn({ feeHeads: [] })).expect(422);
    await owner.post('/api/v1/bills', walkIn({ feeHeads: [{ head: 'tuition', amountMinor: 100 }, { head: 'tuition', amountMinor: 100 }] })).expect(422);
    await owner.post('/api/v1/bills', walkIn({ method: 'finance_disbursement' })).expect(422);
    await owner.post('/api/v1/bills', walkIn({ payerName: '' })).expect(422);
  });
});

describe('checking a bill and printing it', () => {
  it('confirms a bill with its printed code, and says when it was cancelled', async () => {
    const bill = (await owner.post('/api/v1/bills', walkIn({ payerName: 'Arun Kumar' })).expect(201)).body.data;
    const check = (await request(app).get(`/api/v1/verify/receipts/${bill.billNumber}?code=${bill.verifyCode}`).expect(200)).body.data;
    expect(check).toMatchObject({ valid: true, receiptNumber: String(bill.billNumber), amountMinor: 75_000, reversed: false });
    expect(check.payer).toMatch(/^A\*+ K\*+$/);
    expect((await request(app).get(`/api/v1/verify/receipts/${bill.billNumber}?code=0000000000`).expect(200)).body.data.valid).toBe(false);

    await owner.post(`/api/v1/bills/${bill.id}/cancel`, { reason: 'Duplicate' }).expect(200);
    expect((await request(app).get(`/api/v1/verify/receipts/${bill.billNumber}?code=${bill.verifyCode}`).expect(200)).body.data.reversed).toBe(true);
  });

  it('prints the uploaded logo and signature, and accepts only real images', async () => {
    await owner.put('/api/v1/settings/receipt-images/signature', { dataUrl: `data:image/png;base64,${Buffer.from('<svg/>').toString('base64')}` }).expect(400);
    const settings = (await owner.put('/api/v1/settings/receipt-images/signature', { dataUrl: `data:image/png;base64,${PNG}` }).expect(200)).body.data;
    expect(settings.hasSignature).toBe(true);
    await owner.put('/api/v1/settings/receipt-images/logo', { dataUrl: `data:image/png;base64,${PNG}` }).expect(200);
    const image = await owner.get('/api/v1/settings/receipt-images/signature').expect(200);
    expect(image.headers['content-type']).toBe('image/png');

    const bill = (await owner.post('/api/v1/bills', walkIn()).expect(201)).body.data;
    await owner.get(`/api/v1/bills/${bill.id}/pdf`).expect(200);

    // Removing the upload returns to the built-in signature with the company stamp.
    const cleared = (await owner.del('/api/v1/settings/receipt-images/signature').expect(200)).body.data;
    expect(cleared).toMatchObject({ hasSignature: true, signatureIsDefault: true });
    const reader = await clientWith(app, { permissions: ['leads:read'] });
    await reader.put('/api/v1/settings/receipt-images/logo', { dataUrl: `data:image/png;base64,${PNG}` }).expect(403);
  });
});
