/**
 * The public website's search rules, in one place. The pages in the browser
 * (components/Seo.jsx), the prerendered HTML (scripts/site/prerender.mjs)
 * and the sitemap (scripts/site/build-sitemap.mjs) all use these, so they can
 * never disagree about a page's address, title, FAQs or structured data.
 *
 *  - One address per page: no trailing slash (except the home page), and a
 *    page shown under two addresses names one of them as canonical
 *    (/learning-programs/ui-ux-design -> /courses/ui-ux-design-course-coimbatore).
 *  - Course FAQs and structured data come from the same list as the visible
 *    FAQ, as Google requires.
 *  - Fees, duration, batches, trainers and placements appear only when given
 *    in data/courseFacts.js.
 *  - Name, address and phone come only from data/company.js.
 */

import { COMPANY } from '../data/company.js';
import { COURSE_FACTS } from '../data/courseFacts.js';
import { COURSE_PROGRAMS, DIGITAL_MARKETING_FAQ, DIGITAL_MARKETING_MODULES, RELATED_COURSES } from '../data/coursePrograms.js';
import { PROGRAMS } from '../data/programs.js';
import { STUDENT_REVIEWS } from '../data/reviews.js';
import { buildBreadcrumbSchema, buildFAQSchema, SEO_PAGES } from '../data/seoData.js';
import { SITE_URL } from '../data/site.js';

const isEmpty = (v) => v == null || v === '' || (Array.isArray(v) && v.length === 0);

/* Programmes ---------------------------------------------------------------- */

/** The code copy of a programme, with the digital marketing syllabus that was missing everywhere. */
function completeProgram(p) {
  if (p.slug !== 'digital-marketing') return p;
  return {
    ...p,
    modules: isEmpty(p.modules) ? DIGITAL_MARKETING_MODULES : p.modules,
    faq: isEmpty(p.faq) ? DIGITAL_MARKETING_FAQ : p.faq,
    certification: p.certification || 'Certification can be provided after successful completion of the applicable Digital Marketing training program.',
  };
}

export const ALL_PROGRAMS = [...PROGRAMS.map(completeProgram), ...COURSE_PROGRAMS];

export function findProgram(slug) {
  return ALL_PROGRAMS.find((p) => p.slug === slug) ?? null;
}

/**
 * A programme from the website admin (database) with every empty field taken
 * from the code copy, so a field never filled in the admin still shows.
 */
export function mergeProgram(fromDatabase, fromCode) {
  if (!fromDatabase) return fromCode ?? null;
  if (!fromCode) return fromDatabase;
  const out = { ...fromCode };
  for (const [key, value] of Object.entries(fromDatabase)) if (!isEmpty(value)) out[key] = value;
  return out;
}

/* Addresses ----------------------------------------------------------------- */

const COURSE_FOR_PROGRAM = {};
const SERVICE_FOR_SOLUTION = {
  // Duplicate legacy business-solutions consolidated into canonical /services/* pages.
  'software-development': '/services/software-web-development',
  'ui-ux-design': '/services/ui-ux-branding',
  'ux-research': '/services/ui-ux-branding',
};
for (const [path, seo] of Object.entries(SEO_PAGES)) {
  if (!seo.internalSlug) continue;
  if (path.startsWith('/courses/')) COURSE_FOR_PROGRAM[seo.internalSlug] ??= path;
  else if (path.startsWith('/services/')) SERVICE_FOR_SOLUTION[seo.internalSlug] ??= path;
}

const ALIASES = { '/about.html': '/about', '/contact.html': '/contact' };

/** '/courses/x/' -> '/courses/x'; query, hash and repeated slashes removed. */
export function normalizePath(pathname = '/') {
  let p = String(pathname).split(/[?#]/)[0] || '/';
  p = p.replace(/\/{2,}/g, '/');
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p || '/';
}

/** The one address search engines should index for whatever is shown at `pathname`. */
export function canonicalPath(pathname) {
  const p = normalizePath(pathname);
  if (ALIASES[p]) return ALIASES[p];
  let m = /^\/learning-programs\/([^/]+)$/.exec(p);
  if (m && COURSE_FOR_PROGRAM[m[1]]) return COURSE_FOR_PROGRAM[m[1]];
  m = /^\/business-solutions\/([^/]+)$/.exec(p);
  if (m && SERVICE_FOR_SOLUTION[m[1]]) return SERVICE_FOR_SOLUTION[m[1]];
  return p;
}

export const absoluteUrl = (path) => `${SITE_URL}${path === '/' ? '/' : path}`;
export const canonicalUrl = (pathname) => absoluteUrl(canonicalPath(pathname));

/**
 * Old addresses that show the same content as a course or service page.
 * They are permanently redirected (vercel.json, the standalone server and
 * the app), which moves their Google ranking to the new page; Google ranks
 * /learning-programs/ui-ux-design for "ui ux designing course in coimbatore".
 */
export function legacyRedirects() {
  return [
    ...Object.entries(COURSE_FOR_PROGRAM).map(([slug, to]) => ({ source: `/learning-programs/${slug}`, destination: to })),
    ...Object.entries(SERVICE_FOR_SOLUTION).map(([slug, to]) => ({ source: `/business-solutions/${slug}`, destination: to })),
  ];
}

/** The new address for an old one, or null. */
export function redirectFor(pathname) {
  const p = normalizePath(pathname);
  return legacyRedirects().find((r) => r.source === p)?.destination ?? null;
}

/** Where to link a programme: its course landing page when it has one. */
export const programPath = (slug) => COURSE_FOR_PROGRAM[slug] ?? `/learning-programs/${slug}`;
/** Where to link a business solution: its service page when it has one. */
export const solutionPath = (slug) => SERVICE_FOR_SOLUTION[slug] ?? `/business-solutions/${slug}`;

/* Course pages ---------------------------------------------------------------- */

/** Every course landing page, in the order they are listed (menus, hub, footer, sitemap). */
export const COURSE_PAGES = Object.entries(SEO_PAGES)
  .filter(([path]) => path.startsWith('/courses/'))
  .map(([path, seo]) => ({ path, seo, name: seo.h1, shortName: seo.breadcrumb || seo.courseName, description: seo.description }));

export function courseSeo(pathname) {
  const p = normalizePath(pathname);
  return p.startsWith('/courses/') ? (SEO_PAGES[p] ?? null) : null;
}

export function factsFor(pathname) {
  return COURSE_FACTS[normalizePath(pathname)] ?? null;
}

export const formatInr = (amount) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);

const MODE_WORDS = { classroom: 'classroom training at our Coimbatore centre', online: 'live online classes' };
const capitalise = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const modeText = (modes) => capitalise(modes.map((m) => MODE_WORDS[String(m).toLowerCase()] ?? m).join(' and '));

/** The fee line when the fee is not published: who to call or WhatsApp. */
export const feeEnquiry = () => `Call ${COMPANY.primaryPhone} or WhatsApp ${COMPANY.whatsapp} for the current fee.`;

/** The facts that were filled in, as label/value rows for the page. */
export function factRows(facts) {
  if (!facts) return [];
  const rows = [];
  if (facts.fee) rows.push({ label: 'Course fee', value: `${formatInr(facts.fee)}${facts.feeNote ? ` · ${facts.feeNote}` : ''}` });
  else if (facts.feeOnRequest) rows.push({ label: 'Course fee', value: feeEnquiry() });
  if (facts.duration) rows.push({ label: 'Duration', value: facts.duration });
  if (facts.hours) rows.push({ label: 'Training hours', value: `${facts.hours} hours` });
  if (!isEmpty(facts.modes)) rows.push({ label: 'Learning modes', value: modeText(facts.modes) });
  if (facts.batches) rows.push({ label: 'Batches', value: facts.batches });
  if (facts.nextBatch) rows.push({ label: 'Next batch', value: facts.nextBatch });
  if (facts.trainerNote) rows.push({ label: 'Trainers', value: facts.trainerNote });
  if (facts.placements) rows.push({ label: 'Placements', value: facts.placements });
  if (!isEmpty(facts.hiringPartners)) rows.push({ label: 'Hiring partners', value: facts.hiringPartners.join(', ') });
  return rows;
}

/** FAQs answered from the facts (fee, duration, batches, trainers, placements) once given. */
export function factFaqs(courseName, facts) {
  if (!facts) return [];
  const name = courseName || 'course';
  const out = [];
  if (facts.fee) {
    out.push({ q: `What is the fee for the ${name} in Coimbatore?`, a: `The ${name} fee is ${formatInr(facts.fee)}.${facts.feeNote ? ` ${facts.feeNote}` : ''}` });
  } else if (facts.feeOnRequest) {
    out.push({ q: `What is the fee for the ${name} in Coimbatore?`, a: `${feeEnquiry()} Our counsellors will also explain the syllabus, batch timings and certification.` });
  }
  if (facts.duration || facts.hours) {
    const parts = [facts.duration && `The ${name} runs for ${facts.duration}`, facts.hours && `${facts.duration ? 'with' : `The ${name} has`} ${facts.hours} hours of training`].filter(Boolean);
    out.push({ q: `How long is the ${name}?`, a: `${parts.join(', ')}.` });
  }
  if (!isEmpty(facts.modes) || facts.batches || facts.nextBatch) {
    const how = [!isEmpty(facts.modes) && modeText(facts.modes), facts.batches].filter(Boolean).join(', ');
    const parts = [how && `${capitalise(how)}.`, facts.nextBatch && `Next batch: ${facts.nextBatch}.`].filter(Boolean);
    out.push({ q: `Is the ${name} available in the classroom and online?`, a: parts.join(' ') });
  }
  if (!isEmpty(facts.trainers) || facts.trainerNote) {
    const list = (facts.trainers ?? []).map((t) => [t.name, t.role, t.experience && `${t.experience}`].filter(Boolean).join(', ')).join('; ');
    out.push({ q: `Who are the trainers for the ${name}?`, a: [facts.trainerNote, list && `${list}.`].filter(Boolean).join(' ') });
  }
  if (facts.placements || !isEmpty(facts.hiringPartners)) {
    const parts = [facts.placements, !isEmpty(facts.hiringPartners) && `Learners have been hired by ${facts.hiringPartners.join(', ')}.`].filter(Boolean);
    out.push({ q: `What is the placement record of the ${name}?`, a: parts.join(' ') });
  }
  return out;
}

const questionKey = (q) => q.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Several FAQ lists as one, without repeated questions or empty entries. */
export function mergeFaqs(...lists) {
  const seen = new Set();
  return lists.flat().filter((f) => {
    if (!f?.q || !f?.a) return false;
    const key = questionKey(f.q);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The one FAQ list for a course page: the fact answers, then the page's own
 * questions, then the programme's, without repeats. The page shows exactly
 * this list and the FAQ structured data is built from it.
 */
export function courseFaqs(seo, program, facts) {
  const name = seo?.courseName || program?.courseName || program?.pageName;
  return mergeFaqs(factFaqs(name, facts), seo?.faqs ?? [], program?.faq ?? []);
}

/** Courses to link from a course page. */
export function relatedCourses(pathname) {
  return (RELATED_COURSES[normalizePath(pathname)] ?? [])
    .map((path) => (SEO_PAGES[path] ? { path, name: SEO_PAGES[path].h1, description: SEO_PAGES[path].description } : null))
    .filter(Boolean);
}

/* Student reviews --------------------------------------------------------------- */

const REVIEW_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A review that may be shown: real consent, a 1-5 rating, a name, text and a date. */
export function isPublishableReview(r) {
  return Boolean(
    r &&
      r.consent === true &&
      typeof r.course === 'string' &&
      Number.isInteger(r.rating) &&
      r.rating >= 1 &&
      r.rating <= 5 &&
      typeof r.name === 'string' &&
      r.name.trim() &&
      typeof r.text === 'string' &&
      r.text.trim() &&
      REVIEW_DATE.test(r.date ?? ''),
  );
}

/** A course page's publishable reviews, newest first. */
export function reviewsFor(pathname, list = STUDENT_REVIEWS) {
  const p = normalizePath(pathname);
  return list.filter((r) => isPublishableReview(r) && r.course === p).sort((a, b) => b.date.localeCompare(a.date));
}

/** Average (one decimal) and count, or null without reviews. */
export function reviewSummary(reviews) {
  if (!reviews?.length) return null;
  const average = reviews.reduce((n, r) => n + r.rating, 0) / reviews.length;
  return { count: reviews.length, average: Math.round(average * 10) / 10 };
}

/* Structured data ------------------------------------------------------------- */

const ORG_ID = `${SITE_URL}/#organization`;
const phoneE164 = (p) => (p ? p.replace(/[^\d+]/g, '').replace(/^\+91(\d{5})(\d{5})$/, '+91-$1-$2') : '');

/** The organisation and both offices, from data/company.js only (Task 8a schema). */
export function organizationSchema() {
  const head = COMPANY.offices[0];
  const hoursSpec = [
    {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: COMPANY.openingHours.days,
      opens: COMPANY.openingHours.opens,
      closes: COMPANY.openingHours.closes,
    },
  ];
  const offices = COMPANY.offices.map((o) => ({
    '@type': ['EducationalOrganization', 'LocalBusiness'],
    '@id': `${SITE_URL}/#${o.id}`,
    name: COMPANY.name,
    description: o.id === 'coimbatore-office'
      ? 'Head office and IT training centre in Coimbatore, opposite LuLu Hypermarket, Lakshmi Mills Junction.'
      : 'Branch office in Pallavaram, Chennai.',
    parentOrganization: { '@id': ORG_ID },
    url: `${SITE_URL}/`,
    image: `${SITE_URL}/logos/qaroo-logo.jpg`,
    telephone: phoneE164(o.phone || COMPANY.primaryPhone),
    email: COMPANY.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: o.address.street,
      addressLocality: o.address.locality,
      addressRegion: o.address.region,
      postalCode: o.address.postalCode,
      addressCountry: o.address.country,
    },
    ...(o.geo ? { geo: { '@type': 'GeoCoordinates', latitude: o.geo.latitude, longitude: o.geo.longitude } } : {}),
    openingHoursSpecification: hoursSpec,
    areaServed: o.address.locality,
  }));
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': ORG_ID,
        name: COMPANY.name,
        alternateName: ['Qaroo India', 'Qaroo'],
        url: `${SITE_URL}/`,
        logo: { '@type': 'ImageObject', url: `${SITE_URL}/logos/qaroo-logo.jpg` },
        description: 'IT training institute offering job-ready courses with internships and placement support, and a software, CRM and digital marketing company for businesses. Offices in Coimbatore and Chennai.',
        email: COMPANY.email,
        foundingDate: COMPANY.foundingDate,
        address: {
          '@type': 'PostalAddress',
          streetAddress: head.address.street,
          addressLocality: head.address.locality,
          addressRegion: head.address.region,
          postalCode: head.address.postalCode,
          addressCountry: head.address.country,
        },
        contactPoint: COMPANY.phones.map((p, i) => ({
          '@type': 'ContactPoint',
          contactType: i === 0 ? 'customer service' : 'sales',
          telephone: phoneE164(p),
          email: COMPANY.email,
          areaServed: 'IN',
          availableLanguage: ['English', 'Tamil'],
        })),
        location: offices.map((o) => ({ '@id': o['@id'] })),
        sameAs: COMPANY.sameAs,
      },
      { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, url: `${SITE_URL}/`, name: 'Qaroo India', inLanguage: 'en-IN', publisher: { '@id': ORG_ID } },
      ...offices,
    ],
  };
}

/**
 * The Course structured data for a course page (Task 8b).
 * No offers/prices or aggregateRating unless genuine student reviews exist.
 */
export function courseSchema(pathname, seo, program, facts, reviews = reviewsFor(pathname)) {
  const url = canonicalUrl(pathname);
  const base = seo?.schema ? JSON.parse(JSON.stringify(seo.schema)) : {};
  const weeks = facts?.hours && facts.hours % 12 === 0 ? facts.hours / 12 : undefined;
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    '@id': `${url}#course`,
    name: seo?.h1 || program?.pageName,
    ...(seo?.alternateName ? { alternateName: seo.alternateName } : {}),
    description: seo?.description || program?.shortDescription,
    inLanguage: ['en', 'ta'],
    ...base,
    url,
    ...(weeks ? { timeRequired: `P${weeks}W` } : {}),
    educationalCredentialAwarded: base.educationalCredentialAwarded || 'Course completion and internship certificates',
    provider: { '@type': 'Organization', '@id': ORG_ID, name: COMPANY.name, url: `${SITE_URL}/` },
  };
  if (!isEmpty(program?.learn)) schema.teaches = program.learn;
  if (!isEmpty(program?.modules)) {
    schema.syllabusSections = program.modules.map((m) => ({ '@type': 'Syllabus', name: m.title }));
  }
  delete schema.offers;
  if (facts?.fee) schema.offers = { '@type': 'Offer', category: 'Paid', price: facts.fee, priceCurrency: 'INR', url, availability: 'https://schema.org/InStock' };
  const modes = [...new Set((facts?.modes ?? []).map((m) => (/online/i.test(m) ? 'Online' : 'Onsite')))];
  if (modes.length || facts?.hours) {
    const head = COMPANY.offices[0];
    const instances = [];
    if (modes.includes('Onsite') || (!modes.length && facts?.hours)) {
      instances.push({
        '@type': 'CourseInstance',
        courseMode: 'Onsite',
        ...(facts?.hours ? { courseWorkload: `PT${facts.hours}H` } : {}),
        location: {
          '@type': 'Place',
          name: 'Qaroo India – Coimbatore',
          address: {
            '@type': 'PostalAddress',
            streetAddress: head.address.street,
            addressLocality: head.address.locality,
            addressRegion: head.address.region,
            postalCode: head.address.postalCode,
            addressCountry: head.address.country,
          },
        },
        ...(weeks ? {
          courseSchedule: {
            '@type': 'Schedule',
            duration: 'PT2H',
            repeatFrequency: 'P1W',
            repeatCount: weeks,
            byDay: COMPANY.openingHours.days.map((d) => `https://schema.org/${d}`),
          },
        } : {}),
      });
    }
    if (modes.includes('Online')) {
      instances.push({
        '@type': 'CourseInstance',
        courseMode: 'Online',
        ...(facts?.hours ? { courseWorkload: `PT${facts.hours}H` } : {}),
      });
    }
    schema.hasCourseInstance = instances;
  }
  delete schema.aggregateRating;
  delete schema.review;
  const summary = reviewSummary(reviews);
  if (summary) {
    schema.aggregateRating = { '@type': 'AggregateRating', ratingValue: summary.average, reviewCount: summary.count, bestRating: 5, worstRating: 1 };
    schema.review = reviews.map((r) => ({
      '@type': 'Review',
      author: { '@type': 'Person', name: r.name },
      datePublished: r.date,
      reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
      reviewBody: r.text,
    }));
  }
  return schema;
}

/**
 * Structured data of a hand-written page in SEO_PAGES (home, hubs, services):
 * breadcrumbs, its own schema (normalized @id & provider for Service pages) and FAQ.
 */
export function seoPageSchemas(pathname, faqs) {
  const p = normalizePath(pathname);
  const seo = SEO_PAGES[p];
  if (!seo) return [];
  const url = canonicalUrl(p);
  let own = seo.schema ? { '@context': 'https://schema.org', ...JSON.parse(JSON.stringify(seo.schema)), url } : null;
  if (own && own['@type'] === 'Service') {
    own = {
      '@context': 'https://schema.org',
      '@type': 'Service',
      '@id': `${url}#service`,
      name: own.name,
      serviceType: own.serviceType,
      description: own.description,
      url,
      provider: { '@type': 'Organization', '@id': ORG_ID, name: COMPANY.name, url: `${SITE_URL}/` },
      areaServed: { '@type': 'Country', name: 'India' },
    };
  }
  return [buildBreadcrumbSchema(seo.breadcrumbs), own, buildFAQSchema(faqs ?? seo.faqs)].filter(Boolean);
}

/** Breadcrumb, Course and FAQ structured data for a course page, in that order. */
export function coursePageSchemas(pathname, seo, program, facts, reviews = reviewsFor(pathname)) {
  return [buildBreadcrumbSchema(seo?.breadcrumbs), courseSchema(pathname, seo, program, facts, reviews), buildFAQSchema(courseFaqs(seo, program, facts))].filter(Boolean);
}
