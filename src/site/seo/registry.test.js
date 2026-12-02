/**
 * The website's search rules: one address per page, every course page
 * complete, FAQ structured data equal to the visible FAQ, prices only from
 * real fees, the business details only from company.js, and a sitemap with
 * each page once.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sitePages } from '../../../scripts/site/pages.mjs';
import { COMPANY } from '../data/company.js';
import { COURSE_FACTS } from '../data/courseFacts.js';
import { COURSE_PROGRAMS, RELATED_COURSES } from '../data/coursePrograms.js';
import { STUDENT_REVIEWS } from '../data/reviews.js';
import { SEO_PAGES } from '../data/seoData.js';
import * as R from './registry.js';

const SITE = 'https://www.qaroo.in';

describe('course pages', () => {
  it('cover every course the institute asked to rank for', () => {
    const wanted = {
      'ui/ux': '/courses/ui-ux-design-course-coimbatore',
      'full stack (MERN)': '/courses/full-stack-developer-course-coimbatore',
      'ai and ml': '/courses/ai-machine-learning-course-coimbatore',
      'data analyst': '/courses/data-analyst-course-coimbatore',
      'data science': '/courses/data-science-course-coimbatore',
      'graphic design': '/courses/graphic-design-course-coimbatore',
      '3d and animation': '/courses/3d-animation-course-coimbatore',
      'ethical hacking': '/courses/ethical-hacking-course-coimbatore',
      'cyber security': '/courses/cyber-security-course-coimbatore',
      tally: '/courses/tally-course-coimbatore',
      java: '/courses/java-course-coimbatore',
      python: '/courses/python-course-coimbatore',
      'html and css': '/courses/web-designing-course-coimbatore',
      figma: '/courses/figma-course-coimbatore',
      'digital marketing': '/courses/digital-marketing-course-coimbatore',
      aws: '/courses/aws-course-coimbatore',
      azure: '/courses/azure-course-coimbatore',
      'cloud computing': '/courses/cloud-computing-course-coimbatore',
      'software testing': '/courses/software-testing-course-coimbatore',
    };
    const paths = R.COURSE_PAGES.map((c) => c.path);
    for (const [topic, path] of Object.entries(wanted)) expect(paths, topic).toContain(path);
    expect(SEO_PAGES['/courses/full-stack-developer-course-coimbatore'].title).toMatch(/MERN/);
  });

  it('each have content, a unique title, a full-length description and their own address', () => {
    const titles = new Set();
    for (const c of R.COURSE_PAGES) {
      const program = R.findProgram(c.seo.internalSlug);
      expect(program, c.path).toBeTruthy();
      expect(program.modules.length, `${c.path} syllabus`).toBeGreaterThanOrEqual(7);
      expect(program.faq.length + (c.seo.faqs?.length ?? 0), `${c.path} faqs`).toBeGreaterThanOrEqual(5);
      expect(c.seo.h1, c.path).toMatch(/Coimbatore/);
      expect(c.seo.title.length, `${c.path} title`).toBeLessThanOrEqual(65);
      expect(c.seo.description.length, `${c.path} description`).toBeGreaterThanOrEqual(120);
      expect(c.seo.description.length, `${c.path} description`).toBeLessThanOrEqual(165);
      expect(titles.has(c.seo.title), `duplicate title ${c.seo.title}`).toBe(false);
      titles.add(c.seo.title);
      expect(c.seo.canonical).toBe(`${SITE}${c.path}`);
      expect(c.seo.breadcrumbs.at(-1).item).toBe(`${SITE}${c.path}`);
      expect(COURSE_FACTS[c.path], `${c.path} has a facts entry`).toBeTruthy();
    }
  });

  it('link only to course pages that exist', () => {
    for (const [from, list] of Object.entries(RELATED_COURSES)) {
      expect(SEO_PAGES[from], from).toBeTruthy();
      for (const to of list) expect(SEO_PAGES[to], `${from} -> ${to}`).toBeTruthy();
    }
  });

  it('make no claims in the new content that only the institute can back up', () => {
    // Fees, placement rates and guarantees belong in courseFacts.js, from the institute.
    const text = JSON.stringify(COURSE_PROGRAMS);
    expect(text).not.toMatch(/%|₹|\bRs\.?\s?\d|guarantee|100 ?percent|No\.? ?1|best institute/i);
  });

  it('publish no fee amount, and give a duration that follows the syllabus at 2 hours a day', () => {
    for (const c of R.COURSE_PAGES) {
      const facts = COURSE_FACTS[c.path];
      const topics = R.findProgram(c.seo.internalSlug).modules.reduce((n, m) => n + m.items.length, 0);
      // The institute does not publish fees: no amount on the page, in the FAQ or in the data.
      expect(facts.fee, `${c.path} fee`).toBeNull();
      expect(facts.feeOnRequest).toBe(true);
      expect(R.factRows(facts).find((r) => r.label === 'Course fee').value).toMatch(/^Call .+ or WhatsApp .+ for the current fee\.$/);
      expect(JSON.stringify(R.factFaqs(c.seo.courseName, facts))).not.toMatch(/₹|Rs\.? ?\d/);
      expect(facts.hours % 12, `${c.path} whole weeks of 6 x 2-hour classes`).toBe(0);
      expect(facts.hours, `${c.path} at least one 2-hour class per topic`).toBeGreaterThanOrEqual(topics * 2);
      expect(facts.duration.startsWith(`${facts.hours / 12} weeks`), `${c.path} duration`).toBe(true);
      expect(facts.batches).toBe('2 hours a day, Monday to Saturday');
      expect(facts.trainerNote).toMatch(/^Certified .+ trainers/);
      // No invented people, dates or results.
      expect(facts.trainers).toEqual([]);
      expect(facts.placements).toBe('');
      expect(facts.hiringPartners).toEqual([]);
      expect(facts.nextBatch).toBe('');
      const schema = R.courseSchema(c.path, c.seo, R.findProgram(c.seo.internalSlug), facts);
      expect(schema.offers, `${c.path} must not carry a price that the page does not show`).toBeUndefined();
      expect(schema.hasCourseInstance[0].courseWorkload).toBe(`PT${facts.hours}H`);
    }
  });

  it('show a fact only when it is given (nothing is a placeholder)', () => {
    expect(R.factRows({})).toEqual([]);
    expect(R.factFaqs('UI/UX Design Course', {})).toEqual([]);
    const facts = { fee: 45000, feeNote: 'Including GST.', duration: '4 months', hours: 120, modes: ['Classroom', 'Online'], batches: 'Weekend batches', nextBatch: '', trainers: [{ name: 'A Trainer', role: 'UX Lead', experience: '8 years' }], placements: '', hiringPartners: [] };
    expect(R.factRows(facts).map((r) => r.label)).toEqual(['Course fee', 'Duration', 'Training hours', 'Learning modes', 'Batches']);
    const questions = R.factFaqs('UI/UX Design Course', facts).map((f) => f.q);
    expect(questions).toEqual([
      'What is the fee for the UI/UX Design Course in Coimbatore?',
      'How long is the UI/UX Design Course?',
      'Is the UI/UX Design Course available in the classroom and online?',
      'Who are the trainers for the UI/UX Design Course?',
    ]);
  });
});

describe('one address per page', () => {
  it('drops trailing slashes and points duplicates at their course or service page', () => {
    expect(R.canonicalPath('/courses/ui-ux-design-course-coimbatore/')).toBe('/courses/ui-ux-design-course-coimbatore');
    expect(R.canonicalPath('/learning-programs/ui-ux-design')).toBe('/courses/ui-ux-design-course-coimbatore');
    expect(R.canonicalPath('/learning-programs/graphic-design-animation')).toBe('/courses/graphic-design-course-coimbatore');
    expect(R.canonicalPath('/learning-programs/software-testing')).toBe('/courses/software-testing-course-coimbatore');
    expect(R.canonicalPath('/business-solutions/web-development')).toBe('/services/software-web-development');
    expect(R.canonicalPath('/business-solutions/software-development')).toBe('/services/software-web-development');
    expect(R.canonicalPath('/business-solutions/ui-ux-design')).toBe('/services/ui-ux-branding');
    expect(R.canonicalPath('/business-solutions/ux-research')).toBe('/services/ui-ux-branding');
    expect(R.canonicalPath('/about.html')).toBe('/about');
    expect(R.canonicalUrl('/')).toBe(`${SITE}/`);
    expect(R.programPath('ui-ux-design')).toBe('/courses/ui-ux-design-course-coimbatore');
  });

  it('never ends an address in SEO_PAGES with a slash (except the home page)', () => {
    const text = JSON.stringify(SEO_PAGES);
    expect(text).not.toMatch(/qaroo\.in\/[^"]+\/"/);
  });
});

describe('FAQs and structured data', () => {
  it('declare exactly the FAQ the page shows', () => {
    for (const c of R.COURSE_PAGES) {
      const program = R.findProgram(c.seo.internalSlug);
      const facts = R.factsFor(c.path);
      const shown = R.courseFaqs(c.seo, program, facts).map((f) => f.q);
      const schemas = R.coursePageSchemas(c.path, c.seo, program, facts);
      const faq = schemas.find((s) => s['@type'] === 'FAQPage');
      expect(faq.mainEntity.map((q) => q.name), c.path).toEqual(shown);
      expect(new Set(shown).size, `${c.path} repeats a question`).toBe(shown.length);
    }
  });

  it('give a course a price only from a real fee', () => {
    const c = R.COURSE_PAGES.find((p) => p.path === '/courses/data-science-course-coimbatore');
    const program = R.findProgram(c.seo.internalSlug);
    const without = R.courseSchema(c.path, c.seo, program, null);
    expect(without['@context']).toBe('https://schema.org');
    expect(without.offers).toBeUndefined();
    expect(without.provider['@id']).toBe(`${SITE}/#organization`);
    const withFee = R.courseSchema(c.path, c.seo, program, { fee: 40000, modes: ['Online'], hours: 100 });
    expect(withFee.offers).toMatchObject({ price: 40000, priceCurrency: 'INR', category: 'Paid' });
    expect(withFee.hasCourseInstance).toMatchObject([{ courseMode: 'Online', courseWorkload: 'PT100H' }]);
  });

  it('take the name, address and phone only from company.js, and index.html carries the same', () => {
    const org = R.organizationSchema();
    const offices = org['@graph'].slice(2);
    expect(offices.map((o) => o.address.streetAddress)).toEqual(COMPANY.offices.map((o) => o.address.street));
    expect(offices[1].telephone).toBe('+91-99449-91217');
    const html = readFileSync(resolve(__dirname, '../../../index.html'), 'utf8');
    const block = html.match(/<script type="application\/ld\+json" id="org-schema">([\s\S]*?)<\/script>/);
    expect(block, 'index.html org-schema block').toBeTruthy();
    expect(JSON.parse(block[1])).toEqual(org);
  });
});

describe('old addresses', () => {
  it('are permanently redirected in vercel.json, exactly as the registry maps them', () => {
    const vercel = JSON.parse(readFileSync(resolve(__dirname, '../../../vercel.json'), 'utf8'));
    const configured = new Map(vercel.redirects.filter((r) => /^\/(learning-programs|business-solutions)\//.test(r.source)).map((r) => [r.source, r]));
    const wanted = R.legacyRedirects();
    expect(configured.size).toBe(wanted.length);
    for (const w of wanted) expect(configured.get(w.source), w.source).toMatchObject({ destination: w.destination, permanent: true });
    // The address Google ranks today moves to the course page.
    expect(R.redirectFor('/learning-programs/ui-ux-design')).toBe('/courses/ui-ux-design-course-coimbatore');
    expect(R.redirectFor('/learning-programs/software-testing')).toBe('/courses/software-testing-course-coimbatore');
    expect(R.redirectFor('/business-solutions/software-development')).toBe('/services/software-web-development');
    expect(R.redirectFor('/business-solutions/ux-research')).toBe('/services/ui-ux-branding');
  });
});

describe('student reviews', () => {
  it('are all publishable as stored (consent, rating, name, text, date, an existing course)', () => {
    for (const r of STUDENT_REVIEWS) {
      expect(R.isPublishableReview(r), JSON.stringify(r)).toBe(true);
      expect(SEO_PAGES[r.course], r.course).toBeTruthy();
    }
  });

  it('count only with consent, and give a course stars only when it has reviews', () => {
    const path = '/courses/python-course-coimbatore';
    const list = [
      { course: path, name: 'A', rating: 5, text: 't', date: '2026-11-01', consent: true },
      { course: path, name: 'B', rating: 2, text: 't', date: '2026-11-02', consent: true },
      { course: path, name: 'C', rating: 5, text: 't', date: '2026-11-03', consent: false },
      { course: path, name: 'D', rating: 6, text: 't', date: '2026-11-04', consent: true },
    ];
    const reviews = R.reviewsFor(path, list);
    expect(reviews.map((r) => r.name)).toEqual(['B', 'A']);
    expect(R.reviewSummary(reviews)).toEqual({ count: 2, average: 3.5 });
    const c = R.courseSeo(path);
    const program = R.findProgram(c.internalSlug);
    expect(R.courseSchema(path, c, program, null, reviews).aggregateRating).toMatchObject({ ratingValue: 3.5, reviewCount: 2 });
    expect(R.courseSchema(path, c, program, null, []).aggregateRating).toBeUndefined();
  });
});

describe('the sitemap and prerendered pages', () => {
  it('list each page once, at its own address only', () => {
    const pages = sitePages();
    const listed = pages.filter((p) => p.index && p.ownCanonical).map((p) => p.route);
    expect(new Set(listed).size).toBe(listed.length);
    for (const c of R.COURSE_PAGES) expect(listed).toContain(c.path);
    expect(listed).not.toContain('/learning-programs/ui-ux-design');
    // Redirected addresses are never built.
    expect(pages.map((p) => p.route)).not.toContain('/learning-programs/ui-ux-design');
    expect(pages.map((p) => p.route)).not.toContain('/business-solutions/web-development');
    expect(listed.every((r) => r === '/' || !r.endsWith('/'))).toBe(true);
    const titles = pages.filter((p) => p.ownCanonical).map((p) => p.title);
    expect(new Set(titles).size, 'unique titles').toBe(titles.length);
  });
});
