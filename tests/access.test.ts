/**
 * Roles, modules and each person's access (the Super Admin's control):
 * identical access for existing users, roles that change everyone at once,
 * revocations and module switches enforced by the server on the very next
 * request, and no way to give more than you hold.
 */

import { JOB_ROLES, JOB_ROLE_PERMISSIONS, type Permission } from '@ims/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrap, clientWith, ownerClient, type Client } from './support';

let app: Awaited<ReturnType<typeof bootstrap>>;
let owner: Client;
let systemRoles: { id: string; key: string | null; name: string; permissions: string[] }[];

const roleId = (key: string) => systemRoles.find((r) => r.key === key)!.id;
const access = async (userId: string) => (await owner.get(`/api/v1/access/users/${userId}`).expect(200)).body.data;
const putAccess = (who: Client, userId: string, body: Record<string, unknown>) =>
  who.put(`/api/v1/access/users/${userId}`, { roleIds: [], permissions: [], revokedPermissions: [], disabledModules: [], ...body });

beforeAll(async () => {
  app = await bootstrap();
  owner = await ownerClient(app);
  systemRoles = (await owner.get('/api/v1/access/roles').expect(200)).body.data;
});

describe('system roles', () => {
  it('are seeded from the job roles, without the owner-only permissions', () => {
    expect(systemRoles.filter((r) => r.key).map((r) => r.key).sort()).toEqual([...JOB_ROLES].sort());
    const admin = systemRoles.find((r) => r.key === 'administrator')!;
    expect(admin.name).toBe('Admin');
    expect(admin.permissions).not.toContain('bills:generate');
    expect(admin.permissions).not.toContain('roles:manage');
    expect(systemRoles.find((r) => r.key === 'interviewer')!.permissions).toEqual(['interviews:feedback']);
  });

  it('cannot be deleted, and roles never contain owner-only permissions', async () => {
    await owner.del(`/api/v1/access/roles/${roleId('counsellor')}`).expect(409);
    await owner.post('/api/v1/access/roles', { name: 'Bill Clerks', permissions: ['bills:generate'] }).expect(422);
  });
});

describe('a person\'s access', () => {
  it('is unchanged for an existing user until roles are given', async () => {
    const staff = await clientWith(app, { permissions: ['leads:read', 'payments:read'] });
    const a = await access(staff.user.id);
    expect(a).toMatchObject({ roleIds: [], effectivePermissions: ['leads:read', 'payments:read'] });
  });

  it('follows its roles: a role change reaches every holder on their next request', async () => {
    const member = await clientWith(app, { permissions: [] });
    const role = (await owner.post('/api/v1/access/roles', { name: `Lead Desk ${Date.now()}`, permissions: ['leads:read'] }).expect(201)).body.data;
    await member.get('/api/v1/leads').expect(403);
    await putAccess(owner, member.user.id, { roleIds: [role.id] }).expect(200);
    await member.get('/api/v1/leads').expect(200);

    // Take the permission out of the role: gone for the member at once.
    await owner.put(`/api/v1/access/roles/${role.id}`, { name: role.name, permissions: ['students:read'] }).expect(200);
    await member.get('/api/v1/leads').expect(403);
    await member.get('/api/v1/students').expect(200);

    // Delete the role: its access goes with it.
    await owner.del(`/api/v1/access/roles/${role.id}`).expect(204);
    await member.get('/api/v1/students').expect(403);
  });

  it('honours revocations and switched-off modules on the server', async () => {
    const counsellor = await clientWith(app, { permissions: [] });
    await putAccess(owner, counsellor.user.id, { roleIds: [roleId('counsellor')] }).expect(200);
    await counsellor.get('/api/v1/leads').expect(200);

    await putAccess(owner, counsellor.user.id, { roleIds: [roleId('counsellor')], revokedPermissions: ['leads:read'] }).expect(200);
    await counsellor.get('/api/v1/leads').expect(403);
    await counsellor.get('/api/v1/students').expect(200);

    await putAccess(owner, counsellor.user.id, { roleIds: [roleId('counsellor')], permissions: ['website:read'], disabledModules: ['crm', 'interview'] }).expect(200);
    await counsellor.get('/api/v1/students').expect(403);
    await counsellor.get('/api/v1/cms/learning').expect(200);
    const a = await access(counsellor.user.id);
    expect(a.effectivePermissions).toEqual(['website:read']);
    // The session reflects it too.
    expect((await counsellor.get('/api/v1/auth/me').expect(200)).body.data.user.permissions).toEqual(['website:read']);
  });

  it('notifies people who hold a permission only through a role', async () => {
    const hr = await clientWith(app, { permissions: [] });
    await putAccess(owner, hr.user.id, { roleIds: [roleId('hr')] }).expect(200);
    const email = `role-notify-${Date.now()}@example.com`;
    await request(app).post('/api/v1/public/applications').field('name', 'Role Notified').field('email', email).field('phone', '9123412345').field('declaration', 'true').expect(201);
    expect(JSON.stringify((await hr.get('/api/v1/notifications').expect(200)).body.data)).toContain('Role Notified');
  });
});

describe('nobody gives more than they hold', () => {
  it('stops an admin from handing out owner-only permissions or managing roles', async () => {
    const admin = await clientWith(app, { permissions: [...JOB_ROLE_PERMISSIONS.administrator] as Permission[] });
    const target = await clientWith(app, { permissions: [] });
    await putAccess(admin, target.user.id, { permissions: ['bills:generate'] }).expect(403);
    await admin.post('/api/v1/access/roles', { name: 'Not allowed', permissions: ['leads:read'] }).expect(403);
    await putAccess(admin, target.user.id, { roleIds: [roleId('counsellor')] }).expect(200);
  });

  it('stops a manager from giving a role with powers they lack, or changing themselves or an owner', async () => {
    const manager = await clientWith(app, { permissions: ['users:read', 'users:write', 'leads:read'] });
    const target = await clientWith(app, { permissions: [] });
    await putAccess(manager, target.user.id, { roleIds: [roleId('accountant')] }).expect(403);
    await putAccess(manager, target.user.id, { permissions: ['leads:read'] }).expect(200);
    await putAccess(manager, manager.user.id, { permissions: ['leads:read', 'users:read', 'users:write'] }).expect(403);
    await putAccess(manager, owner.user.id, { permissions: [] }).expect(403);
  });

  it('keeps student and candidate logins out of back-office access', async () => {
    const email = `portal-only-${Date.now()}@example.com`;
    await request(app).post('/api/v1/public/applications').field('name', 'Portal Only').field('email', email).field('phone', '9234523456').field('declaration', 'true').expect(201);
    const candidate = ((await owner.get('/api/v1/users?accountType=candidate').expect(200)).body.data as { id: string; email: string }[]).find((u) => u.email === email)!;
    await putAccess(owner, candidate.id, { permissions: ['leads:read'] }).expect(422);
  });
});
