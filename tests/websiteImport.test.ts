/**
 * Importing the old website's data: records land where the new site reads
 * them, nothing is imported twice, historical enquiries do not flood the CRM
 * pipeline, and old admin accounts arrive switched off with no usable password.
 * (Made-up records only -- the real export never enters the test suite.)
 */

import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/server/db';
import { leads, users } from '../src/server/db/schema';
import { importLegacyWebsite, type LegacyExport } from '../src/server/modules/website/legacyImport';
import { bootstrap, ownerClient, type Client } from './support';
import { first as firstRow } from '../src/server/db/query';

let app: Awaited<ReturnType<typeof bootstrap>>;
let owner: Client;

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const day = (iso: string) => new Date(iso);

function sample(resumeFile: string): LegacyExport {
  return {
    pagecontents: [{ _id: 'p1', page: 'home', data: { heroTitle: 'Imported hero', buttons: [{ text: 'Go', link: 'javascript:alert(1)' }] }, updatedAt: day('2026-01-02T00:00:00Z') }],
    jobpostings: [
      { _id: 'j1', title: 'Imported Java Trainer', slug: 'imported-java-trainer', status: 'published', displayOrder: 2, createdAt: day('2026-01-03T00:00:00Z') },
      { _id: 'j2', title: 'Imported Old Role', slug: 'imported-old-role', status: 'draft' },
    ],
    mous: [{ _id: 'm1', name: 'Imported MOU', tag: 'Career Training', logo: '/logos/x.png', images: [`data:image/png;base64,${PNG}`], status: 'published' }],
    csrprojects: [{ _id: 'c1', title: 'Imported CSR', year: '23-24', tag: 'Education Access', status: 'published' }],
    contactmessages: [
      { _id: 'cm1', name: 'Old Enquirer', email: 'old@example.com', phone: '9876500001', message: 'Hello', status: 'resolved', remarks: 'Done', source: 'contact', createdAt: day('2025-12-01T00:00:00Z') },
      { _id: 'cm2', name: 'No Email' },
    ],
    jobapplications: [
      { _id: 'a1', job: 'j1', jobTitle: 'Imported Java Trainer', jobSlug: 'imported-java-trainer', name: 'Old Applicant', email: 'oa@example.com', phone: '9876500002', status: 'shortlisted', resumePath: `uploads/resumes/${resumeFile}`, resumeName: 'cv.pdf', declaration: true },
      { _id: 'a2', name: 'Traversal', email: 't@example.com', phone: '9876500003', resumePath: '../../../etc/passwd' },
    ],
    admins: [{ _id: 'ad1', name: 'Old Website Admin', email: 'Old.Admin@Example.com', password: '$2b$10$not-carried-over', role: 'superadmin' }],
  };
}

beforeAll(async () => {
  app = await bootstrap();
  owner = await ownerClient(app);
});

describe('importing the old website', () => {
  it('brings content, messages, applications and admins across once', async () => {
    const resumes = mkdtempSync(join(tmpdir(), 'resumes-'));
    writeFileSync(join(resumes, 'cv-123.pdf'), '%PDF-1.4\n%%EOF\n');
    const leadsBefore = (await db.select().from(leads)).length;

    const first = await importLegacyWebsite(sample('cv-123.pdf'), { resumeDir: resumes });
    expect(first.jobpostings).toMatchObject({ imported: 2, skipped: 0 });
    expect(first.contactmessages).toMatchObject({ imported: 1 });
    expect(first.contactmessages!.problems).toHaveLength(1);
    expect(first.jobapplications).toMatchObject({ imported: 2 });
    expect(first.jobapplications!.problems.join(' ')).toContain('a2');

    // Re-running changes nothing.
    const second = await importLegacyWebsite(sample('cv-123.pdf'), { resumeDir: resumes });
    for (const name of ['jobpostings', 'mous', 'csrprojects', 'contactmessages', 'jobapplications', 'admins', 'pagecontents']) {
      expect(second[name]!.imported, name).toBe(0);
    }

    // Published content shows on the site; the draft does not; script links are gone.
    const jobs = (await request(app).get('/api/v1/public/careers').expect(200)).body.data.jobs.map((j: { slug: string }) => j.slug);
    expect(jobs).toContain('imported-java-trainer');
    expect(jobs).not.toContain('imported-old-role');
    const home = (await request(app).get('/api/v1/public/content/home').expect(200)).body.data.content.data;
    expect(home.heroTitle).toBe('Imported hero');
    expect(home.buttons[0].link).toBe('');
    const [mou] = (await request(app).get('/api/v1/public/mous?search=Imported%20MOU').expect(200)).body.data.mous;
    expect(mou.images[0]).toMatch(/^\/api\/v1\/public\/media\//);

    // Old enquiries keep their status and remarks, and create no new leads.
    const [message] = (await owner.get('/api/v1/cms/messages?search=old@example.com').expect(200)).body.data.messages;
    expect(message).toMatchObject({ status: 'resolved', remarks: 'Done', leadId: null });
    expect((await db.select().from(leads)).length).toBe(leadsBefore);

    // The application keeps its stage, its vacancy and its resume.
    const [application] = (await owner.get('/api/v1/cms/applications?search=oa@example.com').expect(200)).body.data.applications;
    expect(application).toMatchObject({ status: 'shortlisted', jobTitle: 'Imported Java Trainer', hasResume: true });
    await owner.get(`/api/v1/cms/applications/${application._id}/resume`).expect(200);

    // The old admin is an inactive content manager that cannot sign in.
    const admin = firstRow(await db.select().from(users).where(eq(users.email, 'old.admin@example.com')));
    expect(admin).toMatchObject({ isActive: false, jobRole: 'content_manager', mustChangePassword: true });
    expect(admin!.passwordHash).not.toContain('not-carried-over');
  });
});
