/**
 * Roles: named sets of permissions the Super Admin manages. System roles
 * (`key` set) are seeded from the job-role presets and cannot be deleted;
 * custom roles can. A person may hold several roles; changing a role's
 * permissions changes the access of everyone holding it at once.
 */

import { id, index, instant, json, ref, sql, str, table, timestamps, uniqueIndex, bool } from '../dialect';
import { users } from './users';

export const roles = table(
  'roles',
  {
    id: id(),
    /** Set for system roles (the job-role key, e.g. "counsellor"); null for custom roles. */
    key: str('key'),
    name: str('name').notNull(),
    description: str('description'),
    permissions: json<string[]>('permissions')
      .notNull()
      .default(sql`'[]'::jsonb`),
    isSystem: bool('is_system').notNull().default(false),
    createdById: ref('created_by_id').references(() => users.id),
    ...timestamps(),
  },
  (t) => [uniqueIndex('roles_key_unique').on(t.key), uniqueIndex('roles_name_unique').on(sql`lower(${t.name})`)],
);

export const userRoles = table(
  'user_roles',
  {
    id: id(),
    userId: ref('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roleId: ref('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    assignedById: ref('assigned_by_id').references(() => users.id),
    assignedAt: instant('assigned_at')
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex('user_roles_unique').on(t.userId, t.roleId), index('user_roles_role_idx').on(t.roleId)],
);

export type RoleRow = typeof roles.$inferSelect;
