/**
 * Reference-data seeding.
 *
 * Every seeder is idempotent: running `npm run db:seed` twice, or on a database
 * that already holds real data, inserts only what is missing and never
 * overwrites a value the owner has since edited.
 */

import {
  ALL_PERMISSIONS,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_LEAD_SOURCES,
  DEFAULT_NON_TECHNICAL_JOB_CATEGORIES,
  DEFAULT_RECEIPT_NOTE,
  DEFAULT_RECEIPT_TERMS,
  DEFAULT_TECHNICAL_JOB_CATEGORIES,
  JOB_ROLES,
  JOB_ROLE_LABELS,
  JOB_ROLE_PERMISSIONS,
  OWNER_GRANTED_PERMISSIONS,
} from '@ims/shared';
import { count, eq } from 'drizzle-orm';
import { env } from '../config/env';
import { hashPassword } from '../modules/auth/password';
import type { Db } from './index';
import { affected, first } from './query';
import { seedPlacements } from './seedPlacements';
import {
  expenseCategories,
  INSTITUTE_SETTINGS_ID,
  instituteSettings,
  jobCategories,
  leadSources,
  roles,
  users,
} from './schema';
import type { Tx } from './types';

export interface SeedResult {
  name: string;
  inserted: number;
}

export async function seedInstituteSettings(database: Db | Tx): Promise<SeedResult> {
  const result = await database
    .insert(instituteSettings)
    .values({
      id: INSTITUTE_SETTINGS_ID,
      name: env.INSTITUTE_NAME,
      legalName: 'Qaroo India Private Limited',
      logoUrl: '/logo.png',
      receiptNote: DEFAULT_RECEIPT_NOTE,
      receiptTerms: DEFAULT_RECEIPT_TERMS,
      timezone: env.INSTITUTE_TIMEZONE,
      currency: env.INSTITUTE_CURRENCY,
      locale: env.INSTITUTE_LOCALE,
    })
    .onConflictDoNothing({ target: instituteSettings.id });

  return { name: 'institute_settings', inserted: affected(result) };
}

/** Insert names that are not present yet (case-insensitive), preserving order. */
async function seedNames(
  database: Db | Tx,
  name: string,
  table: typeof leadSources | typeof expenseCategories,
  values: readonly string[],
): Promise<SeedResult> {
  const existing = new Set(
    (await database
      .select({ name: table.name })
      .from(table))
      .map((row) => row.name.toLowerCase()),
  );
  let inserted = 0;
  for (const [index, value] of values.entries()) {
    if (existing.has(value.toLowerCase())) continue;
    await database.insert(table).values({ name: value, sortOrder: index + 1 });
    inserted += 1;
  }
  return { name, inserted };
}

async function seedJobCategories(database: Db | Tx): Promise<SeedResult> {
  const existing = new Set(
    (await database
      .select({ track: jobCategories.track, name: jobCategories.name })
      .from(jobCategories))
      .map((row) => `${row.track}:${row.name.toLowerCase()}`),
  );
  let inserted = 0;
  const lists = [
    ['technical', DEFAULT_TECHNICAL_JOB_CATEGORIES],
    ['non_technical', DEFAULT_NON_TECHNICAL_JOB_CATEGORIES],
  ] as const;
  for (const [track, names] of lists) {
    for (const [index, name] of names.entries()) {
      if (existing.has(`${track}:${name.toLowerCase()}`)) continue;
      await database.insert(jobCategories).values({ track, name, sortOrder: index + 1 });
      inserted += 1;
    }
  }
  return { name: 'job_categories', inserted };
}

async function seedOwner(database: Db | Tx, passwordHash: string): Promise<SeedResult> {
  const owners = first(await database.select({ n: count() }).from(users).where(eq(users.role, 'owner')))?.n ?? 0;
  if (owners > 0) return { name: 'owner_account', inserted: 0 };

  const emailTaken = first(await database.select({ id: users.id }).from(users).where(eq(users.email, env.OWNER_EMAIL)));
  if (emailTaken) return { name: 'owner_account', inserted: 0 };

  await database
    .insert(users)
    .values({
      name: env.OWNER_NAME,
      email: env.OWNER_EMAIL,
      passwordHash,
      role: 'owner',
      permissions: [ALL_PERMISSIONS],
      mustChangePassword: true,
    });
  return { name: 'owner_account', inserted: 1 };
}

const ROLE_DESCRIPTIONS: Record<string, string> = {
  administrator: 'Runs the whole back office; cannot change owners, manage roles or generate bills.',
  crm_manager: 'The whole CRM: enquiries to placement, money, teaching and reports.',
  crm_staff: "The CRM's everyday set: enquiries, students, admissions, fees.",
  accountant: 'Fees, payments, refunds, loans, expenses and financial reports.',
  counsellor: 'Enquiries through to admission.',
  office_staff: 'Fees, payments, expenses and day-to-day operations.',
  content_manager: 'The public website and its vacancies.',
  hr: 'Vacancies, job applications, assessments and interviews.',
  interviewer: 'The interview rounds assigned to them, and their feedback.',
};

async function seedRoles(database: Db | Tx): Promise<SeedResult> {
  const existing = new Set((await database.select({ key: roles.key }).from(roles)).map((r) => r.key));
  let inserted = 0;
  for (const key of JOB_ROLES) {
    if (existing.has(key)) continue;
    const permissions = JOB_ROLE_PERMISSIONS[key].filter((p) => !OWNER_GRANTED_PERMISSIONS.includes(p));
    await database.insert(roles).values({ key, name: JOB_ROLE_LABELS[key], description: ROLE_DESCRIPTIONS[key] ?? null, permissions: [...permissions], isSystem: true });
    inserted += 1;
  }
  return { name: 'roles', inserted };
}

/** Run all seeders inside one transaction, so a failure leaves nothing half-seeded. */
export async function seedDatabase(database: Db): Promise<SeedResult[]> {
  const ownerHash = await hashPassword(env.OWNER_INITIAL_PASSWORD);

  return await database.transaction(async (tx) => [
    await seedInstituteSettings(tx),
    await seedOwner(tx, ownerHash),
    await seedNames(tx, 'lead_sources', leadSources, DEFAULT_LEAD_SOURCES),
    await seedNames(tx, 'expense_categories', expenseCategories, DEFAULT_EXPENSE_CATEGORIES),
    await seedJobCategories(tx),
    await seedRoles(tx),
    await seedPlacements(tx),
  ]);
}
