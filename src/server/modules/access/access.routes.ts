/**
 * /api/v1/access -- roles, modules and each person's access (Super Admin).
 *
 *   GET    /modules          the modules and their permissions   users:read
 *   GET    /roles            roles with member counts             users:read
 *   POST   /roles            create a role                        roles:manage
 *   PUT    /roles/:id        change a role                        roles:manage
 *   DELETE /roles/:id        delete a custom role                 roles:manage
 *   GET    /users/:id        a person's access                    users:read
 *   PUT    /users/:id        replace a person's access            users:write
 */

import { Router } from 'express';
import { requirePermission } from '../../middleware/auth';
import { contextFrom } from '../../utils/context';
import { created, noContent, ok } from '../../utils/respond';
import { paramId } from '../../utils/validate';
import { createRole, deleteRole, getAccess, listRoles, modulesCatalogue, setAccess, updateRole } from './access.service';

export const accessRouter = Router();

accessRouter.get('/modules', requirePermission('users:read'), (_req, res) => {
  ok(res, modulesCatalogue());
});

accessRouter.get('/roles', requirePermission('users:read'), async (_req, res) => {
  ok(res, await listRoles());
});

accessRouter.post('/roles', requirePermission('roles:manage'), async (req, res) => {
  created(res, await createRole(contextFrom(req), req.body));
});

accessRouter.put('/roles/:id', requirePermission('roles:manage'), async (req, res) => {
  ok(res, await updateRole(contextFrom(req), paramId(req), req.body));
});

accessRouter.delete('/roles/:id', requirePermission('roles:manage'), async (req, res) => {
  await deleteRole(contextFrom(req), paramId(req));
  noContent(res);
});

accessRouter.get('/users/:id', requirePermission('users:read'), async (req, res) => {
  ok(res, await getAccess(paramId(req)));
});

accessRouter.put('/users/:id', requirePermission('users:write'), async (req, res) => {
  ok(res, await setAccess(contextFrom(req), paramId(req), req.body));
});
