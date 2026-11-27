/**
 * Requests and messages to the Super Admin: who may send what, the
 * conversation, read/unread, notifications both ways, and status changes --
 * an approved permission request really grants the access.
 */

import { JOB_ROLE_PERMISSIONS, type Permission } from '@ims/shared';
import { and, eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/server/db';
import { auditLogs, users } from '../src/server/db/schema';
import { bootstrap, clientWith, createTestUser, ownerClient, signIn, type Client } from './support';

let app: Awaited<ReturnType<typeof bootstrap>>;
let owner: Client;

type Notice = { type: string; title: string; link: string | null };
const notices = async (c: Client) => (await c.get('/api/v1/notifications?limit=100').expect(200)).body.data.items as Notice[];

async function open(c: Client, body: Record<string, unknown>) {
  return (await c.post('/api/v1/requests', { subject: 'Need a hand', body: 'Details here', ...body }).expect(201)).body.data;
}

async function candidateClient(): Promise<Client> {
  const u = await createTestUser();
  await db.update(users).set({ accountType: 'candidate' }).where(eq(users.id, u.id)).run();
  return await signIn(app, { ...u, accountType: 'candidate' });
}

beforeAll(async () => {
  app = await bootstrap();
  owner = await ownerClient(app);
});

describe('messages to the Super Admin', () => {
  it('reach every owner, who reply; each side is notified and sees what is unread', async () => {
    const staff = await clientWith(app, { permissions: ['leads:read'] });
    const created = await open(staff, { type: 'message', module: 'crm', subject: 'Lead import question', body: 'Can the import skip duplicates?' });
    expect(created).toMatchObject({ status: 'open', type: 'message', module: 'crm', unread: false });
    expect(created.messages).toHaveLength(1);
    expect(created.messages[0]).toMatchObject({ body: 'Can the import skip duplicates?', senderId: staff.user.id, recipientId: null, fromSuperAdmin: false });

    // The Super Admin's inbox and notification.
    const inbox = (await owner.get('/api/v1/requests/inbox?search=Lead%20import').expect(200)).body.data;
    expect(inbox.items.find((r: { id: string }) => r.id === created.id)).toMatchObject({ unread: true, requester: { id: staff.user.id } });
    expect((await notices(owner)).find((n) => n.link === `/console?tab=inbox&request=${created.id}`)?.type).toBe('request_received');

    await owner.post(`/api/v1/requests/${created.id}/read`).expect(200);
    const read = (await owner.get('/api/v1/requests/inbox?search=Lead%20import').expect(200)).body.data;
    expect(read.items.find((r: { id: string }) => r.id === created.id).unread).toBe(false);

    // The reply: in progress, taken by this owner, addressed to the requester.
    const replied = (await owner.post(`/api/v1/requests/${created.id}/messages`, { body: 'Yes, it does.' }).expect(201)).body.data;
    expect(replied).toMatchObject({ status: 'in_progress', assignee: { id: owner.user.id } });
    expect(replied.messages.at(-1)).toMatchObject({ body: 'Yes, it does.', recipientId: staff.user.id, fromSuperAdmin: true });

    const mine = (await staff.get('/api/v1/requests').expect(200)).body.data;
    expect(mine.items[0]).toMatchObject({ id: created.id, unread: true, lastMessage: { body: 'Yes, it does.' } });
    expect((await staff.get('/api/v1/requests/unread-count').expect(200)).body.data.count).toBe(1);
    expect((await notices(staff)).find((n) => n.link === `/requests?request=${created.id}`)?.type).toBe('request_update');

    await staff.post(`/api/v1/requests/${created.id}/read`).expect(200);
    expect((await staff.get('/api/v1/requests/unread-count').expect(200)).body.data.count).toBe(0);
    await staff.del(`/api/v1/requests/${created.id}/read`).expect(200);
    expect((await staff.get('/api/v1/requests/unread-count').expect(200)).body.data.count).toBe(1);
  });

  it('are private to the requester and the Super Admin', async () => {
    const staff = await clientWith(app, { permissions: ['leads:read'] });
    const other = await clientWith(app, { permissions: [...JOB_ROLE_PERMISSIONS.administrator] as Permission[] });
    const created = await open(staff, { type: 'support', module: 'crm' });
    await other.get(`/api/v1/requests/${created.id}`).expect(404);
    await other.post(`/api/v1/requests/${created.id}/messages`, { body: 'hi' }).expect(404);
    await other.post(`/api/v1/requests/${created.id}/status`, { status: 'closed' }).expect(404);
    // An Admin with every other permission is still not the Super Admin.
    await other.get('/api/v1/requests/inbox').expect(403);
    expect((await other.get('/api/v1/requests').expect(200)).body.data.items).toHaveLength(0);
  });

  it('lets candidates and students open support requests only', async () => {
    const candidate = await candidateClient();
    await candidate.post('/api/v1/requests', { type: 'message', subject: 'Hello', body: 'Hi' }).expect(403);
    await candidate.post('/api/v1/requests', { type: 'permission', requestedPermission: 'leads:read', subject: 'Access', body: 'Please' }).expect(403);
    const created = await open(candidate, { type: 'support', module: 'crm', subject: 'Assessment link', body: 'My test link does not open.' });
    // A candidate's request belongs to the Interview Portal, whatever was sent.
    expect(created).toMatchObject({ type: 'support', module: 'interview', requester: { accountType: 'candidate' } });
    await owner.post(`/api/v1/requests/${created.id}/messages`, { body: 'Try again now.' }).expect(201);
    expect((await candidate.get(`/api/v1/requests/${created.id}`).expect(200)).body.data.messages).toHaveLength(2);
  });

  it('are not sent by the Super Admin', async () => {
    const res = await owner.post('/api/v1/requests', { type: 'message', subject: 'Note to self', body: 'Hi' }).expect(422);
    expect(res.body.error.code).toBe('SUPER_ADMIN_SENDER');
  });
});

describe('permission requests', () => {
  it('grant the access on approval, at once, with an audit entry', async () => {
    const staff = await clientWith(app, { permissions: ['leads:read'] });
    await staff.get('/api/v1/students').expect(403);

    const held = await staff.post('/api/v1/requests', { type: 'permission', requestedPermission: 'leads:read', subject: 'Leads', body: 'Please' }).expect(422);
    expect(held.body.error.code).toBe('ALREADY_HELD');
    await staff.post('/api/v1/requests', { type: 'permission', subject: 'Something', body: 'Please' }).expect(422);

    const created = await open(staff, { type: 'permission', requestedPermission: 'students:read', subject: 'See student profiles', body: 'I handle admissions calls.' });
    expect(created).toMatchObject({ module: 'crm', requestedPermission: 'students:read' });

    // Only the Super Admin decides.
    await staff.post(`/api/v1/requests/${created.id}/status`, { status: 'approved' }).expect(403);
    const approved = (await owner.post(`/api/v1/requests/${created.id}/status`, { status: 'approved', note: 'For the admissions season.' }).expect(200)).body.data;
    expect(approved).toMatchObject({ status: 'approved', decision: 'approved', decisionNote: 'For the admissions season.' });
    expect(approved.messages.at(-1)).toMatchObject({ kind: 'status', recipientId: staff.user.id });
    expect(approved.messages.at(-1).body).toContain('Students: View');

    // The very next request has the access.
    await staff.get('/api/v1/students').expect(200);
    const access = (await owner.get(`/api/v1/access/users/${staff.user.id}`).expect(200)).body.data;
    expect(access.permissions).toContain('students:read');

    const audit = await db.select().from(auditLogs).where(and(eq(auditLogs.entityType, 'request'), eq(auditLogs.entityId, created.id))).all();
    expect(audit.map((a) => a.action)).toContain('approve');
    const accessAudit = await db.select().from(auditLogs).where(and(eq(auditLogs.entityType, 'user_access'), eq(auditLogs.entityId, staff.user.id))).all();
    expect(accessAudit.length).toBeGreaterThan(0);

    // A decision is final: no second decision, no reopening; it can be closed.
    expect((await owner.post(`/api/v1/requests/${created.id}/status`, { status: 'rejected', note: 'Changed my mind' }).expect(422)).body.error.code).toBe('INVALID_STATUS');
    await owner.post(`/api/v1/requests/${created.id}/status`, { status: 'closed' }).expect(200);
    await owner.post(`/api/v1/requests/${created.id}/status`, { status: 'open' }).expect(422);
  });

  it('need a reason to be rejected, and the requester is told why', async () => {
    const staff = await clientWith(app, { permissions: ['leads:read'] });
    const created = await open(staff, { type: 'permission', requestedPermission: 'payments:refund', subject: 'Refunds', body: 'For walk-in refunds.' });
    await owner.post(`/api/v1/requests/${created.id}/status`, { status: 'rejected' }).expect(422);
    const rejected = (await owner.post(`/api/v1/requests/${created.id}/status`, { status: 'rejected', note: 'Refunds stay with accounts.' }).expect(200)).body.data;
    expect(rejected).toMatchObject({ status: 'rejected', decision: 'rejected' });
    expect(rejected.messages.at(-1).body).toBe('Rejected: Refunds stay with accounts.');
    const access = (await owner.get(`/api/v1/access/users/${staff.user.id}`).expect(200)).body.data;
    expect(access.effectivePermissions).not.toContain('payments:refund');
    expect((await notices(staff)).some((n) => n.type === 'request_update' && n.title.includes('rejected'))).toBe(true);
  });

  it('can ask for a switched-off module back', async () => {
    const staff = await clientWith(app, { permissions: ['leads:read', 'applications:read'] });
    await owner.put(`/api/v1/access/users/${staff.user.id}`, { roleIds: [], permissions: ['leads:read', 'applications:read'], revokedPermissions: [], disabledModules: ['interview'] }).expect(200);
    const on = await staff.post('/api/v1/requests', { type: 'permission', requestedModule: 'crm', subject: 'CRM', body: 'Please' }).expect(422);
    expect(on.body.error.code).toBe('ALREADY_HELD');

    const created = await open(staff, { type: 'permission', requestedModule: 'interview', subject: 'Interview Portal back', body: 'I review applications again.' });
    expect(created.module).toBe('interview');
    await owner.post(`/api/v1/requests/${created.id}/status`, { status: 'approved' }).expect(200);
    const access = (await owner.get(`/api/v1/access/users/${staff.user.id}`).expect(200)).body.data;
    expect(access.disabledModules).toEqual([]);
    expect(access.effectivePermissions).toContain('applications:read');
  });
});

describe('status rules', () => {
  it('resolves support requests, lets the requester close theirs, and stops replies once closed', async () => {
    const staff = await clientWith(app, { permissions: ['leads:read'] });
    const created = await open(staff, { type: 'support', module: 'billing', subject: 'Receipt PDF blank', body: 'The PDF opens blank.' });
    expect((await owner.post(`/api/v1/requests/${created.id}/status`, { status: 'approved' }).expect(422)).body.error.code).toBe('INVALID_STATUS');
    await owner.post(`/api/v1/requests/${created.id}/status`, { status: 'in_progress' }).expect(200);
    const resolved = (await owner.post(`/api/v1/requests/${created.id}/status`, { status: 'resolved', note: 'Fixed the template.' }).expect(200)).body.data;
    expect(resolved).toMatchObject({ status: 'resolved', decision: null });

    // The requester may reply (not closed yet), then close it; nothing else.
    await staff.post(`/api/v1/requests/${created.id}/messages`, { body: 'Works now, thanks.' }).expect(201);
    await staff.post(`/api/v1/requests/${created.id}/status`, { status: 'open' }).expect(403);
    await staff.post(`/api/v1/requests/${created.id}/status`, { status: 'closed' }).expect(200);
    const closed = await staff.post(`/api/v1/requests/${created.id}/messages`, { body: 'One more thing' }).expect(422);
    expect(closed.body.error.code).toBe('REQUEST_CLOSED');

    // The Super Admin can reopen an undecided request.
    expect((await owner.post(`/api/v1/requests/${created.id}/status`, { status: 'open' }).expect(200)).body.data.status).toBe('open');
  });

  it('shows open requests on the console overview', async () => {
    const o = (await owner.get('/api/v1/console/overview').expect(200)).body.data;
    expect(o.requests.active).toBeGreaterThan(0);
    expect(typeof o.requests.unread).toBe('number');
  });
});
