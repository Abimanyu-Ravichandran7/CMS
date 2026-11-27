/**
 * The Super Admin console's server side: login history (every attempt, with
 * the reason a failure happened), the overview, a person's activity, the
 * list of every account, and owners-only access.
 */

import { JOB_ROLE_PERMISSIONS, type Permission } from '@ims/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrap, clientWith, createTestUser, ownerClient, TEST_PASSWORD, type Client } from './support';

let app: Awaited<ReturnType<typeof bootstrap>>;
let owner: Client;

async function attempt(email: string, password: string, portal?: string) {
  const agent = request.agent(app);
  const csrf = (await agent.get('/api/v1/auth/csrf').expect(200)).body.data.csrfToken as string;
  const res = await agent.post('/api/v1/auth/login').set('X-CSRF-Token', csrf).send({ email, password, ...(portal ? { portal } : {}) });
  return { agent, csrf, res };
}

type Event = { email: string | null; outcome: string; reason: string | null; portal: string | null; userName: string | null };
const history = async (search: string) => (await owner.get(`/api/v1/console/login-history?search=${encodeURIComponent(search)}`).expect(200)).body.data as Event[];

beforeAll(async () => {
  app = await bootstrap();
  owner = await ownerClient(app);
});

describe('login history', () => {
  it('records sign-ins, failures with their reason, the page used, and sign-outs', async () => {
    const staff = await createTestUser({ permissions: ['leads:read'] });
    const ok = await attempt(staff.email, TEST_PASSWORD, 'interview');
    expect(ok.res.status).toBe(200);
    await attempt(staff.email, 'Wrong-Password-11');
    await attempt(staff.email, TEST_PASSWORD, 'super-admin');
    await ok.agent.post('/api/v1/auth/logout').set('X-CSRF-Token', ok.csrf).expect(200);

    const events = await history(staff.email);
    const outcomes = events.map((e) => `${e.outcome}:${e.reason ?? ''}:${e.portal ?? ''}`);
    expect(outcomes).toEqual(expect.arrayContaining(['success::interview', 'failure:wrong_password:crm', 'failure:not_super_admin:super-admin', 'logout::']));
    expect(events.every((e) => e.userName === staff.name)).toBe(true);
  });

  it('records attempts for addresses with no account, without linking anyone', async () => {
    const ghost = `nobody-${Date.now()}@example.com`;
    expect((await attempt(ghost, 'Whatever-123')).res.status).toBe(401);
    const [e] = await history(ghost);
    expect(e).toMatchObject({ email: ghost, outcome: 'failure', reason: 'unknown_account', userName: null });
  });

  it('records a switched-off account trying to sign in', async () => {
    const staff = await createTestUser({ permissions: ['leads:read'] });
    await owner.post(`/api/v1/users/${staff.id}/deactivate`).expect(200);
    expect((await attempt(staff.email, TEST_PASSWORD)).res.status).toBe(403);
    expect((await history(staff.email))[0]).toMatchObject({ outcome: 'failure', reason: 'deactivated' });
  });
});

describe('the console', () => {
  it('is for the Super Admin only, even for an Admin with every other permission', async () => {
    const admin = await clientWith(app, { permissions: [...JOB_ROLE_PERMISSIONS.administrator] as Permission[] });
    await admin.get('/api/v1/console/overview').expect(403);
    await admin.get('/api/v1/console/login-history').expect(403);
    await request(app).get('/api/v1/console/overview').expect(401);
  });

  it('gives an overview, and each person\'s sign-ins and actions', async () => {
    const o = (await owner.get('/api/v1/console/overview').expect(200)).body.data;
    expect(o.accounts.team.active).toBeGreaterThan(0);
    expect(o.roles).toBeGreaterThanOrEqual(9);
    expect(o.last24h.successfulSignIns).toBeGreaterThan(0);

    const worker = await clientWith(app, { permissions: ['leads:read', 'leads:write'] });
    const sources = (await worker.get('/api/v1/settings/lead-sources').expect(200)).body.data;
    await worker.post('/api/v1/leads', { name: 'Activity Lead', phone: '9555512345', enquiryDate: '2026-11-20', leadSourceId: sources[0].id }).expect(201);
    const a = (await owner.get(`/api/v1/console/users/${worker.user.id}/activity`).expect(200)).body.data;
    expect(a.signIns.some((e: Event) => e.outcome === 'success')).toBe(true);
    expect(a.actions.some((x: { summary: string }) => x.summary.includes('Activity Lead'))).toBe(true);
  });

  it('lists every kind of account when asked for all', async () => {
    const email = `console-cand-${Date.now()}@example.com`;
    await request(app).post('/api/v1/public/applications').field('name', 'Console Candidate').field('email', email).field('phone', '9345634567').field('declaration', 'true').expect(201);
    const all = (await owner.get('/api/v1/users?accountType=all').expect(200)).body.data as { email: string; accountType: string }[];
    expect(all.find((u) => u.email === email)?.accountType).toBe('candidate');
    const office = (await owner.get('/api/v1/users').expect(200)).body.data as { email: string }[];
    expect(office.map((u) => u.email)).not.toContain(email);
  });
});
