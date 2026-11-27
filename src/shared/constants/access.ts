/**
 * Modules: the four integrated systems plus the Super Admin area. Every
 * permission belongs to exactly one module, so the Super Admin can switch a
 * whole module off for a person (the server then ignores every permission
 * of that module for them, whatever their roles say).
 */

import { PERMISSIONS, type Permission } from './roles';

export const MODULES = ['crm', 'website', 'billing', 'interview', 'admin'] as const;
export type Module = (typeof MODULES)[number];

export const MODULE_LABELS: Record<Module, string> = {
  crm: 'CRM',
  website: 'Website',
  billing: 'Receipts & bills',
  interview: 'Interview Portal',
  admin: 'Super Admin',
};

/** Which module each permission resource (the part before ":") belongs to. */
const RESOURCE_MODULE: Record<string, Module> = {
  leads: 'crm',
  students: 'crm',
  courses: 'crm',
  admissions: 'crm',
  payments: 'crm',
  feePlans: 'crm',
  discounts: 'crm',
  loans: 'crm',
  batches: 'crm',
  placements: 'crm',
  schedule: 'crm',
  attendance: 'crm',
  exams: 'crm',
  materials: 'crm',
  certificates: 'crm',
  leave: 'crm',
  tasks: 'crm',
  inventory: 'crm',
  portal: 'crm',
  expenses: 'crm',
  reports: 'crm',
  documents: 'crm',
  data: 'crm',
  website: 'website',
  bills: 'billing',
  jobPostings: 'interview',
  applications: 'interview',
  interviews: 'interview',
  users: 'admin',
  settings: 'admin',
  audit: 'admin',
  roles: 'admin',
};

export function moduleOf(permission: string): Module {
  return RESOURCE_MODULE[permission.split(':')[0] ?? ''] ?? 'crm';
}

export const MODULE_PERMISSIONS: Record<Module, Permission[]> = Object.fromEntries(
  MODULES.map((m) => [m, PERMISSIONS.filter((p) => moduleOf(p) === m)]),
) as Record<Module, Permission[]>;

/**
 * Permissions only the owner (Super Admin) holds unless the owner grants
 * them to someone: no role includes them, and nobody can grant what they
 * do not hold.
 */
export const OWNER_GRANTED_PERMISSIONS: readonly Permission[] = ['bills:generate', 'roles:manage'];
