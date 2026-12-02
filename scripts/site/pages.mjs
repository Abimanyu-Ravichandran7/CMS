/**
 * Every public website page that is built as real HTML at deploy time, with
 * its title, description and canonical address. prerender.mjs renders each
 * one; build-sitemap.mjs lists the ones that are their own canonical page.
 *
 * Pages whose content changes in the website admin from day to day (single
 * vacancies) are not prerendered: they are served by the app shell
 * (dist/spa.html), which carries no canonical of its own, and the page sets
 * its own title, canonical and structured data in the browser.
 */

import { BUSINESS_SOLUTIONS } from '../../src/site/data/businessSolutions.js';
import { GUIDES } from '../../src/site/data/guidesData.js';
import { PROGRAMS } from '../../src/site/data/programs.js';
import { PAGE_META, SEO_PAGES } from '../../src/site/data/seoData.js';
import { ALL_PROGRAMS, canonicalPath, COURSE_PAGES, findProgram, redirectFor } from '../../src/site/seo/registry.js';

/** dist/<route>.html (served at /<route> with cleanUrls), dist/index.html for the home page. */
export const fileFor = (route) => (route === '/' ? 'index.html' : `${route.slice(1)}.html`);

export function sitePages() {
  const pages = [];
  const add = (route, kind, meta, data = {}) => {
    const canonical = canonicalPath(route);
    pages.push({ route, kind, title: meta.title, description: meta.description, h1: meta.h1 || meta.title, canonical, index: meta.index !== false, ownCanonical: canonical === route, ...data });
  };

  add('/', 'home', SEO_PAGES['/']);
  add('/about', 'about', SEO_PAGES['/about']);
  add('/contact', 'contact', SEO_PAGES['/contact']);
  add('/chennai', 'chennai', SEO_PAGES['/chennai']);

  add('/guides', 'guides-hub', SEO_PAGES['/guides']);
  for (const guide of GUIDES) {
    const route = `/guides/${guide.slug}`;
    add(route, 'guide', SEO_PAGES[route], { guide });
  }

  add('/courses', 'courses-hub', SEO_PAGES['/courses']);
  for (const c of COURSE_PAGES) {
    const program = findProgram(c.seo.internalSlug);
    if (!program) throw new Error(`Course page ${c.path} has no programme "${c.seo.internalSlug}"`);
    add(c.path, 'course', c.seo, { seo: c.seo, program });
  }

  add('/services', 'services-hub', SEO_PAGES['/services']);
  for (const [route, seo] of Object.entries(SEO_PAGES)) {
    if (!route.startsWith('/services/')) continue;
    const solution = BUSINESS_SOLUTIONS.find((s) => s.slug === seo.internalSlug) ?? {};
    add(route, 'service', seo, { seo, solution });
  }

  add('/learning-programs', 'programs-hub', PAGE_META['/learning-programs']);
  for (const p of PROGRAMS) {
    // Redirected to its course page (vercel.json): never served, so not built.
    if (redirectFor(`/learning-programs/${p.slug}`)) continue;
    const program = findProgram(p.slug) ?? p;
    add(`/learning-programs/${p.slug}`, 'program', { title: program.metaTitle || `${program.pageName} | Qaroo India`, description: program.metaDescription || program.shortDescription, h1: program.pageName }, { program });
  }

  add('/business-solutions', 'solutions-hub', PAGE_META['/business-solutions']);
  for (const s of BUSINESS_SOLUTIONS) {
    if (redirectFor(`/business-solutions/${s.slug}`)) continue;
    add(`/business-solutions/${s.slug}`, 'solution', { title: s.metaTitle || `${s.pageName} | Qaroo India`, description: s.metaDescription || s.shortDescription, h1: s.pageName }, { solution: s });
  }

  for (const route of ['/careers', '/csr-projects', '/mou-directory', '/sitemap', '/privacy-policy', '/terms']) {
    add(route, 'simple', PAGE_META[route]);
  }
  return pages;
}

export { ALL_PROGRAMS };
