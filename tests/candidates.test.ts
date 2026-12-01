/**
 * Candidate logins from the careers form (the owner's decision: username =
 * email, password = mobile number), the candidate portal, and the rules that
 * keep it safe: a later form never changes a password, a staff/student email
 * never gets a candidate login, candidates reach nothing else, and they never
 * see assessment results.
 */

import request from 'supertest';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/server/db';
import { users } from '../src/server/db/schema';
import { bootstrap, clientWith, ownerClient, TEST_PASSWORD, type Client } from './support';
import { first } from '../src/server/db/query';

let app: Awaited<ReturnType<typeof bootstrap>>;
let owner: Client;
let n = 0;

const uniquePhone = () => `9${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`;

function apply(fields: Record<string, string>) {
  let req = request(app).post('/api/v1/public/applications');
  for (const [k, v] of Object.entries({ declaration: 'true', ...fields })) req = req.field(k, v);
  return req;
}

async function candidateSession(email: string, password: string, assessmentId?: string) {
  const agent = request.agent(app);
  const csrf = (await agent.get('/api/v1/auth/csrf').expect(200)).body.data.csrfToken as string;
  const res = await agent
    .post('/api/v1/auth/login')
    .set('X-CSRF-Token', csrf)
    .send({ email, password, portal: 'interview', ...(assessmentId ? { assessmentId } : {}) });
  return { agent, csrf, res };
}

const paper = {
  title: 'Trainer screening',
  durationMinutes: 15,
  passPercent: 50,
  questions: [
    { text: '2 + 2 = ?', marks: 1, options: [{ text: '4', isCorrect: true }, { text: '5' }] },
    { text: 'HTML stands for?', marks: 1, options: [{ text: 'HyperText Markup Language', isCorrect: true }, { text: 'Hot Mail' }] },
  ],
};

beforeAll(async () => {
  app = await bootstrap();
  owner = await ownerClient(app);
});

describe('candidate login from the careers form', () => {
  it('signs in with the email and the mobile number, typed any usual way', async () => {
    n += 1;
    const email = `Cand${n}.${Date.now()}@Example.com`;
    const phone = uniquePhone();
    await apply({ name: 'Meena R', email, phone }).expect(201);

    const user = first(await db.select().from(users).where(eq(users.email, email.toLowerCase())));
    expect(user).toMatchObject({ accountType: 'candidate', isActive: true, mustChangePassword: false, permissions: [] });

    const plain = await candidateSession(email.toLowerCase(), phone);
    expect(plain.res.status).toBe(200);
    expect(plain.res.body.data.user).toMatchObject({ accountType: 'candidate', permissions: [] });
    const spaced = await candidateSession(email.toLowerCase(), `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`);
    expect(spaced.res.status).toBe(200);
    expect((await candidateSession(email.toLowerCase(), '0000000000')).res.status).toBe(401);
  });

  it('never changes the password from a later form, and links the new application to the same login', async () => {
    n += 1;
    const email = `repeat${n}-${Date.now()}@example.com`;
    const first = uniquePhone();
    await apply({ name: 'Repeat Person', email, phone: first }).expect(201);
    // Someone else types the same email with their own number:
    const other = uniquePhone();
    await apply({ name: 'Somebody Else', email, phone: other }).expect(201);

    expect((await candidateSession(email, first)).res.status).toBe(200);
    expect((await candidateSession(email, other)).res.status).toBe(401);
    const { agent } = await candidateSession(email, first);
    const overview = (await agent.get('/api/v1/candidate/overview').expect(200)).body.data;
    expect(overview.applications).toHaveLength(2);
  });

  it('leaves staff, faculty and student accounts untouched, and tells HR', async () => {
    const staff = await clientWith(app, { permissions: ['leads:read'] });
    const before = first(await db.select({ hash: users.passwordHash, type: users.accountType }).from(users).where(eq(users.id, staff.user.id)));
    const phone = uniquePhone();
    await apply({ name: 'Pretender', email: staff.user.email, phone }).expect(201);

    const after = first(await db.select({ hash: users.passwordHash, type: users.accountType }).from(users).where(eq(users.id, staff.user.id)));
    expect(after).toEqual(before);
    expect((await candidateSession(staff.user.email, phone)).res.status).toBe(401);
    expect((await candidateSession(staff.user.email, TEST_PASSWORD)).res.status).toBe(200);
    expect(JSON.stringify((await owner.get('/api/v1/notifications').expect(200)).body.data)).toContain('no candidate login created');
  });

  it('keeps a candidate out of everything but their own portal', async () => {
    n += 1;
    const email = `fence${n}-${Date.now()}@example.com`;
    const phone = uniquePhone();
    await apply({ name: 'Fenced In', email, phone }).expect(201);
    const { agent } = await candidateSession(email, phone);
    await agent.get('/api/v1/candidate/overview').expect(200);
    await agent.get('/api/v1/leads').expect(403);
    await agent.get('/api/v1/cms/applications').expect(403);
    await agent.get('/api/v1/recruitment/assessments').expect(403);
    await agent.get('/api/v1/portal/overview').expect(403);
    await agent.get('/api/v1/users').expect(403);
    // And staff cannot use the candidate portal.
    await owner.get('/api/v1/candidate/overview').expect(403);
  });
});

describe('assessments in the candidate portal', () => {
  it('gives a vacancy\'s assessment to every applicant, to start from the portal, with no result shown', async () => {
    const assessmentId = (await owner.post('/api/v1/recruitment/assessments', paper).expect(201)).body.data.id;
    await owner.post('/api/v1/cms/careers', { title: 'Needs a draft test', assessmentId: 'no-such-test' }).expect(400);
    await owner.post(`/api/v1/recruitment/assessments/${assessmentId}/status`, { status: 'published' }).expect(200);
    const job = (await owner.post('/api/v1/cms/careers', { title: `Web Trainer ${Date.now()}`, status: 'published', assessmentId }).expect(201)).body.data.job;

    n += 1;
    const email = `taker${n}-${Date.now()}@example.com`;
    const phone = uniquePhone();
    await apply({ name: 'Test Taker', email, phone, jobSlug: job.slug }).expect(201);
    const { agent, csrf } = await candidateSession(email, phone);

    const overview = (await agent.get('/api/v1/candidate/overview').expect(200)).body.data;
    expect(overview.applications[0]).toMatchObject({ jobTitle: job.title, status: 'Received' });
    const [assessment] = overview.assessments;
    expect(assessment).toMatchObject({ status: 'invited', title: 'Trainer screening', questionCount: 2 });

    const sheet = (await agent.post(`/api/v1/candidate/assessments/${assessment.id}/start`).set('X-CSRF-Token', csrf).expect(200)).body.data;
    expect(JSON.stringify(sheet)).not.toMatch(/isCorrect|correctOption/);
    for (const q of sheet.questions) {
      await agent.post(`/api/v1/candidate/assessments/${assessment.id}/answer`).set('X-CSRF-Token', csrf).send({ questionId: q.id, optionId: q.options[0].id }).expect(200);
    }
    const submitted = (await agent.post(`/api/v1/candidate/assessments/${assessment.id}/submit`).set('X-CSRF-Token', csrf).expect(200)).body.data;
    expect(submitted).toEqual({ submitted: true });

    const later = (await agent.get('/api/v1/candidate/overview').expect(200)).body.data;
    expect(later.assessments[0].status).toBe('submitted');
    expect(JSON.stringify(later)).not.toMatch(/score|passed|percent|feedback|rating/);

    // The office sees the result.
    const [application] = (await owner.get(`/api/v1/cms/applications?search=${email}`).expect(200)).body.data.applications;
    const [graded] = (await owner.get(`/api/v1/recruitment/applications/${application._id}`).expect(200)).body.data.assessments;
    expect(graded).toMatchObject({ status: 'submitted', score: 2, totalMarks: 2, passed: true });
  });

  it('shows neutral statuses and no interview feedback, and only the candidate\'s own assessments', async () => {
    n += 1;
    const email = `neutral${n}-${Date.now()}@example.com`;
    const phone = uniquePhone();
    await apply({ name: 'Neutral Status', email, phone }).expect(201);
    const [application] = (await owner.get(`/api/v1/cms/applications?search=${email}`).expect(200)).body.data.applications;
    const round = (await owner.post(`/api/v1/recruitment/applications/${application._id}/interviews`, { roundName: 'Technical', scheduledAt: '2026-12-05T05:00:00.000Z', mode: 'video', location: 'https://meet.example/x' }).expect(201)).body.data;
    await owner.patch(`/api/v1/recruitment/interviews/${round.id}`, { result: 'failed', rating: 2, feedback: 'Weak basics' }).expect(200);
    await owner.post(`/api/v1/cms/applications/${application._id}/status`, { status: 'rejected' }).expect(200);

    const { agent, csrf } = await candidateSession(email, phone);
    const overview = (await agent.get('/api/v1/candidate/overview').expect(200)).body.data;
    expect(overview.applications[0].status).toBe('Under review');
    expect(overview.interviews[0]).toMatchObject({ roundName: 'Technical', mode: 'video', location: 'https://meet.example/x' });
    expect(JSON.stringify(overview)).not.toMatch(/Weak basics|failed|rating/);

    // Someone else's assessment id answers "not found".
    const assessmentId = (await owner.post('/api/v1/recruitment/assessments', paper).expect(201)).body.data.id;
    await owner.post(`/api/v1/recruitment/assessments/${assessmentId}/status`, { status: 'published' }).expect(200);
    n += 1;
    const otherEmail = `other${n}-${Date.now()}@example.com`;
    await apply({ name: 'Other Person', email: otherEmail, phone: uniquePhone() }).expect(201);
    const [otherApp] = (await owner.get(`/api/v1/cms/applications?search=${otherEmail}`).expect(200)).body.data.applications;
    const invite = (await owner.post(`/api/v1/recruitment/applications/${otherApp._id}/assessments`, { assessmentId, email: false }).expect(201)).body.data.invitation;
    await agent.post(`/api/v1/candidate/assessments/${invite.id}/start`).set('X-CSRF-Token', csrf).expect(404);
  });

  it('caps candidate credentials at 2 logins and assigns a selected assessment module on sign-in', async () => {
    const assessmentId = (await owner.post('/api/v1/recruitment/assessments', { ...paper, title: 'Module Select Test', topic: 'SQL' }).expect(201)).body.data.id;
    await owner.post(`/api/v1/recruitment/assessments/${assessmentId}/status`, { status: 'published' }).expect(200);

    const modules = (await request(app).get('/api/v1/public/assessment/modules').expect(200)).body.data as { id: string; title: string }[];
    expect(modules.some((m) => m.id === assessmentId)).toBe(true);

    n += 1;
    const email = `twologins${n}-${Date.now()}@example.com`;
    const phone = uniquePhone();
    await apply({ name: 'Twice Only', email, phone }).expect(201);

    const firstLogin = await candidateSession(email, phone, assessmentId);
    expect(firstLogin.res.status).toBe(200);
    const selectedInviteId = firstLogin.res.body.data.selectedAssessmentId as string;
    expect(selectedInviteId).toBeTruthy();

    // 2nd login succeeds and reuses the selected module invitation.
    const secondLogin = await candidateSession(email, phone, assessmentId);
    expect(secondLogin.res.status).toBe(200);
    expect(secondLogin.res.body.data.selectedAssessmentId).toBe(selectedInviteId);

    // 3rd login is refused for this credential.
    const thirdLogin = await candidateSession(email, phone, assessmentId);
    expect(thirdLogin.res.status).toBe(403);
    expect(thirdLogin.res.body.error.code).toBe('LOGIN_LIMIT_REACHED');
  });
});
