/**
 * Builds real HTML for every public website page (scripts/site/pages.mjs),
 * so search engines and link previews see each page's own title,
 * description, canonical address, headings, content and structured data
 * without running JavaScript. The app then takes over in the browser.
 *
 * Writes:
 *   dist/index.html            the home page
 *   dist/<route>.html          every other page (served at /<route>: vercel.json cleanUrls)
 *   dist/spa.html              the app shell for any other address: no canonical, so an
 *                              unknown address never claims to be the home page; the app
 *                              marks a page that does not exist "noindex"
 *   dist/404.html              not found
 *
 * Optional, from the build environment (never committed):
 *   GOOGLE_SITE_VERIFICATION   Search Console HTML-tag token
 *   BING_SITE_VERIFICATION     Bing Webmaster Tools token
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPANY } from '../../src/site/data/company.js';
import { EMI_AVAILABLE, TRAINER_EXPERIENCE_LINE, TRUST_SECTION_PATHS } from '../../src/site/data/courseFacts.js';
import { BUSINESS_SOLUTIONS } from '../../src/site/data/businessSolutions.js';
import { GUIDES } from '../../src/site/data/guidesData.js';
import { PROGRAMS } from '../../src/site/data/programs.js';
import { SEO_PAGES } from '../../src/site/data/seoData.js';
import * as R from '../../src/site/seo/registry.js';
import { fileFor, sitePages } from './pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TESTIMONIALS = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/site/data/testimonials.json'), 'utf8'));
const PLACEMENT_COMPANIES = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/site/data/placements.json'), 'utf8'));
const DIST = path.join(ROOT, 'dist');
const INDEX_HTML = path.join(DIST, 'index.html');

if (!fs.existsSync(INDEX_HTML)) {
  console.error('[prerender] dist/index.html not found. Run vite build first.');
  process.exit(1);
}
const template = fs.readFileSync(INDEX_HTML, 'utf8');

// dist/ is not emptied between builds (vite emptyOutDir: false, the server
// bundle lives there too), so remove what an earlier run wrote: the files in
// its manifest, and the folder-style pages (courses/x/index.html) of the
// previous layout. A page that no longer exists must not stay published.
const MANIFEST = path.join(DIST, '.prerendered.json');
const stale = new Set();
try {
  for (const f of JSON.parse(fs.readFileSync(MANIFEST, 'utf8'))) stale.add(path.join(DIST, f));
} catch {
  // first run
}
(function findLegacy(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'assets') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) findLegacy(p);
    else if (e.name === 'index.html' && dir !== DIST) stale.add(p);
  }
})(DIST);
for (const f of stale) if (f !== INDEX_HTML) fs.rmSync(f, { force: true });
(function pruneEmpty(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name === 'assets') continue;
    const p = path.join(dir, e.name);
    pruneEmpty(p);
    if (fs.readdirSync(p).length === 0) fs.rmdirSync(p);
  }
})(DIST);
const written = [];

/* HTML helpers ---------------------------------------------------------------- */

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
const list = (items, cls = 'pr-list') => (items?.length ? `<ul class="${cls}">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : '');
const para = (text) => String(text ?? '').split(/\n\n+/).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('');
const section = (title, inner) => (inner ? `<section class="pr-section"><h2>${esc(title)}</h2>${inner}</section>` : '');
const link = (href, text) => `<a href="${esc(href)}">${esc(text)}</a>`;

const STYLE = `<style>
.pr-hero{padding:56px 20px;background:linear-gradient(135deg,#172A46 0%,#B3262D 100%);color:#fff}
.pr-wrap{max-width:1140px;margin:0 auto}
.pr-hero h1{font-size:clamp(2rem,4vw,3rem);font-weight:800;margin:10px 0}
.pr-hero p{max-width:760px;opacity:.92;line-height:1.6}
.pr-crumbs{display:flex;gap:8px;list-style:none;padding:0;margin:0 0 12px;font-size:14px;opacity:.85}
.pr-crumbs a,.pr-hero a{color:#fff}
.pr-eyebrow{text-transform:uppercase;letter-spacing:2px;font-weight:700;color:#F4C430;margin:0}
.pr-main{max-width:1140px;margin:0 auto;padding:24px 20px 60px;line-height:1.65;color:#2d3748}
.pr-section{margin-top:36px}
.pr-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:8px 24px;padding-left:18px}
.pr-module{border:1px solid #e2e8f0;border-radius:8px;padding:14px 18px;margin:10px 0}
.pr-module h3{margin:0 0 6px;font-size:17px;color:#172A46}
.pr-faq h3{font-size:17px;color:#172A46;margin:18px 0 4px}
.pr-facts{display:grid;grid-template-columns:max-content 1fr;gap:6px 20px}
.pr-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;padding:0;list-style:none}
.pr-cards li{border:1px solid #e2e8f0;border-radius:10px;padding:18px}
.pr-cards h3{margin:0 0 6px;font-size:17px}
.pr-cta{margin-top:44px;background:#f8f9fa;padding:26px;border-radius:12px;text-align:center}
</style>`;

function hero({ eyebrow, h1, text, crumbs }) {
  const trail = crumbs?.length
    ? `<nav aria-label="Breadcrumb"><ol class="pr-crumbs">${crumbs.map((c, i) => (i < crumbs.length - 1 ? `<li>${link(c.href, c.name)} /</li>` : `<li aria-current="page">${esc(c.name)}</li>`)).join('')}</ol></nav>`
    : '';
  return `<header class="pr-hero"><div class="pr-wrap">${trail}${eyebrow ? `<p class="pr-eyebrow">${esc(eyebrow)}</p>` : ''}<h1>${esc(h1)}</h1>${text ? `<p>${esc(text)}</p>` : ''}</div></header>`;
}

const cta = (heading, text) => `<div class="pr-cta"><h2>${esc(heading)}</h2><p>${esc(text)}</p><p>${link('/contact', 'Enquire now')} · Call <a href="tel:${esc(COMPANY.primaryPhone.replace(/[^+\d]/g, ''))}">${esc(COMPANY.primaryPhone)}</a></p></div>`;

const faqHtml = (faqs) => (faqs.length ? `<section class="pr-section pr-faq"><h2>Frequently asked questions</h2>${faqs.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}</section>` : '');

const courseCards = (courses) => `<ul class="pr-cards">${courses.map((c) => `<li><h3>${link(c.path, c.name)}</h3><p>${esc(c.description)}</p></li>`).join('')}</ul>`;

/* Page bodies ----------------------------------------------------------------- */

function programBody(page, { seo, program, coursePath }) {
  const facts = coursePath ? R.factsFor(coursePath) : null;
  const rows = R.factRows(facts);
  const showTrustSections = Boolean(coursePath && TRUST_SECTION_PATHS.has(coursePath));
  const visibleRows = showTrustSections ? rows.filter((r) => r.label !== 'Course fee') : rows;
  const trainers = facts?.trainers ?? [];
  const faqs = R.courseFaqs(seo, program, facts);
  const related = coursePath ? R.relatedCourses(coursePath) : [];
  const courseTestimonials = (Array.isArray(TESTIMONIALS) ? TESTIMONIALS : [])
    .filter((t) => t && (!t.course || t.course === coursePath || t.course === program.slug))
    .slice(0, 5);
  const courseCompanies = (Array.isArray(PLACEMENT_COMPANIES) ? PLACEMENT_COMPANIES : [])
    .filter((c) => c && (!c.course || c.course === coursePath || c.course === program.slug));
  const testimonialsHtml = courseTestimonials.length
    ? section('What our students say', courseTestimonials.map((t) => `<figure class="pr-module"><blockquote>${esc(t.reviewText)}</blockquote><figcaption>${esc(t.name)}${t.companyJoined ? ` · ${esc(t.companyJoined)}` : ''}${t.monthYear ? ` · ${esc(t.monthYear)}` : ''}</figcaption></figure>`).join(''))
    : '';
  const companiesHtml = courseCompanies.length
    ? section('Where our students work', list(courseCompanies.map((c) => (typeof c === 'string' ? c : c.name))))
    : '';
  const trainersHtml = showTrustSections
    ? section('Your trainers', `<p>${esc(TRAINER_EXPERIENCE_LINE)}${program.tools?.length ? `, teaching hands-on projects with ${esc(program.tools.join(', '))}.` : '.'}</p>`)
    : '';
  const feeBoxHtml = (showTrustSections || visibleRows.length > 0 || trainers.length > 0)
    ? section(
        'Fees, duration and batches',
        `${showTrustSections ? `<ul class="pr-list">${EMI_AVAILABLE ? '<li>Interest-free EMI available</li>' : ''}<li>Free demo class</li>${facts?.nextBatch ? `<li>Next batch starts: ${esc(facts.nextBatch)}</li>` : ''}</ul><p><a href="tel:${esc(COMPANY.primaryPhone.replace(/[^+\d]/g, ''))}">Call ${esc(COMPANY.primaryPhone)}</a> · WhatsApp ${esc(COMPANY.whatsapp)}</p>` : ''}${visibleRows.length ? `<dl class="pr-facts">${visibleRows.map((r) => `<dt>${esc(r.label)}</dt><dd>${esc(r.value)}</dd>`).join('')}</dl>` : ''}${!showTrustSections && trainers.length ? `<h3>Your trainers</h3>${list(trainers.map((t) => [t.name, t.role, t.experience].filter(Boolean).join(', ')))}` : ''}`,
      )
    : '';
  const crumbs = [
    { href: '/', name: 'Home' },
    { href: '/courses', name: 'Courses' },
    { href: coursePath || page.route, name: seo?.breadcrumb || program.pageName },
  ];
  const modules = (program.modules ?? []).map((m) => `<div class="pr-module"><h3>${esc(m.title)}</h3><p>${esc((m.items ?? []).join(' · '))}</p></div>`).join('');
  return `${hero({ eyebrow: 'Course in Coimbatore', h1: page.h1, text: program.shortDescription || page.description, crumbs })}
<main class="pr-main">
${section(`Why learn ${program.pageName}?`, para(program.fullDescription))}
${section('What makes this program valuable', list(program.highlights))}
${section('What you will learn', list(program.learn))}
${section('Tools and technologies', list(program.tools))}
${section(`${seo?.courseName || program.pageName} syllabus`, modules)}
${section('Career opportunities', list(program.careers))}
${section('Who can join', list(program.audience))}
${section('What you gain', list(program.benefits))}
${program.certification ? section('Certification', `<p>${esc(program.certification)}</p>`) : ''}
${program.placement ? section('Placement support', `<p>${esc(/95%\s*placement rate/i.test(program.placement) ? program.placement : `95% placement rate. ${program.placement}`)}</p>`) : ''}
${section(`Online ${seo?.courseName || program.courseName || program.pageName} with certificate`, `<p>${esc(`Classroom training at our Coimbatore centre (${COMPANY.offices[0].lines.join(' ')}, ${COMPANY.offices[0].landmark}, near Gandhipuram and Peelamedu) and live online classes in Tamil & English. Free career counselling & free demo class.`)}</p><p>${esc('Students from Tiruppur, Erode and Pollachi join at our Coimbatore centre or live online.')}</p>${program.modes?.length ? list(program.modes) : ''}`)}
${testimonialsHtml}
${companiesHtml}
${trainersHtml}
${feeBoxHtml}
${faqHtml(faqs)}
${related.length ? section('Related courses', courseCards(related)) : ''}
${cta(`Ready to start the ${seo?.courseName || program.pageName}?`, 'Talk to our counsellors for free career counselling, demo class scheduling, batch timings and fees, or visit our Coimbatore centre.')}
</main>`;
}

function solutionBody(page, { seo, solution, servicePath }) {
  const faqs = R.mergeFaqs(seo?.faqs ?? [], solution.faq ?? []);
  const crumbs = [
    { href: '/', name: 'Home' },
    { href: '/services', name: 'Services' },
    { href: servicePath || page.route, name: seo?.breadcrumb || solution.pageName },
  ];
  return `${hero({ eyebrow: 'Business Solution in Coimbatore', h1: page.h1, text: page.description, crumbs })}
<main class="pr-main">
${section('Overview', para(solution.fullDescription || solution.shortDescription))}
${section('Services and capabilities', list(solution.services))}
${section('Features', list(solution.features))}
${section('Benefits', list(solution.benefits))}
${section('Common use cases', list(solution.useCases))}
${section('Industries we serve', list(solution.industries))}
${faqHtml(faqs)}
${cta('Partner with Qaroo India', 'Offices in Coimbatore and Chennai. Tell us about your project and we will get back to you.')}
</main>`;
}

const officeHtml = () =>
  COMPANY.offices
    .map((o) => {
      const phonesList = o.id === 'coimbatore-office' ? COMPANY.phones : [o.phone || COMPANY.primaryPhone];
      const phoneLinks = phonesList.map((ph) => `<a href="tel:${esc(ph.replace(/[^+\d]/g, ''))}">${esc(ph)}</a>`).join(' · ');
      const extraLandmark = o.id === 'coimbatore-office' ? ' (near Gandhipuram & Peelamedu)' : '';
      return `<li><h3>${esc(o.title)}</h3><p>${o.lines.map(esc).join('<br>')}${o.landmark ? `<br>${esc(o.landmark + extraLandmark)}` : ''}</p><p>Phone: ${phoneLinks} · Email: <a href="mailto:${esc(COMPANY.email)}">${esc(COMPANY.email)}</a></p></li>`;
    })
    .join('');

function bodyFor(page) {
  switch (page.kind) {
    case 'home':
      return `${hero({ eyebrow: 'Coimbatore · Chennai', h1: page.h1, text: page.description })}
<main class="pr-main">
${section('IT courses in Coimbatore & Live Online', `<p>Classroom training in Coimbatore (near Gandhipuram &amp; Peelamedu) and live online classes in Tamil &amp; English with live projects, free career counselling &amp; demo class, and placement support.</p>${courseCards(R.COURSE_PAGES)}`)}
${section('Business solutions', `<ul class="pr-cards">${Object.entries(SEO_PAGES).filter(([r]) => r.startsWith('/services/')).map(([r, s]) => `<li><h3>${link(r, s.h1)}</h3><p>${esc(s.description)}</p></li>`).join('')}</ul>`)}
${faqHtml(SEO_PAGES['/'].faqs ?? [])}
${section('Visit us', `<ul class="pr-cards">${officeHtml()}</ul><p>Open ${esc(COMPANY.hours.days)}, ${esc(COMPANY.hours.time)}. Free career counselling &amp; free demo class.</p>`)}
</main>`;
    case 'about':
      return `${hero({ eyebrow: `Founded in ${COMPANY.foundingDate}`, h1: page.h1, text: page.description, crumbs: [{ href: '/', name: 'Home' }, { href: '/about', name: 'About' }] })}
<main class="pr-main">${section('Building digital solutions. Building careers.', `<p>Founded in ${esc(COMPANY.foundingDate)}, ${esc(COMPANY.name)} is a technology and career training company headquartered in Coimbatore, Tamil Nadu, with a branch office in ${link('/chennai', 'Pallavaram, Chennai')}. We build software, CRM and marketing solutions for businesses and run job-ready IT courses.</p>`)}
${section('Leadership', `<ul class="pr-cards">${(COMPANY.founders || []).map((f) => `<li><h3>${esc(f.name)}</h3><p>${esc(f.role)}</p></li>`).join('')}</ul>`)}
${section('Follow us & visit our offices', `<ul class="pr-cards">${officeHtml()}</ul><p>Follow us: ${(COMPANY.sameAs || []).map((u) => `<a href="${esc(u)}" rel="noopener noreferrer">${esc(u.includes('instagram') ? 'Instagram' : u.includes('facebook') ? 'Facebook' : u.includes('justdial') ? 'Justdial' : u)}</a>`).join(' · ')} · <a href="/app/verify">Verify student certificate</a></p>`)}
${section('Our courses', courseCards(R.COURSE_PAGES))}</main>`;
    case 'chennai':
      return `${hero({ eyebrow: 'Branch Office · Pallavaram, Chennai', h1: page.h1, text: page.description, crumbs: [{ href: '/', name: 'Home' }, { href: '/chennai', name: 'Chennai' }] })}
<main class="pr-main">${section('Pallavaram, Chennai branch office', `<p>${esc(COMPANY.offices[1].lines.join(' '))} (serving Pallavaram, Chromepet, Tambaram &amp; South Chennai) · Phone: ${esc(COMPANY.chennaiPhone)} · Email: ${esc(COMPANY.email)} (${esc(COMPANY.hours.days)}, ${esc(COMPANY.hours.time)}).</p>`)}
${section('IT courses available live online for Chennai learners', `<p>Classroom IT batches run at our Coimbatore head office. Students across Pallavaram, Chromepet, Tambaram and Chennai join live online classes in Tamil &amp; English with free career counselling and placement support.</p>${courseCards(R.COURSE_PAGES.slice(0, 6))}`)}
${section('Business solutions', `<ul class="pr-cards">${Object.entries(SEO_PAGES).filter(([r]) => r.startsWith('/services/')).map(([r, s]) => `<li><h3>${link(r, s.h1)}</h3><p>${esc(s.description)}</p></li>`).join('')}</ul>`)}
${faqHtml(SEO_PAGES['/chennai'].faqs ?? [])}</main>`;
    case 'guides-hub':
      return `${hero({ eyebrow: 'Career & Course Guides', h1: page.h1, text: page.description, crumbs: [{ href: '/', name: 'Home' }, { href: '/guides', name: 'Guides' }] })}
<main class="pr-main">${section('All career guides', `<ul class="pr-cards">${GUIDES.map((g) => `<li><h3>${link(`/guides/${g.slug}`, g.h1)}</h3><p>${esc(g.description)}</p></li>`).join('')}</ul>`)}</main>`;
    case 'guide': {
      const g = page.guide;
      const guideCourses = R.COURSE_PAGES.filter((c) => g.relatedCourses.includes(c.path));
      return `${hero({ eyebrow: g.category, h1: page.h1, text: page.description, crumbs: [{ href: '/', name: 'Home' }, { href: '/guides', name: 'Guides' }, { href: page.route, name: g.h1 }] })}
<main class="pr-main">${section('Overview', `<p>${esc(g.intro)}</p>`)}
${g.sections.map((s) => section(s.heading, `<p>${esc(s.body)}</p>`)).join('')}
${section('Key takeaways', list(g.takeaways))}
${guideCourses.length ? section('Recommended courses', courseCards(guideCourses)) : ''}</main>`;
    }
    case 'contact':
      return `${hero({ eyebrow: 'Contact us', h1: page.h1, text: page.description, crumbs: [{ href: '/', name: 'Home' }, { href: '/contact', name: 'Contact' }] })}
<main class="pr-main">${section('Our offices in Tamil Nadu', `<ul class="pr-cards">${officeHtml()}</ul><p>Open ${esc(COMPANY.hours.days)}, ${esc(COMPANY.hours.time)}.</p>`)}</main>`;
    case 'courses-hub':
      return `${hero({ eyebrow: 'Career training', h1: page.h1, text: page.description, crumbs: [{ href: '/', name: 'Home' }, { href: '/courses', name: 'Courses' }] })}
<main class="pr-main">${section('Career tracks', `<ul class="pr-cards">${PROGRAMS.map((p) => `<li><h3>${link(R.programPath(p.slug), p.pageName)}</h3><p>${esc(p.shortDescription)}</p></li>`).join('')}</ul>`)}${section('All IT courses in Coimbatore', courseCards(R.COURSE_PAGES))}${section('How to join & visit us', `<p>Classes in Tamil &amp; English — classroom training at our Coimbatore centre (${esc(COMPANY.offices[0].lines.join(' '))}, ${esc(COMPANY.offices[0].landmark)}, near Gandhipuram and Peelamedu) and live online classes. Students from Tiruppur, Erode and Pollachi join at our Coimbatore centre or live online. Free career counselling &amp; free demo class available.</p>`)}${faqHtml(SEO_PAGES['/courses'].faqs ?? [])}${cta('Free career counselling & demo class', 'Talk to our counsellors to pick the right course, book a free demo class and get fee details.')}</main>`;
    case 'course':
      return programBody(page, { seo: page.seo, program: page.program, coursePath: page.route });
    case 'program':
      return programBody(page, { seo: null, program: page.program, coursePath: null });
    case 'services-hub':
      return `${hero({ eyebrow: 'Business solutions', h1: page.h1, text: page.description, crumbs: [{ href: '/', name: 'Home' }, { href: '/services', name: 'Services' }] })}
<main class="pr-main">${section('Services for growing businesses', `<ul class="pr-cards">${Object.entries(SEO_PAGES).filter(([r]) => r.startsWith('/services/')).map(([r, s]) => `<li><h3>${link(r, s.h1)}</h3><p>${esc(s.description)}</p></li>`).join('')}</ul>`)}</main>`;
    case 'service':
      return solutionBody(page, { seo: page.seo, solution: page.solution, servicePath: page.route });
    case 'simple':
      if (page.route === '/sitemap') {
        const all = sitePages().filter((p) => p.ownCanonical && p.route !== '/sitemap');
        return `${hero({ h1: page.h1, text: page.description })}<main class="pr-main"><ul>${all.map((p) => `<li>${link(p.route, p.h1)}</li>`).join('')}</ul></main>`;
      }
      return `${hero({ h1: page.h1, text: page.description })}<main class="pr-main"></main>`;
    default:
      throw new Error(`No body for page kind ${page.kind}`);
  }
}

function schemasFor(page) {
  switch (page.kind) {
    case 'course':
      return R.coursePageSchemas(page.route, page.seo, page.program, R.factsFor(page.route));
    case 'program':
      return [R.courseFaqs(null, page.program, null)].map((faqs) => (faqs.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) } : null)).filter(Boolean);
    case 'service':
      return R.seoPageSchemas(page.route, R.mergeFaqs(page.seo?.faqs ?? [], page.solution.faq ?? []));
    case 'solution': {
      const faqs = R.mergeFaqs(page.solution.faq ?? []);
      return faqs.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }] : [];
    }
    case 'home':
    case 'courses-hub':
    case 'services-hub':
    case 'about':
    case 'contact':
    case 'chennai':
    case 'guides-hub':
    case 'guide':
      return R.seoPageSchemas(page.route);
    default:
      return [];
  }
}

/* Head ------------------------------------------------------------------------ */

const verification = [
  process.env.GOOGLE_SITE_VERIFICATION && `<meta name="google-site-verification" content="${esc(process.env.GOOGLE_SITE_VERIFICATION)}" />`,
  process.env.BING_SITE_VERIFICATION && `<meta name="msvalidate.01" content="${esc(process.env.BING_SITE_VERIFICATION)}" />`,
].filter(Boolean).join('\n  ');

function setMeta(html, attr, key, value) {
  const re = new RegExp(`<meta ${attr}="${key}" content="[^"]*" ?/?>`, 'i');
  const tag = `<meta ${attr}="${key}" content="${esc(value)}" />`;
  return re.test(html) ? html.replace(re, tag) : html.replace('</head>', `  ${tag}\n</head>`);
}

function render({ route, title, description, canonical, robots, schemas = [], body }) {
  let html = template;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(title)}</title>`);
  html = setMeta(html, 'name', 'description', description);
  html = setMeta(html, 'name', 'robots', robots);
  html = setMeta(html, 'property', 'og:title', title);
  html = setMeta(html, 'property', 'og:description', description);
  html = setMeta(html, 'name', 'twitter:title', title);
  html = setMeta(html, 'name', 'twitter:description', description);
  if (canonical) {
    html = html.replace(/<link rel="canonical" href="[^"]*" ?\/?>/i, `<link rel="canonical" href="${esc(canonical)}" />`);
    html = setMeta(html, 'property', 'og:url', canonical);
  } else {
    html = html.replace(/\s*<link rel="canonical" href="[^"]*" ?\/?>/i, '').replace(/\s*<meta property="og:url" content="[^"]*" ?\/?>/i, '');
  }
  // Organization/WebSite/Offices schema on Homepage only (Task 8a); subpages reference @id #organization.
  if (route === '/') {
    html = html.replace(/<script type="application\/ld\+json" id="org-schema">[\s\S]*?<\/script>/, `<script type="application/ld+json" id="org-schema">${json(R.organizationSchema())}</script>`);
  } else {
    html = html.replace(/\s*<!-- Unified Organization, WebSite & Dual Offices Schema Graph -->\s*\n?/, '\n').replace(/\s*<script type="application\/ld\+json" id="org-schema">[\s\S]*?<\/script>/, '');
  }
  const extra = [verification, STYLE, ...schemas.map((s) => `<script type="application/ld+json" data-page-schema>${json(s)}</script>`)].filter(Boolean).join('\n  ');
  html = html.replace('</head>', `  ${extra}\n</head>`);
  if (body) html = html.replace('<div id="root"></div>', `<div id="root">${body}</div>`);
  return html;
}

/* Write ------------------------------------------------------------------------ */

const INDEX = 'index, follow, max-image-preview:large';
let count = 0;
const seenTitles = new Map();
for (const page of sitePages()) {
  const html = render({
    route: page.route,
    title: page.title,
    description: page.description,
    canonical: R.absoluteUrl(page.canonical),
    robots: page.index ? INDEX : 'noindex, follow',
    schemas: schemasFor(page),
    body: bodyFor(page),
  });
  if (page.ownCanonical && seenTitles.has(page.title)) console.warn(`[prerender] duplicate title "${page.title}" on ${page.route} and ${seenTitles.get(page.title)}`);
  if (page.ownCanonical) seenTitles.set(page.title, page.route);
  const file = path.join(DIST, fileFor(page.route));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html, 'utf8');
  written.push(fileFor(page.route));
  count++;
}

// Any other address: the app decides (and marks a missing page noindex).
fs.writeFileSync(
  path.join(DIST, 'spa.html'),
  render({ title: 'Qaroo India', description: SEO_PAGES['/'].description, canonical: null, robots: INDEX, schemas: [], body: '' }),
  'utf8',
);
fs.writeFileSync(
  path.join(DIST, '404.html'),
  render({
    title: 'Page Not Found | Qaroo India',
    description: 'The page you requested could not be found.',
    canonical: null,
    robots: 'noindex, follow',
    body: `${hero({ h1: 'Page not found', text: 'The page you are looking for does not exist or has moved.' })}<main class="pr-main"><p>${link('/', 'Back to the home page')} · ${link('/courses', 'All courses')}</p></main>`,
  }),
  'utf8',
);
written.push('spa.html', '404.html');
fs.writeFileSync(MANIFEST, JSON.stringify(written.filter((f) => f !== 'index.html'), null, 1), 'utf8');
console.log(`[prerender] ${count} pages, spa.html and 404.html written to dist/`);
