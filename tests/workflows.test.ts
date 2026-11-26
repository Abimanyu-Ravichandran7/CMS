/**
 * End-to-end workflow rules found in the logic review:
 *
 *  - only course (and general) enquiries enter the admissions pipeline;
 *    business and CSR enquiries stay as website messages;
 *  - a returning candidate is told about a new vacancy's assessment;
 *  - deleting an application removes its interviews and invitations;
 *  - an application can end as "selected", which candidates never see;
 *  - the answer key is shown only to those who may edit assessments;
 *  - an archived assessment cannot be started;
 *  - walk-in bills count in the financial reports (and net cash flow);
 *  - a bill cannot be dated in the future;
 *  - candidate logins are listed (and manageable) under Staff & permissions.
 */

import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/server/db';
import { candidateAssessments, hiringInterviews, leads } from '../src/server/db/schema';
import { setMailTransport, type MailMessage } from '../src/server/services/mailer';
import { bootstrap, clientWith, ownerClient, type Client } from './support';

let app: Awaited<ReturnType<typeof bootstrap>>;
let owner: Client;
const mail: MailMessage[] = [];
let n = 0;

const phone = () => `9${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`;
const email = (tag: string) => `${tag}${++n}-${Date.now()}@example.com`;

function apply(fields: Record<string, string>) {
  let req = request(app).post('/api/v1/public/applications');
  for (const [k, v] of Object.entries({ declaration: 'true', ...fields })) req = req.field(k, v);
  return req;
}

async function candidateSession(address: string, password: string) {
  const agent = request.agent(app);
  const csrf = (await agent.get('/api/v1/auth/csrf').expect(200)).body.data.csrfToken as string;
  await agent.post('/api/v1/auth/login').set('X-CSRF-Token', csrf).send({ email: address, password }).expect(200);
  return { agent, csrf };
}

const paper = {
  title: 'Workflow test',
  durationMinutes: 10,
  passPercent: 50,
  questions: [{ text: '1 + 1 = ?', marks: 1, options: [{ text: '2', isCorrect: true }, { text: '3' }] }],
};

async function publishedAssessment(): Promise<string> {
  const id = (await owner.post('/api/v1/recruitment/assessments', paper).expect(201)).body.data.id;
  await owner.post(`/api/v1/recruitment/assessments/${id}/status`, { status: 'published' }).expect(200);
  return id;
}

async function applicationId(address: string): Promise<string> {
  return (await owner.get(`/api/v1/cms/applications?search=${address}`).expect(200)).body.data.applications[0]._id;
}

beforeAll(async () => {
  app = await bootstrap();
  owner = await ownerClient(app);
  setMailTransport(async (m) => {
    mail.push(m);
    return { messageId: `test-${mail.length}`, transport: 'test' };
  });
});

afterAll(() => setMailTransport(null));

describe('which website enquiries enter the admissions pipeline', () => {
  // Exact phone match (the leads search is deliberately broad).
  const leadsFor = async (number: string) => await db.select().from(leads).where(eq(leads.phoneNormalized, number)).all();

  it('course and general enquiries become leads; business and CSR enquiries do not', async () => {
    const course = phone();
    await request(app).post('/api/v1/public/contact').send({ name: 'Course Seeker', email: email('c'), phone: course, interest: 'learning', subject: 'B.Sc 2024', message: 'Data course?' }).expect(201);
    const [lead] = await leadsFor(course);
    const detail = (await owner.get(`/api/v1/leads/${lead!.id}`).expect(200)).body.data;
    expect(detail.notes).toContain('Qualification: B.Sc 2024');

    const general = phone();
    await request(app).post('/api/v1/public/contact').send({ name: 'General Ask', email: email('g'), phone: general, interest: 'other', message: 'Hello' }).expect(201);
    expect(await leadsFor(general)).toHaveLength(1);

    const company = phone();
    const companyEmail = email('b');
    await request(app).post('/api/v1/public/contact').send({ name: 'Company Buyer', email: companyEmail, phone: company, interest: 'business', subject: 'Acme Pvt Ltd', message: 'Need a CRM' }).expect(201);
    expect(await leadsFor(company)).toHaveLength(0);
    const [message] = (await owner.get(`/api/v1/cms/messages?search=${companyEmail}`).expect(200)).body.data.messages;
    expect(message).toMatchObject({ interest: 'business', subject: 'Acme Pvt Ltd', leadId: null });

    const csr = phone();
    await request(app).post('/api/v1/public/contact').send({ name: 'CSR Partner', email: email('s'), phone: csr, interest: 'csr', message: 'Partnership' }).expect(201);
    expect(await leadsFor(csr)).toHaveLength(0);
  });

  it('course brochures become leads; business brochures do not', async () => {
    const course = phone();
    await request(app).post('/api/v1/public/contact').send({ name: 'Brochure One', email: email('bc'), phone: course, source: 'brochure', category: 'learning', resource: 'Full Stack' }).expect(201);
    expect(await leadsFor(course)).toHaveLength(1);
    const business = phone();
    await request(app).post('/api/v1/public/contact').send({ name: 'Brochure Two', email: email('bb'), phone: business, source: 'brochure', category: 'business', resource: 'CRM Setup' }).expect(201);
    expect(await leadsFor(business)).toHaveLength(0);
  });
});

describe('recruitment workflow', () => {
  it('tells a returning candidate about a new vacancy\'s assessment', async () => {
    const assessmentId = await publishedAssessment();
    const job = (await owner.post('/api/v1/cms/careers', { title: `Returning Role ${Date.now()}`, status: 'published', assessmentId }).expect(201)).body.data.job;
    const address = email('ret');
    const mobile = phone();
    await apply({ name: 'Returning One', email: address, phone: mobile }).expect(201);
    const before = mail.length;
    await apply({ name: 'Returning One', email: address, phone: mobile, jobSlug: job.slug }).expect(201);
    const sent = mail.slice(before).filter((m) => m.to.includes(address));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.subject).toMatch(/assessment/i);
    expect(sent[0]!.text).toContain('Start assessment');
    // A portal login: no private link in the email.
    expect(sent[0]!.text).not.toContain('/careers/assessment?t=');
  });

  it('removes interviews and invitations with a deleted application, and supports the selected outcome', async () => {
    const address = email('del');
    const mobile = phone();
    await apply({ name: 'Deleted Later', email: address, phone: mobile }).expect(201);
    const id = await applicationId(address);
    await owner.post(`/api/v1/recruitment/applications/${id}/interviews`, { roundName: 'HR', scheduledAt: '2026-12-10T05:00:00.000Z' }).expect(201);
    await owner.post(`/api/v1/recruitment/applications/${id}/assessments`, { assessmentId: await publishedAssessment(), email: false }).expect(201);

    // Selected: the office sees it; the candidate does not.
    expect((await owner.post(`/api/v1/cms/applications/${id}/status`, { status: 'selected' }).expect(200)).body.data.application.status).toBe('selected');
    const { agent } = await candidateSession(address, mobile);
    const overview = (await agent.get('/api/v1/candidate/overview').expect(200)).body.data;
    expect(overview.applications[0].status).toBe('Under review');

    await owner.del(`/api/v1/cms/applications/${id}`).expect(204);
    expect(await db.select().from(hiringInterviews).where(eq(hiringInterviews.applicationId, id)).all()).toHaveLength(0);
    expect(await db.select().from(candidateAssessments).where(eq(candidateAssessments.applicationId, id)).all()).toHaveLength(0);
  });

  it('shows the answer key only to those who may edit assessments', async () => {
    const id = await publishedAssessment();
    const viewer = await clientWith(app, { permissions: ['applications:read'] });
    const seen = (await viewer.get(`/api/v1/recruitment/assessments/${id}`).expect(200)).body.data;
    expect(JSON.stringify(seen)).not.toContain('isCorrect');
    expect(JSON.stringify((await viewer.get('/api/v1/recruitment/assessments').expect(200)).body.data)).not.toContain('isCorrect');
    const editor = (await owner.get(`/api/v1/recruitment/assessments/${id}`).expect(200)).body.data;
    expect(editor.questions[0].options[0].isCorrect).toBe(true);
  });

  it('closes an assessment that was archived before the candidate started it', async () => {
    const assessmentId = await publishedAssessment();
    const address = email('arch');
    const mobile = phone();
    await apply({ name: 'Archived Paper', email: address, phone: mobile }).expect(201);
    const id = await applicationId(address);
    const invite = (await owner.post(`/api/v1/recruitment/applications/${id}/assessments`, { assessmentId, email: false }).expect(201)).body.data.invitation;
    await owner.post(`/api/v1/recruitment/assessments/${assessmentId}/status`, { status: 'archived' }).expect(200);

    const { agent, csrf } = await candidateSession(address, mobile);
    const [a] = (await agent.get('/api/v1/candidate/overview').expect(200)).body.data.assessments;
    expect(a.status).toBe('expired');
    await agent.post(`/api/v1/candidate/assessments/${invite.id}/start`).set('X-CSRF-Token', csrf).expect(410);
  });

  it('lists candidate logins under Staff & permissions, where the owner can switch one off', async () => {
    const address = email('staff');
    const mobile = phone();
    await apply({ name: 'Listed Candidate', email: address, phone: mobile }).expect(201);
    const office = (await owner.get('/api/v1/users').expect(200)).body.data as { email: string }[];
    expect(office.map((u) => u.email)).not.toContain(address);
    const candidates = (await owner.get('/api/v1/users?accountType=candidate').expect(200)).body.data as { id: string; email: string }[];
    const listed = candidates.find((u) => u.email === address)!;
    expect(listed).toBeTruthy();
    await owner.post(`/api/v1/users/${listed.id}/deactivate`).expect(200);
    const agent = request.agent(app);
    const csrf = (await agent.get('/api/v1/auth/csrf').expect(200)).body.data.csrfToken as string;
    const res = await agent.post('/api/v1/auth/login').set('X-CSRF-Token', csrf).send({ email: address, password: mobile });
    expect(res.status).toBe(403);
  });
});

describe('bills in the money workflow', () => {
  const bill = (overrides: Record<string, unknown> = {}) => ({ billDate: '2026-11-02', payerName: 'Walk In', feeHeads: [{ head: 'others', amountMinor: 120_000 }], method: 'upi', ...overrides });

  it('counts walk-in bills in the financial report and net cash flow, not cancelled ones', async () => {
    const summary = async () => (await owner.get('/api/v1/reports/summary?period=custom&from=2026-11-01&to=2026-11-03').expect(200)).body.data.summary.finance;
    const before = await summary();
    await owner.post('/api/v1/bills', bill()).expect(201);
    const cancelled = (await owner.post('/api/v1/bills', bill({ payerName: 'Cancelled Bill' })).expect(201)).body.data;
    await owner.post(`/api/v1/bills/${cancelled.id}/cancel`, { reason: 'Mistake' }).expect(200);
    const after = await summary();
    expect(after.walkInBillsMinor.current - before.walkInBillsMinor.current).toBe(120_000);
    expect(after.netCashFlowMinor.current - before.netCashFlowMinor.current).toBe(120_000);
  });

  it('refuses a bill dated in the future', async () => {
    await owner.post('/api/v1/bills', bill({ billDate: '2099-01-01' })).expect(422);
  });
});
