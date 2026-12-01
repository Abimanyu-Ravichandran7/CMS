/**
 * Candidate logins, created from the careers application form.
 *
 * The owner's decision: username = the email address, password = the mobile
 * number given on the form (its last 10 digits), with no email confirmation
 * and no forced change. Two rules always hold, because the form is public and
 * anyone can type any email into it:
 *
 *   1. A later application never changes an existing candidate's password
 *      (otherwise anyone knowing an email could take the login over).
 *   2. An email that already belongs to a staff, faculty, student or owner
 *      account never gets a candidate login, and that account is never
 *      touched; HR is told so it can follow up another way.
 *
 * A candidate login can reach only the candidate portal (requireAccount
 * 'candidate'), holds no permissions, and never sees assessment results.
 */

import { normalisePhone } from '@ims/shared';
import { eq } from 'drizzle-orm';
import { env } from '../../config/env';
import { db } from '../../db';
import { users } from '../../db/schema';
import { sendMail } from '../../services/mailer';
import { getSettings } from '../../services/settings';
import { hashPassword } from '../auth/password';
import { first, one } from '../../db/query';

export interface CandidateLogin {
  /** The candidate login the application belongs to, if any. */
  userId: string | null;
  /** True when this application created it (the welcome email is sent). */
  created: boolean;
  /** True when the email belongs to a non-candidate account (rule 2). */
  conflict: boolean;
}

export const candidateLoginUrl = () => `${env.APP_URL.replace(/\/+$/, '')}/app/interview/login`;

export async function candidateLoginFor(applicant: { name: string; email: string; phone: string }): Promise<CandidateLogin> {
  const email = applicant.email.trim().toLowerCase();
  const existing = first(await db.select({ id: users.id, accountType: users.accountType }).from(users).where(eq(users.email, email)));
  if (existing) {
    return existing.accountType === 'candidate' ? { userId: existing.id, created: false, conflict: false } : { userId: null, created: false, conflict: true };
  }

  const passwordHash = await hashPassword(normalisePhone(applicant.phone));
  try {
    const user = one(await db
      .insert(users)
      .values({ name: applicant.name, email, phone: applicant.phone, passwordHash, role: 'staff', accountType: 'candidate', permissions: [], isActive: true, mustChangePassword: false })
      .returning({ id: users.id })
      );
    return { userId: user.id, created: true, conflict: false };
  } catch {
    // Two applications with the same new email at once: the other one created it.
    const raced = first(await db.select({ id: users.id, accountType: users.accountType }).from(users).where(eq(users.email, email)));
    if (raced?.accountType === 'candidate') return { userId: raced.id, created: false, conflict: false };
    return { userId: null, created: false, conflict: true };
  }
}

/** Tells a new candidate how to sign in. A failure never affects the application. */
export async function sendCandidateWelcome(applicant: { name: string; email: string; phone: string; jobTitle: string | null }, hasAssessment: boolean): Promise<void> {
  const institute = getSettings().legalName || getSettings().name;
  const lastFour = normalisePhone(applicant.phone).slice(-4);
  try {
    await sendMail({
      to: [applicant.email.trim().toLowerCase()],
      subject: `Your candidate login at ${institute}`,
      text: [
        `Dear ${applicant.name},`,
        '',
        `Thank you for applying${applicant.jobTitle ? ` for ${applicant.jobTitle}` : ''}. You can follow your application, see interview details${hasAssessment ? ' and take your online assessment' : ''} in the Interview Portal:`,
        '',
        candidateLoginUrl(),
        '',
        `Username: ${applicant.email.trim().toLowerCase()}`,
        `Password: the mobile number you gave on the form (10 digits, ending ${lastFour})`,
        '',
        hasAssessment ? 'Sign in and press "Start assessment" when you are ready; the timer starts then.' : 'We will let you know if there is an assessment for you to take.',
        '',
        institute,
      ].join('\n'),
    });
  } catch {
    // The login works without the email; the careers page also explains it.
  }
}
