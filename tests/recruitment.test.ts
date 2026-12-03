/**
 * Recruitment after a job application: interview rounds with feedback, and
 * online assessments taken through a private link and graded on the server
 * (replacing the Interview Portal, whose browser-side scoring could be
 * forged and marked every candidate as failed).
 */

import request from 'supertest';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../src/server/db';
import { candidateAssessments } from '../src/server/db/schema';
import { importInterviewPortal, PORTAL_TOPICS, seedPortalTopics } from '../src/server/modules/recruitment/legacyImport';
import { bootstrap, clientWith, ownerClient, type Client } from './support';

let app: Awaited<ReturnType<typeof bootstrap>>;
let owner: Client;
let hr: Client;
let n = 0;

const phone = () => `97${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

async function application(): Promise<string> {
  n += 1;
  const email = `candidate${n}-${Date.now()}@example.com`;
  await request(app).post('/api/v1/public/applications').field('name', `Candidate ${n}`).field('email', email).field('phone', phone()).field('declaration', 'true').expect(201);
  return (await hr.get(`/api/v1/cms/applications?search=${email}`).expect(200)).body.data.applications[0]._id;
}

const paper = {
  title: 'Python basics',
  topic: 'Python trainer',
  instructions: 'Answer every question.',
  durationMinutes: 10,
  passPercent: 60,
  questions: [
    { text: 'len("abc") returns?', marks: 2, options: [{ text: '3', isCorrect: true }, { text: '2' }] },
    { text: 'Which keyword defines a function?', marks: 1, options: [{ text: 'func' }, { text: 'def', isCorrect: true }, { text: 'fn' }] },
  ],
};

async function publishedPaper(): Promise<string> {
  const id = (await hr.post('/api/v1/recruitment/assessments', paper).expect(201)).body.data.id;
  await hr.post(`/api/v1/recruitment/assessments/${id}/status`, { status: 'published' }).expect(200);
  return id;
}

const candidate = (path: string, body: Record<string, unknown>) => request(app).post(`/api/v1/public/assessment/${path}`).send(body);

beforeAll(async () => {
  app = await bootstrap();
  owner = await ownerClient(app);
  hr = await clientWith(app, { permissions: ['applications:read', 'applications:write', 'jobPostings:read'] });
});

describe('interview rounds', () => {
  it('schedules numbered rounds, notifies the interviewer, and records feedback', async () => {
    const id = await application();
    const interviewer = await clientWith(app, { permissions: ['leads:read'] });
    const first = (await hr.post(`/api/v1/recruitment/applications/${id}/interviews`, { roundName: 'Technical', scheduledAt: '2026-12-01T05:00:00.000Z', mode: 'video', location: 'https://meet.example/abc', interviewerId: interviewer.user.id }).expect(201)).body.data;
    const second = (await hr.post(`/api/v1/recruitment/applications/${id}/interviews`, { roundName: 'HR', scheduledAt: '2026-12-02T05:00:00.000Z' }).expect(201)).body.data;
    expect([first.roundNumber, second.roundNumber]).toEqual([1, 2]);
    expect(first.attendanceStatus).toBe('interview_scheduled');
    expect(second.attendanceStatus).toBe('interview_scheduled');

    // Scheduling moves the application along; the interviewer hears about it.
    expect((await hr.get(`/api/v1/cms/applications/${id}`).expect(200)).body.data.application.status).toBe('scheduled');
    expect(JSON.stringify((await interviewer.get('/api/v1/notifications').expect(200)).body.data)).toContain('Interview: Candidate');

    const rescheduled = (await hr.patch(`/api/v1/recruitment/interviews/${second.id}`, { attendanceStatus: 'interview_rescheduled' }).expect(200)).body.data;
    expect(rescheduled.attendanceStatus).toBe('interview_rescheduled');

    const done = (await hr.patch(`/api/v1/recruitment/interviews/${first.id}`, { result: 'passed', rating: 4, feedback: 'Solid fundamentals' }).expect(200)).body.data;
    expect(done).toMatchObject({ result: 'passed', attendanceStatus: 'interview_attended', rating: 4, feedback: 'Solid fundamentals' });
    await hr.patch(`/api/v1/recruitment/interviews/${first.id}`, { rating: 9 }).expect(422);

    const view = (await hr.get(`/api/v1/recruitment/applications/${id}`).expect(200)).body.data;
    expect(view.interviews.map((i: { roundName: string }) => i.roundName)).toEqual(['Technical', 'HR']);
    expect(view.interviews[0].interviewerName).toBe(interviewer.user.name);
  });

  it('lists career applications straight in the new enquiry picker (with or without assessments)', async () => {
    const paperId = await publishedPaper();
    const submittedApp = await application();
    const directApp = await application();

    const submittedInvite = (await hr.post(`/api/v1/recruitment/applications/${submittedApp}/assessments`, { assessmentId: paperId, email: false }).expect(201)).body.data;
    await hr.post(`/api/v1/recruitment/applications/${directApp}/assessments`, { assessmentId: paperId, email: false }).expect(201);

    const token = new URL(submittedInvite.link).searchParams.get('t')!;
    await candidate('start', { token }).expect(200);
    await candidate('submit', { token }).expect(200);

    const counsellor = await clientWith(app, { permissions: ['leads:read', 'leads:write'] });
    const rows = (await counsellor.get('/api/v1/recruitment/completed-candidates').expect(200)).body.data as {
      applicationId: string;
      assessmentTitle: string | null;
      appliedAt?: string;
    }[];
    const withTest = rows.find((r) => r.applicationId === submittedApp);
    const direct = rows.find((r) => r.applicationId === directApp);
    expect(withTest).toBeTruthy();
    expect(withTest?.assessmentTitle).toBe('Python basics');
    expect(direct).toBeTruthy();
    expect(direct?.assessmentTitle).toBeNull();
    expect(direct?.appliedAt).toBeTruthy();
  });

  it('is HR work: reading applications is not enough to schedule', async () => {
    const id = await application();
    const reader = await clientWith(app, { permissions: ['applications:read'] });
    await reader.get(`/api/v1/recruitment/applications/${id}`).expect(200);
    await reader.post(`/api/v1/recruitment/applications/${id}/interviews`, { roundName: 'X', scheduledAt: '2026-12-01T05:00:00.000Z' }).expect(403);
    await request(app).get(`/api/v1/recruitment/applications/${id}`).expect(401);
  });
});

describe('assessments', () => {
  it('keeps a published paper fixed and refuses one without exactly one correct option', async () => {
    const bad = { ...paper, questions: [{ text: 'Q', options: [{ text: 'a', isCorrect: true }, { text: 'b', isCorrect: true }] }] };
    await hr.post('/api/v1/recruitment/assessments', bad).expect(422);
    const empty = (await hr.post('/api/v1/recruitment/assessments', { title: 'Empty' }).expect(201)).body.data.id;
    await hr.post(`/api/v1/recruitment/assessments/${empty}/status`, { status: 'published' }).expect(422);

    const id = await publishedPaper();
    await hr.put(`/api/v1/recruitment/assessments/${id}`, paper).expect(409);
    const copy = (await hr.post(`/api/v1/recruitment/assessments/${id}/copy`).expect(201)).body.data;
    expect(copy).toMatchObject({ status: 'draft', totalMarks: 3 });
  });

  it('lets a candidate take the test through the link, graded on the server', async () => {
    const id = await application();
    const assessmentId = await publishedPaper();
    const invite = (await hr.post(`/api/v1/recruitment/applications/${id}/assessments`, { assessmentId, days: 3 }).expect(201)).body.data;
    expect(invite.link).toMatch(/\/careers\/assessment\?t=[\w-]{20,}$/);
    expect(invite.emailed).toBe(true);
    const token = new URL(invite.link).searchParams.get('t')!;

    const landing = (await candidate('open', { token }).expect(200)).body.data;
    expect(landing).toMatchObject({ status: 'invited', title: 'Python basics', questionCount: 2, durationMinutes: 10 });

    const sheet = (await candidate('start', { token }).expect(200)).body.data;
    expect(sheet.questions).toHaveLength(2);
    // The correct answers never reach the candidate.
    expect(JSON.stringify(sheet)).not.toContain('correct');
    expect(JSON.stringify(sheet)).not.toContain('isCorrect');

    const lenQ = sheet.questions.find((q: { text: string }) => q.text.startsWith('len'));
    const defQ = sheet.questions.find((q: { text: string }) => q.text.startsWith('Which'));
    await candidate('answer', { token, questionId: lenQ.id, optionId: lenQ.options.find((o: { text: string }) => o.text === '3').id }).expect(200);
    await candidate('answer', { token, questionId: defQ.id, optionId: defQ.options.find((o: { text: string }) => o.text === 'fn').id }).expect(200);
    await candidate('answer', { token, questionId: defQ.id, optionId: 'not-an-option' }).expect(400);

    // A refresh resumes the same attempt with the saved answers.
    const resumed = (await candidate('start', { token }).expect(200)).body.data;
    expect(Object.keys(resumed.answers)).toHaveLength(2);

    // The candidate learns only that it was submitted: results stay with the office.
    const result = (await candidate('submit', { token }).expect(200)).body.data;
    expect(result).toEqual({ submitted: true });
    const after = (await candidate('open', { token }).expect(200)).body.data;
    expect(after.status).toBe('submitted');
    expect(JSON.stringify(after)).not.toMatch(/score|passed|percent/);
    await candidate('answer', { token, questionId: defQ.id, optionId: defQ.options[1].id }).expect(409);

    const view = (await hr.get(`/api/v1/recruitment/applications/${id}`).expect(200)).body.data.assessments[0];
    expect(view).toMatchObject({ status: 'submitted', score: 2, passed: true });
    expect(view.answers.filter((a: { correct: boolean }) => a.correct)).toHaveLength(1);
  });

  it('grades what was saved when time runs out, and refuses unknown or expired links', async () => {
    const id = await application();
    const assessmentId = await publishedPaper();
    const token = new URL((await hr.post(`/api/v1/recruitment/applications/${id}/assessments`, { assessmentId, email: false }).expect(201)).body.data.link).searchParams.get('t')!;
    const sheet = (await candidate('start', { token }).expect(200)).body.data;
    const lenQ = sheet.questions.find((q: { text: string }) => q.text.startsWith('len'));
    await candidate('answer', { token, questionId: lenQ.id, optionId: lenQ.options.find((o: { text: string }) => o.text === '3').id }).expect(200);

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 11 * 60_000);
    try {
      await candidate('answer', { token, questionId: lenQ.id, optionId: lenQ.options[1].id }).expect(409);
      const landing = (await candidate('open', { token }).expect(200)).body.data;
      expect(landing.status).toBe('submitted');
      const [graded] = (await hr.get(`/api/v1/recruitment/applications/${id}`).expect(200)).body.data.assessments;
      expect(graded).toMatchObject({ score: 2, autoSubmitted: true });
    } finally {
      vi.useRealTimers();
    }

    await candidate('open', { token: 'x'.repeat(32) }).expect(404);

    const late = new URL((await hr.post(`/api/v1/recruitment/applications/${id}/assessments`, { assessmentId, days: 1, email: false }).expect(201)).body.data.link).searchParams.get('t')!;
    await db.update(candidateAssessments).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(candidateAssessments.status, 'invited'));
    expect((await candidate('open', { token: late }).expect(200)).body.data.status).toBe('expired');
    await candidate('start', { token: late }).expect(410);
  });

  it('does not let an owner-less visitor read papers or results', async () => {
    await request(app).get('/api/v1/recruitment/assessments').expect(401);
    const editor = await clientWith(app, { permissions: ['website:read', 'website:write'] });
    await editor.get('/api/v1/recruitment/assessments').expect(403);
    await owner.get('/api/v1/recruitment/assessments').expect(200);
  });
});

describe('candidates from the old Interview Portal', () => {
  it('arrive once as applications, without the unreliable results', async () => {
    const rows = [
      { candidate_id: 'CAND-1A2B3C4D', first_name: 'Portal', last_name: 'Person', email: 'portal.person@example.com', mobile: '9876512345', qualification: 'B.Sc', assessment: 'python', created_at: '2025-08-01 10:00:00' },
      { candidate_id: 'CAND-BAD', first_name: 'No Phone', email: 'nophone@example.com', mobile: 'n/a' },
    ];
    expect(await importInterviewPortal(rows)).toEqual({ imported: 1, alreadyThere: 0, invalid: 1 });
    expect(await importInterviewPortal(rows)).toMatchObject({ imported: 0, alreadyThere: 1 });
    const [a] = (await hr.get('/api/v1/cms/applications?search=portal.person@example.com').expect(200)).body.data.applications;
    expect(a).toMatchObject({ name: 'Portal Person', status: 'new' });
    expect(a.notes).toContain('not imported');
  });
});

describe('the Interview Portal topics', () => {
  it('arrive as eight empty drafts, once, ready for HR to fill and publish', async () => {
    expect(await seedPortalTopics()).toEqual({ created: 8, existing: 0 });
    expect(await seedPortalTopics()).toEqual({ created: 0, existing: 8 });
    const list = (await hr.get('/api/v1/recruitment/assessments').expect(200)).body.data as { title: string; status: string; questions: unknown[]; durationMinutes: number }[];
    for (const topic of PORTAL_TOPICS) {
      const draft = list.find((a) => a.title === `${topic} assessment`);
      expect(draft).toMatchObject({ status: 'draft', questions: [], durationMinutes: 20 });
    }
    // An empty draft cannot be published (and so never reaches a candidate).
    const html = list.find((a) => a.title === 'HTML assessment') as unknown as { id: string };
    await hr.post(`/api/v1/recruitment/assessments/${html.id}/status`, { status: 'published' }).expect(422);
  });
});
