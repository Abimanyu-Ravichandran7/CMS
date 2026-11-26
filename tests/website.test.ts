/**
 * The public website inside the one application: published content for
 * visitors, the website admin's API behind permissions, and the forms that
 * feed the CRM (enquiries become leads) and HR (job applications).
 */

import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrap, clientWith, ownerClient, type Client } from './support';

let app: Awaited<ReturnType<typeof bootstrap>>;
let owner: Client;

// A 1x1 PNG, and the same bytes pretending to be something else.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const pngDataUrl = `data:image/png;base64,${PNG.toString('base64')}`;
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');

const unique = () => Math.floor(Math.random() * 9_000_000) + 1_000_000;
const phone = () => `98${unique()}`.slice(0, 10);

beforeAll(async () => {
  app = await bootstrap();
  owner = await ownerClient(app);
});

async function program(overrides: Record<string, unknown> = {}) {
  const res = await owner.post('/api/v1/cms/learning', { title: `Program ${unique()}`, status: 'published', ...overrides }).expect(201);
  return res.body.data.program;
}

describe('published content for visitors', () => {
  it('lists published records only and finds them by slug', async () => {
    const live = await program({ title: 'Full Stack Java Live', skills: ['Java', '', 'Spring'] });
    const draft = await program({ title: 'Full Stack Java Draft', status: 'draft' });

    const list = (await request(app).get('/api/v1/public/learning').expect(200)).body.data.programs;
    const ids = list.map((p: { _id: string }) => p._id);
    expect(ids).toContain(live._id);
    expect(ids).not.toContain(draft._id);
    expect(live.skills).toEqual(['Java', 'Spring']);

    const bySlug = await request(app).get(`/api/v1/public/learning/by-slug/${live.slug}`).expect(200);
    expect(bySlug.body.data.program.title).toBe('Full Stack Java Live');
    await request(app).get(`/api/v1/public/learning/by-slug/${draft.slug}`).expect(404);
  });

  it('keeps web addresses unique and drops script links', async () => {
    const a = await program({ title: 'Data Analytics Bootcamp' });
    const b = await program({ title: 'Data Analytics Bootcamp', brochure: 'javascript:alert(1)', canonicalUrl: 'https://www.qaroo.in/x' });
    expect(a.slug).toBe('data-analytics-bootcamp');
    expect(b.slug).toBe('data-analytics-bootcamp-2');
    expect(b.brochure).toBe('');
    expect(b.canonicalUrl).toBe('https://www.qaroo.in/x');
  });

  it('serves page copy, with an empty page when nothing is stored', async () => {
    const empty = await request(app).get('/api/v1/public/content/mou').expect(200);
    expect(empty.body.data.content).toMatchObject({ page: 'mou', data: {} });
    await request(app).get('/api/v1/public/content/admin').expect(400);

    await owner.put('/api/v1/cms/content/footer', { data: { tagline: 'One team', socials: [{ url: 'javascript:alert(1)' }, { url: 'https://x.com/qaroo' }] } }).expect(200);
    const footer = (await request(app).get('/api/v1/public/content/footer').expect(200)).body.data.content.data;
    expect(footer.tagline).toBe('One team');
    expect(footer.socials).toEqual([{ url: '' }, { url: 'https://x.com/qaroo' }]);
  });

  it('counts published MOUs and CSR projects and offers their categories', async () => {
    const before = (await request(app).get('/api/v1/public/stats').expect(200)).body.data;
    await owner.post('/api/v1/cms/mous', { name: 'Partner University', tag: 'Skill   University', status: 'published' }).expect(201);
    await owner.post('/api/v1/cms/mous', { name: 'Draft Partner', tag: 'Brand New Category' }).expect(201);
    await owner.post('/api/v1/cms/csr', { title: 'Village Coding Camp', year: '25-26', tag: 'Education Access', status: 'published' }).expect(201);
    const after = (await request(app).get('/api/v1/public/stats').expect(200)).body.data;
    expect(after.mouCount).toBe(before.mouCount + 1);
    expect(after.csrCount).toBe(before.csrCount + 1);

    const categories = (await request(app).get('/api/v1/public/mous/categories').expect(200)).body.data.categories;
    expect(categories).toEqual(expect.arrayContaining(['Skill University', 'Unverified', 'Brand New Category']));
    await owner.post('/api/v1/cms/mous', { name: 'No Category' }).expect(400);
    await owner.post('/api/v1/cms/csr', { title: 'No Year' }).expect(400);
  });
});

describe('images', () => {
  it('moves uploaded images to the media store and serves them by content type', async () => {
    const mou = (await owner.post('/api/v1/cms/mous', { name: 'Photo MOU', tag: 'Career Training', images: [pngDataUrl], status: 'published' }).expect(201)).body.data.mou;
    expect(mou.images).toHaveLength(1);
    expect(mou.images[0]).toMatch(/^\/api\/v1\/public\/media\/[0-9a-f-]{36}$/);

    const image = await request(app).get(mou.images[0]).expect(200);
    expect(image.headers['content-type']).toBe('image/png');
    expect(image.headers['cache-control']).toContain('immutable');
    expect(Buffer.compare(image.body as Buffer, PNG)).toBe(0);

    // The same picture again is stored once.
    const again = (await owner.post('/api/v1/cms/media', { dataUrl: pngDataUrl }).expect(201)).body.data.url;
    expect(again).toBe(mou.images[0]);
  });

  it('refuses images that are not what they claim, and SVG', async () => {
    const svg = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64')}`;
    await owner.post('/api/v1/cms/media', { dataUrl: svg }).expect(400);
    const fake = `data:image/png;base64,${Buffer.from('<html>not an image</html>').toString('base64')}`;
    await owner.post('/api/v1/cms/mous', { name: 'Fake image', tag: 'Career Training', logo: fake }).expect(400);
  });
});

describe('who may change the website', () => {
  it('needs a session, the CSRF header, and the right permission', async () => {
    await request(app).get('/api/v1/cms/learning').expect(401);
    const reader = await clientWith(app, { permissions: ['website:read'] });
    await reader.get('/api/v1/cms/learning').expect(200);
    await reader.post('/api/v1/cms/learning', { title: 'Not allowed' }).expect(403);
    // A state change without the CSRF header is refused before anything else.
    await owner.agent.post('/api/v1/cms/learning').send({ title: 'No token' }).expect(403);
  });

  it('keeps a writer to drafts: publishing and removing need website:publish', async () => {
    const writer = await clientWith(app, { permissions: ['website:read', 'website:write'] });
    const created = (await writer.post('/api/v1/cms/business-solutions', { title: 'CRM Setup', status: 'published' }).expect(201)).body.data.solution;
    expect(created.status).toBe('draft');
    await writer.post(`/api/v1/cms/business-solutions/${created._id}/publish`).expect(403);
    await writer.del(`/api/v1/cms/business-solutions/${created._id}`).expect(403);

    const published = (await owner.post(`/api/v1/cms/business-solutions/${created._id}/publish`).expect(200)).body.data.solution;
    expect(published.status).toBe('published');
    // An edit by the writer keeps it published; it cannot take it down either.
    const edited = (await writer.put(`/api/v1/cms/business-solutions/${created._id}`, { title: 'CRM Setup & Training', status: 'draft' }).expect(200)).body.data.solution;
    expect(edited.status).toBe('published');
    expect(edited.slug).toBe('crm-setup-training');
  });

  it('lets HR run vacancies without touching the rest of the website', async () => {
    const hr = await clientWith(app, { permissions: ['jobPostings:read', 'jobPostings:write'] });
    const job = (await hr.post('/api/v1/cms/careers', { title: `Trainer ${unique()}`, status: 'published', employmentType: 'PART_TIME' }).expect(201)).body.data.job;
    expect(job).toMatchObject({ status: 'published', employmentType: 'PART_TIME' });
    await hr.post('/api/v1/cms/learning', { title: 'Not theirs' }).expect(403);
    await hr.del(`/api/v1/cms/careers/${job._id}`).expect(204);
  });
});

describe('contact and brochure forms', () => {
  it('turns an enquiry with a phone number into a lead, and a repeat into a note on it', async () => {
    const number = phone();
    await request(app).post('/api/v1/public/contact').send({ name: 'Asha', email: 'asha@example.com', phone: number, interest: 'Data Analytics', message: 'Fees?' }).expect(201);
    await request(app).post('/api/v1/public/contact').send({ name: 'Asha K', email: 'asha@example.com', phone: number, message: 'Any weekend batch?' }).expect(201);

    const leads = (await owner.get(`/api/v1/leads?search=${number}`).expect(200)).body.data.items;
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({ name: 'Asha', sourceName: 'Website', status: 'new' });
    const detail = (await owner.get(`/api/v1/leads/${leads[0].id}`).expect(200)).body.data;
    expect(detail.notes).toContain('Fees?');
    expect(detail.activities.some((a: { type: string; note: string | null }) => a.type === 'note' && a.note?.includes('weekend batch'))).toBe(true);

    const messages = (await owner.get('/api/v1/cms/messages?search=asha@example.com').expect(200)).body.data.messages;
    expect(messages).toHaveLength(2);
    expect(messages.every((m: { leadId: string }) => m.leadId === leads[0].id)).toBe(true);
  });

  it('keeps an email-only enquiry as a message, and records brochure requests under their own source', async () => {
    await request(app).post('/api/v1/public/contact').send({ name: 'Mail Only', email: 'mail-only@example.com', message: 'Please email me' }).expect(201);
    const [message] = (await owner.get('/api/v1/cms/messages?search=mail-only@example.com').expect(200)).body.data.messages;
    expect(message.leadId).toBeNull();

    await request(app).post('/api/v1/public/contact').send({ name: 'Brochure', email: 'b@example.com', source: 'brochure', resource: 'Java' }).expect(422);
    const number = phone();
    await request(app).post('/api/v1/public/contact').send({ name: 'Brochure Reader', email: 'b@example.com', phone: number, source: 'brochure', resource: 'Java' }).expect(201);
    const [lead] = (await owner.get(`/api/v1/leads?search=${number}`).expect(200)).body.data.items;
    expect(lead.sourceName).toBe('Website brochure download');

    await request(app).post('/api/v1/public/contact').send({ name: 'No message', email: 'n@example.com' }).expect(422);
    await request(app).post('/api/v1/public/contact').send({ name: 'Bad phone', email: 'p@example.com', phone: 'call me', message: 'hi' }).expect(422);
  });

  it('lets the enquiry team work the messages, and nobody else', async () => {
    await request(app).post('/api/v1/public/contact').send({ name: 'Worked', email: 'worked@example.com', message: 'Hello' }).expect(201);
    const [m] = (await owner.get('/api/v1/cms/messages?search=worked@example.com').expect(200)).body.data.messages;
    expect((await owner.post(`/api/v1/cms/messages/${m._id}/read`).expect(200)).body.data.message.status).toBe('read');
    expect((await owner.post(`/api/v1/cms/messages/${m._id}/remarks`, { remarks: 'Called back' }).expect(200)).body.data.message.remarks).toBe('Called back');
    expect((await owner.post(`/api/v1/cms/messages/${m._id}/resolve`).expect(200)).body.data.message.status).toBe('resolved');

    const editor = await clientWith(app, { permissions: ['website:read', 'website:write'] });
    await editor.get('/api/v1/cms/messages').expect(403);
    await owner.del(`/api/v1/cms/messages/${m._id}`).expect(204);
  });
});

describe('job applications', () => {
  let job: { _id: string; slug: string; title: string };

  beforeAll(async () => {
    job = (await owner.post('/api/v1/cms/careers', { title: `Python Trainer ${unique()}`, status: 'published' }).expect(201)).body.data.job;
  });

  const apply = (fields: Record<string, string>, file?: { buffer: Buffer; name: string }) => {
    let req = request(app).post('/api/v1/public/applications');
    for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
    if (file) req = req.attach('resume', file.buffer, file.name);
    return req;
  };
  const applicant = () => ({ name: 'Ravi', email: `ravi${unique()}@example.com`, phone: phone(), declaration: 'true' });

  it('accepts an application for a published vacancy, with a PDF resume HR can open', async () => {
    const fields = { ...applicant(), jobSlug: job.slug, qualification: 'B.E.' };
    await apply(fields, { buffer: PDF, name: 'ravi-cv.pdf' }).expect(201);

    const { applications } = (await owner.get(`/api/v1/cms/applications?search=${fields.email}`).expect(200)).body.data;
    expect(applications).toHaveLength(1);
    expect(applications[0]).toMatchObject({ jobTitle: job.title, status: 'new', hasResume: true, qualification: 'B.E.' });

    const download = await owner.get(`/api/v1/cms/applications/${applications[0]._id}/resume`).expect(200);
    expect(download.headers['content-type']).toBe('application/pdf');
    expect(download.headers['content-disposition']).toMatch(/^attachment/);
    const inline = await owner.get(`/api/v1/cms/applications/${applications[0]._id}/resume?inline=1`).expect(200);
    expect(inline.headers['content-security-policy']).toContain("frame-ancestors 'self'");
  });

  it('refuses closed vacancies, files that are not what they claim, and a missing declaration', async () => {
    const draft = (await owner.post('/api/v1/cms/careers', { title: `Draft Role ${unique()}` }).expect(201)).body.data.job;
    await apply({ ...applicant(), jobSlug: draft.slug }).expect(404);
    await apply(applicant(), { buffer: Buffer.from('<html>not a pdf</html>'), name: 'cv.pdf' }).expect(422);
    await apply(applicant(), { buffer: Buffer.from('MZ fake program'), name: 'cv.exe' }).expect(422);
    const { declaration: _omit, ...undeclared } = applicant();
    await apply(undeclared).expect(422);
  });

  it('moves applications through the stages; reading them is not changing them', async () => {
    const fields = applicant();
    await apply(fields).expect(201);
    const [a] = (await owner.get(`/api/v1/cms/applications?search=${fields.email}`).expect(200)).body.data.applications;

    const viewer = await clientWith(app, { permissions: ['applications:read'] });
    await viewer.get(`/api/v1/cms/applications/${a._id}`).expect(200);
    await viewer.post(`/api/v1/cms/applications/${a._id}/status`, { status: 'reviewed' }).expect(403);

    await owner.post(`/api/v1/cms/applications/${a._id}/status`, { status: 'shortlisted' }).expect(422);
    const moved = (await owner.post(`/api/v1/cms/applications/${a._id}/status`, { status: 'scheduled', interviewAttended: 'yes', notes: 'Strong' }).expect(200)).body.data.application;
    expect(moved).toMatchObject({ status: 'scheduled', interviewAttended: 'yes', notes: 'Strong' });

    const notices = (await owner.get('/api/v1/notifications').expect(200)).body.data;
    expect(JSON.stringify(notices)).toContain('New application from Ravi');
  });
});

describe('browser error reports', () => {
  it('are accepted from visitors without a session', async () => {
    await request(app).post('/api/v1/public/client-errors').send({ message: 'TypeError: x is undefined', url: 'https://www.qaroo.in/', extra: { line: 3 } }).expect(201);
  });
});
