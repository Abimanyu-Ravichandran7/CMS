/**
 * The interviewer's dashboard: each interviewer sees and answers only the
 * rounds assigned to them, with the candidate details needed to interview
 * (not HR's notes or family details), and their feedback reaches HR.
 */

import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/server/db';
import { auditLogs, jobApplications } from '../src/server/db/schema';
import { bootstrap, clientWith, type Client } from './support';

let app: Awaited<ReturnType<typeof bootstrap>>;
let hr: Client;
let n = 0;

const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
const phone = () => `96${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

async function application(withResume = false): Promise<string> {
  n += 1;
  const email = `interviewee${n}-${Date.now()}@example.com`;
  let req = request(app)
    .post('/api/v1/public/applications')
    .field('name', `Interviewee ${n}`)
    .field('email', email)
    .field('phone', phone())
    .field('declaration', 'true')
    .field('qualification', 'M.Sc. Computer Science')
    .field('fatherName', 'Private Name')
    .field('address', '12 Private Street');
  if (withResume) req = req.attach('resume', PDF, 'cv.pdf');
  await req.expect(201);
  const id = (await hr.get(`/api/v1/cms/applications?search=${email}`).expect(200)).body.data.applications[0]._id as string;
  await db.update(jobApplications).set({ notes: 'HR only: salary expectation high' }).where(eq(jobApplications.id, id)).run();
  return id;
}

const schedule = async (applicationId: string, interviewerId: string, when = '2027-01-15T05:00:00.000Z') =>
  (await hr.post(`/api/v1/recruitment/applications/${applicationId}/interviews`, { roundName: 'Technical', scheduledAt: when, mode: 'phone', interviewerId }).expect(201)).body.data as { id: string };

beforeAll(async () => {
  app = await bootstrap();
  hr = await clientWith(app, { permissions: ['applications:read', 'applications:write', 'jobPostings:read', 'interviews:feedback'] });
});

describe('My interviews', () => {
  it('shows each interviewer only their own rounds, with what they need to interview', async () => {
    const mine = await clientWith(app, { permissions: ['interviews:feedback'] });
    const other = await clientWith(app, { permissions: ['interviews:feedback'] });
    const appA = await application(true);
    const appB = await application();
    const upcoming = await schedule(appA, mine.user.id);
    const past = await schedule(appA, mine.user.id, '2026-01-10T05:00:00.000Z');
    const theirs = await schedule(appB, other.user.id);

    const list = (await mine.get('/api/v1/my-interviews').expect(200)).body.data;
    expect(list.upcoming.map((i: { id: string }) => i.id)).toEqual([upcoming.id]);
    expect(list.past.map((i: { id: string }) => i.id)).toEqual([past.id]);
    const c = list.upcoming[0].candidate;
    expect(c).toMatchObject({ qualification: 'M.Sc. Computer Science', hasResume: true });
    expect(c.phone).toMatch(/^96/);
    // Not HR's private notes, family or address.
    const text = JSON.stringify(list);
    expect(text).not.toContain('Private Name');
    expect(text).not.toContain('Private Street');
    expect(text).not.toContain('salary expectation');
    expect(text).not.toContain('resumeKey');

    // Someone else's round does not exist for them.
    await mine.get(`/api/v1/my-interviews/${theirs.id}`).expect(404);
    await mine.patch(`/api/v1/my-interviews/${theirs.id}/feedback`, { feedback: 'x' }).expect(404);
    await mine.get(`/api/v1/my-interviews/${theirs.id}/resume`).expect(404);

    // The notice opens the dashboard on that round.
    const notices = (await mine.get('/api/v1/notifications?limit=50').expect(200)).body.data.items as { link: string | null }[];
    expect(notices.map((x) => x.link)).toContain(`/interviews?interview=${upcoming.id}`);
  });

  it('opens the candidate resume for the assigned interviewer, and records that it was opened', async () => {
    const mine = await clientWith(app, { permissions: ['interviews:feedback'] });
    const appA = await application(true);
    const round = await schedule(appA, mine.user.id);
    const file = await mine.get(`/api/v1/my-interviews/${round.id}/resume`).expect(200);
    expect(file.headers['content-type']).toBe('application/pdf');
    const opened = await db.select().from(auditLogs).where(and(eq(auditLogs.actorId, mine.user.id), eq(auditLogs.entityId, appA))).all();
    expect(opened.some((a) => a.summary.includes('Opened the resume'))).toBe(true);
  });

  it('records the interviewer’s own feedback, which HR then sees', async () => {
    const mine = await clientWith(app, { permissions: ['interviews:feedback'] });
    const appA = await application();
    const round = await schedule(appA, mine.user.id);
    const saved = (await mine.patch(`/api/v1/my-interviews/${round.id}/feedback`, { result: 'passed', rating: 4, feedback: 'Strong on fundamentals.' }).expect(200)).body.data;
    expect(saved).toMatchObject({ result: 'passed', rating: 4, feedback: 'Strong on fundamentals.' });

    const view = (await hr.get(`/api/v1/recruitment/applications/${appA}`).expect(200)).body.data;
    expect(view.interviews.find((i: { id: string }) => i.id === round.id)).toMatchObject({ result: 'passed', rating: 4, feedback: 'Strong on fundamentals.' });
    const audit = await db.select().from(auditLogs).where(and(eq(auditLogs.entityType, 'hiring_interview'), eq(auditLogs.entityId, round.id), eq(auditLogs.actorId, mine.user.id))).all();
    expect(audit).toHaveLength(1);

    // Rating range and outcomes are checked; cancelling is HR's call.
    await mine.patch(`/api/v1/my-interviews/${round.id}/feedback`, { rating: 9 }).expect(422);
    await mine.patch(`/api/v1/my-interviews/${round.id}/feedback`, { result: 'cancelled' }).expect(422);
    await mine.patch(`/api/v1/my-interviews/${round.id}/feedback`, {}).expect(422);
  });

  it('leaves scheduling to HR, and a cancelled round closed to feedback', async () => {
    const mine = await clientWith(app, { permissions: ['interviews:feedback'] });
    const appA = await application();
    const round = await schedule(appA, mine.user.id);
    // The interviewer cannot reschedule or reassign through HR's route.
    await mine.patch(`/api/v1/recruitment/interviews/${round.id}`, { scheduledAt: '2027-02-01T05:00:00.000Z' }).expect(403);
    await hr.patch(`/api/v1/recruitment/interviews/${round.id}`, { result: 'cancelled' }).expect(200);
    const res = await mine.patch(`/api/v1/my-interviews/${round.id}/feedback`, { feedback: 'Too late' }).expect(422);
    expect(res.body.error.code).toBe('INTERVIEW_CANCELLED');
  });

  it('is for people holding interviews:feedback only', async () => {
    const noAccess = await clientWith(app, { permissions: ['leads:read'] });
    await noAccess.get('/api/v1/my-interviews').expect(403);
    await request(app).get('/api/v1/my-interviews').expect(401);
  });

  it('links an interviewer without the dashboard to nothing they cannot open', async () => {
    const plain = await clientWith(app, { permissions: ['leads:read'] });
    const appA = await application();
    await schedule(appA, plain.user.id);
    const notices = (await plain.get('/api/v1/notifications?limit=50').expect(200)).body.data.items as { title: string; link: string | null }[];
    expect(notices.find((x) => x.title.startsWith('Interview:'))?.link).toBeNull();
  });
});
