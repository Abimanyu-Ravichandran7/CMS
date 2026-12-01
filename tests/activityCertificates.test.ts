/**
 * Activity certificates (internships, workshops, webinars, seminars): the old
 * certificate generator (certgen) merged into the CRM. An Excel sheet is
 * previewed, then issued as a batch with CERT-YYYY-##### references; each
 * certificate is a PDF on the QAROO design, can be emailed, revoked with a
 * reason, and checked publicly (in full only with the code from its QR link).
 * A row matching a CRM student appears in their portal.
 *
 * Also the bill signature: built in (the signature over the company stamp)
 * until an image is uploaded.
 */

import { addDays } from '@ims/shared';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { duplicateKey, mapColumns, parseActivitySheet, parseSheetDate } from '../src/server/modules/certificates/activitySheet';
import { instituteToday } from '../src/server/services/clock';
import { setMailTransport, type MailMessage } from '../src/server/services/mailer';
import { bootstrap, clientWith, csrfFor, ownerClient, type Client } from './support';

let app: Awaited<ReturnType<typeof bootstrap>>;
let owner: Client;
let student: Client;
let studentId: string;
let today: string;
let webinarDay: string;

const STUDENT_EMAIL = 'priya.activity@example.com';
const dmy = (iso: string) => iso.split('-').reverse().join('-');

async function loginWithTemp(email: string, temp: string): Promise<Client> {
  const agent = request.agent(app);
  const csrf = await csrfFor(agent);
  const login = await agent.post('/api/v1/auth/login').set('X-CSRF-Token', csrf).send({ email, password: temp });
  expect(login.status).toBe(200);
  await agent.post('/api/v1/auth/password').set('X-CSRF-Token', csrf).send({ currentPassword: temp, newPassword: 'Final-Pass-2026' }).expect(200);
  const withCsrf = (t: request.Test) => t.set('X-CSRF-Token', csrf);
  return {
    agent,
    csrf,
    user: login.body.data.user,
    get: (url) => agent.get(url),
    post: (url, body) => withCsrf(agent.post(url)).send((body ?? {}) as object),
    patch: (url, body) => withCsrf(agent.patch(url)).send((body ?? {}) as object),
    put: (url, body) => withCsrf(agent.put(url)).send((body ?? {}) as object),
    del: (url) => withCsrf(agent.delete(url)),
  };
}

/** The sheet as certgen's users fill it in: its column names, mixed date styles, a few bad rows. */
async function sheet(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Webinar');
  ws.addRow(['Student Name', 'University/College Name', 'Attend Date', 'Issuance Date', 'Email', 'Certificate Type', 'Field', 'ID']);
  // 2: a CRM student (matched by email), a real Excel date cell
  ws.addRow(['Priya Raman', 'PSG College of Technology', new Date(`${webinarDay}T00:00:00Z`), dmy(today), STUDENT_EMAIL.toUpperCase(), 'Webinar', 'AI & ML', 'STU001']);
  // 3: typed day-first date
  ws.addRow(['Arun Kumar', 'Anna University', dmy(webinarDay), '', 'arun@example.com', 'webinar', 'AI & ML', 'STU002']);
  // 4: no name
  ws.addRow(['', 'Anna University', dmy(webinarDay), '', '', '', '', '']);
  // 5: a date that is not one
  ws.addRow(['Late Comer', 'Anna University', 'next Monday', '', '', '', '', '']);
  // 6: the same person and activity as row 3
  ws.addRow(['ARUN  KUMAR', 'anna university', dmy(webinarDay), '', '', 'Webinar', 'ai & ml', '']);
  // 7: an unknown type falls back to the batch default, with a note
  ws.addRow(['Divya Sree', 'Kumaraguru College', dmy(webinarDay), '', 'divya@example.com', 'Hackathon', '', '']);
  // 8: an email that is not one: issued, not emailed
  ws.addRow(['Karthik S', '', dmy(webinarDay), '', 'not-an-email', '', '', '']);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const options = { batchName: 'AI & ML Webinar', defaultKind: 'webinar', defaultField: 'AI & ML' };

function upload(client: Client, path: string, file: Buffer, name = 'webinar.xlsx', fields: Record<string, string> = options) {
  const req = client.agent.post(path).set('X-CSRF-Token', client.csrf);
  for (const [k, v] of Object.entries(fields)) req.field(k, v);
  return req.attach('file', file, name);
}

beforeAll(async () => {
  app = await bootstrap();
  owner = await ownerClient(app);
  today = instituteToday();
  webinarDay = addDays(today, -12);
  const courseId = (await owner.post('/api/v1/courses', { code: 'ACT-1', name: 'Activity Course', standardFeeMinor: 1_000_000 }).expect(201)).body.data.id;
  const admission = (
    await owner.post('/api/v1/admissions', { courseId, admissionDate: addDays(today, -60), listFeeMinor: 1_000_000, newStudent: { fullName: 'Priya Raman', phone: '9700000001', email: STUDENT_EMAIL } }).expect(201)
  ).body.data as { studentId: string };
  studentId = admission.studentId;
  await owner.post(`/api/v1/portal-access/students/${studentId}`, { temporaryPassword: 'Temp-Pass-2026' }).expect(201);
  student = await loginWithTemp(STUDENT_EMAIL, 'Temp-Pass-2026');
});

afterEach(() => setMailTransport(null));

describe('reading the sheet', () => {
  it('reads dates as Excel cells, day first, with month names, or as serial numbers', () => {
    expect(parseSheetDate('2026-08-10')).toBe('2026-08-10');
    expect(parseSheetDate('10-08-2026')).toBe('2026-08-10');
    expect(parseSheetDate('10/8/26')).toBe('2026-08-10');
    expect(parseSheetDate('10.08.2026')).toBe('2026-08-10');
    expect(parseSheetDate('10 Aug 2026')).toBe('2026-08-10');
    expect(parseSheetDate('10th August, 2026')).toBe('2026-08-10');
    expect(parseSheetDate('46244')).toBe('2026-08-10');
    expect(parseSheetDate('31-02-2026')).toBeNull();
    expect(parseSheetDate('next Monday')).toBeNull();
  });

  it('finds the columns whatever their order, case or wording', () => {
    expect(mapColumns(['E-Mail', 'Name of the Participant', 'College Name', 'Date of Attendance', 'Type'])).toEqual({
      email: 0,
      name: 1,
      institution: 2,
      startDate: 3,
      kind: 4,
    });
    expect(() => parseActivitySheet(['College', 'Date'], [], { kind: 'webinar', field: null, issuedOn: '2026-08-18', today: '2026-08-20' })).toThrow(/name column/);
  });

  it('treats the same person and activity as one, whatever the case and spacing', () => {
    const row = { recipientName: 'Arun Kumar', institution: 'Anna University', kind: 'webinar', field: 'AI & ML', startDate: '2026-08-10', endDate: null };
    expect(duplicateKey({ ...row, recipientName: 'ARUN  KUMAR', institution: 'anna university', field: 'ai & ml' })).toBe(duplicateKey(row));
    expect(duplicateKey({ ...row, startDate: '2026-08-11' })).not.toBe(duplicateKey(row));
  });
});

describe('issuing from a sheet', () => {
  it('needs certificates:issue; certificates:read only lists', async () => {
    const reader = await clientWith(app, { permissions: ['certificates:read'] });
    await reader.get('/api/v1/certificates/activities').expect(200);
    await upload(reader, '/api/v1/certificates/activities/preview', await sheet()).expect(403);
    const nobody = await clientWith(app, { permissions: [] });
    await nobody.get('/api/v1/certificates/activities').expect(403);
  });

  it('previews what will be issued, what is skipped and why, and saves nothing', async () => {
    const preview = (await upload(owner, '/api/v1/certificates/activities/preview', await sheet()).expect(200)).body.data;
    expect(preview).toMatchObject({ totalRows: 7, ready: 4, duplicates: 1 });
    expect(preview.skipped).toEqual([
      { rowNumber: 4, reason: 'No name' },
      { rowNumber: 5, reason: 'Attended date "next Monday" is not a date (use DD-MM-YYYY)' },
    ]);
    const byRow = new Map(preview.rows.map((r: { rowNumber: number }) => [r.rowNumber, r]));
    expect(byRow.get(2)).toMatchObject({ recipientName: 'Priya Raman', startDate: webinarDay, issuedOn: today, email: STUDENT_EMAIL, student: { id: studentId } });
    expect(byRow.get(3)).toMatchObject({ kind: 'webinar', issuedOn: today, student: null, duplicateOf: null });
    expect(byRow.get(6)).toMatchObject({ duplicateOf: 'row 3' });
    expect(byRow.get(7)).toMatchObject({ kind: 'webinar', field: 'AI & ML', notes: ['Type "Hackathon" not recognised: issued as Webinar'] });
    expect(byRow.get(8)).toMatchObject({ email: null, institution: null });
    expect((await owner.get('/api/v1/certificates/activities').expect(200)).body.data.total).toBe(0);

    await upload(owner, '/api/v1/certificates/activities/preview', Buffer.from('x'), 'old.xls').expect(400);
  });

  it('issues the ready rows as one batch, numbered in sheet order, and never twice', async () => {
    const result = (await upload(owner, '/api/v1/certificates/activities/batches', await sheet()).expect(201)).body.data;
    expect(result).toMatchObject({ issued: 4, duplicates: 1, skipped: 2, batch: { name: 'AI & ML Webinar', issued: 4, withEmail: 3, emailed: 0 } });

    const list = (await owner.get(`/api/v1/certificates/activities?batchId=${result.batch.id}&limit=50`).expect(200)).body.data;
    const items = [...list.items].sort((a, b) => a.referenceNumber.localeCompare(b.referenceNumber));
    expect(items.map((c: { recipientName: string }) => c.recipientName)).toEqual(['Priya Raman', 'Arun Kumar', 'Divya Sree', 'Karthik S']);
    expect(items.every((c: { referenceNumber: string }) => /^CERT-\d{4}-\d{5}$/.test(c.referenceNumber))).toBe(true);
    // Reserved in one go, the references are consecutive, in the sheet's order.
    const numbers = items.map((c: { referenceNumber: string }) => Number(c.referenceNumber.slice(-5)));
    expect(numbers).toEqual(numbers.map((_: number, i: number) => numbers[0]! + i));
    expect(items[0]).toMatchObject({ studentId, studentName: 'Priya Raman', emailStatus: 'not_sent', externalId: 'STU001' });
    expect(items[3]).toMatchObject({ email: null, emailStatus: null });

    const again = await upload(owner, '/api/v1/certificates/activities/batches', await sheet()).expect(422);
    expect(again.body.error.code).toBe('NOTHING_TO_ISSUE');
  });
});

async function certificate(name: string) {
  const list = (await owner.get(`/api/v1/certificates/activities?q=${encodeURIComponent(name)}`).expect(200)).body.data;
  return list.items[0] as { id: string; referenceNumber: string; batchId: string };
}

describe('the certificate', () => {
  it('is a PDF on the design; a batch prints as one PDF, a page each', async () => {
    const arun = await certificate('Arun Kumar');
    const pdf = await owner.agent.get(`/api/v1/certificates/activities/${arun.id}/file`).expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['content-disposition']).toContain(`${arun.referenceNumber}.pdf`);
    const all = await owner.agent.get(`/api/v1/certificates/activities/batches/${arun.batchId}/file`).buffer(true).parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
    expect(all.status).toBe(200);
    const text = (all.body as Buffer).toString('latin1');
    expect(text.startsWith('%PDF')).toBe(true);
    expect(text.match(/\/Type \/Page\b/g)).toHaveLength(4);
    // The artwork is embedded once, not once per page.
    expect(text.match(/\/Subtype \/Image/g)).toHaveLength(1);
    // A batch prints in parts of 300: this one has a single part.
    await owner.agent.get(`/api/v1/certificates/activities/batches/${arun.batchId}/file?part=2`).expect(404);
  });

  it('is checked publicly: in full with the QR code, masked by reference alone, refused once revoked', async () => {
    const arun = await certificate('Arun Kumar');
    const masked = (await request(app).get(`/api/v1/verify/certificates/${arun.referenceNumber}`).expect(200)).body.data;
    expect(masked).toMatchObject({ valid: true, partial: true, kind: 'webinar', studentName: 'A*** K****', field: 'AI & ML', startDate: webinarDay, institution: null });

    // The code is only in the PDF's QR link; the list never shows it.
    expect(JSON.stringify(await owner.get('/api/v1/certificates/activities').expect(200))).not.toContain('verifyCode');
    const code = await qrCode(arun.id);
    const full = (await request(app).get(`/api/v1/verify/certificates/${arun.referenceNumber}?code=${code}`).expect(200)).body.data;
    expect(full).toMatchObject({ valid: true, partial: false, studentName: 'Arun Kumar', institution: 'Anna University' });
    const wrong = (await request(app).get(`/api/v1/verify/certificates/${arun.referenceNumber}?code=abcdef1234`).expect(200)).body.data;
    expect(wrong.partial).toBe(true);

    await owner.post(`/api/v1/certificates/activities/${arun.id}/revoke`, { reason: 'x' }).expect(422);
    const revoked = (await owner.post(`/api/v1/certificates/activities/${arun.id}/revoke`, { reason: 'Issued to the wrong person' }).expect(200)).body.data;
    expect(revoked).toMatchObject({ status: 'revoked', revokeReason: 'Issued to the wrong person' });
    expect((await request(app).get(`/api/v1/verify/certificates/${arun.referenceNumber}`).expect(200)).body.data).toMatchObject({ valid: false, revoked: true });
    expect((await owner.agent.get(`/api/v1/certificates/activities/${arun.id}/file`).expect(409)).body.error.code).toBe('REVOKED');
    await owner.post(`/api/v1/certificates/activities/${arun.id}/revoke`, { reason: 'Twice' }).expect(409);
  });
});

/** The verify code, read back from the database the way the QR link carries it. */
async function qrCode(id: string): Promise<string> {
  const { db } = await import('../src/server/db');
  const { activityCertificates } = await import('../src/server/db/schema');
  const { eq } = await import('drizzle-orm');
  const [row] = await db.select({ code: activityCertificates.verifyCode }).from(activityCertificates).where(eq(activityCertificates.id, id));
  return row!.code;
}

describe('email', () => {
  it('sends each unsent certificate once, with its PDF, and records failures', async () => {
    const batchId = (await certificate('Priya Raman')).batchId;
    const sent: MailMessage[] = [];
    setMailTransport(async (m) => {
      if (m.to[0] === 'divya@example.com') throw new Error('Mailbox unavailable');
      sent.push(m);
      return { messageId: 'test', transport: 'test' };
    });
    const run = (await owner.post('/api/v1/certificates/activities/email', { batchId }).expect(200)).body.data;
    // Arun's was revoked: only Priya's and Divya's are due.
    expect(run).toMatchObject({ sent: 1, failed: 1, remaining: 0, transport: 'test' });
    expect(sent[0]!.to).toEqual([STUDENT_EMAIL]);
    expect(sent[0]!.attachments?.[0]?.filename).toMatch(/^CERT-\d{4}-\d{5}\.pdf$/);
    expect(sent[0]!.text).toContain('/app/verify/CERT-');

    const divya = (await owner.get('/api/v1/certificates/activities?q=Divya').expect(200)).body.data.items[0];
    expect(divya).toMatchObject({ emailStatus: 'failed', emailError: 'Mailbox unavailable' });
    expect((await owner.post('/api/v1/certificates/activities/email', { batchId }).expect(200)).body.data).toMatchObject({ sent: 0, failed: 0, remaining: 0 });

    // A failed one is sent again by choosing it.
    setMailTransport(async (m) => {
      sent.push(m);
      return { messageId: 'test', transport: 'test' };
    });
    expect((await owner.post('/api/v1/certificates/activities/email', { ids: [divya.id], resend: true }).expect(200)).body.data).toMatchObject({ sent: 1, remaining: 0 });
    expect((await owner.get('/api/v1/certificates/activities?q=Divya').expect(200)).body.data.items[0]).toMatchObject({ emailStatus: 'sent', emailError: null });
  });
});

describe('one certificate, typed in', () => {
  it('issues it, refuses the same twice, and refuses dates in the future', async () => {
    const body = { recipientName: 'Meena Iyer', institution: 'Sri Krishna College', kind: 'internship', field: 'Full Stack', startDate: addDays(today, -40), endDate: addDays(today, -10) };
    const created = (await owner.post('/api/v1/certificates/activities', body).expect(201)).body.data;
    expect(created).toMatchObject({ kind: 'internship', issuedOn: today, batchId: null, status: 'issued', emailStatus: null });
    const twice = await owner.post('/api/v1/certificates/activities', body).expect(409);
    expect(twice.body.error.code).toBe('DUPLICATE_CERTIFICATE');
    await owner.post('/api/v1/certificates/activities', { ...body, recipientName: 'Later', startDate: addDays(today, 2), endDate: undefined }).expect(422);
    await owner.post('/api/v1/certificates/activities', { ...body, recipientName: 'Backwards', endDate: addDays(today, -50) }).expect(422);
  });
});

describe('the student portal', () => {
  it('shows a student the certificates matched to them, and only theirs', async () => {
    const mine = (await student.get('/api/v1/portal/certificates/activities').expect(200)).body.data as { id: string; recipientName: string }[];
    expect(mine.map((c) => c.recipientName)).toEqual(['Priya Raman']);
    const pdf = await student.agent.get(`/api/v1/portal/certificates/activities/${mine[0]!.id}/file`).expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    const someoneElse = await certificate('Divya Sree');
    await student.agent.get(`/api/v1/portal/certificates/activities/${someoneElse.id}/file`).expect(404);
    await student.get('/api/v1/certificates/activities').expect(403);
  });
});

describe('the bill signature', () => {
  it('is the built-in signature with the company stamp until one is uploaded', async () => {
    const session = (await owner.get('/api/v1/auth/me').expect(200)).body.data;
    expect(session.institute).toMatchObject({ hasSignature: true, signatureIsDefault: true });
    const image = await owner.agent.get('/api/v1/settings/receipt-images/signature').expect(200);
    expect(image.headers['content-type']).toBe('image/png');

    // Whoever makes bills sees it in the bill preview, without settings access.
    const clerk = await clientWith(app, { permissions: ['bills:generate'] });
    await clerk.agent.get('/api/v1/settings/receipt-images/signature').expect(200);

    const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const uploaded = (await owner.put('/api/v1/settings/receipt-images/signature', { dataUrl: `data:image/png;base64,${PNG}` }).expect(200)).body.data;
    expect(uploaded).toMatchObject({ hasSignature: true, signatureIsDefault: false });
    const back = (await owner.del('/api/v1/settings/receipt-images/signature').expect(200)).body.data;
    expect(back).toMatchObject({ hasSignature: true, signatureIsDefault: true });
  });
});
