/**
 * The fields of each kind of website record, ported from the old website's
 * API so stored records keep exactly the shape the public pages render.
 *
 * Everything an editor sends is reduced to plain text, lists of text, and
 * lists of small flat objects (FAQ entries, syllabus modules). Unknown fields
 * are dropped, lengths are capped, and links must be web addresses or paths on
 * this site -- a "javascript:" link typed into a field never reaches a page.
 */

import {
  JOB_EMPLOYMENT_TYPES,
  MOU_CATEGORIES,
  CSR_CATEGORIES,
  PLACEMENT_TRACK_CATEGORIES,
  type CmsCollection,
  type CmsStatus,
} from '@ims/shared';
import { ApiError } from '../../utils/ApiError';

type Doc = Record<string, unknown>;

const TEXT_MAX = 20_000;
const ITEM_MAX = 2_000;
const LIST_MAX = 200;
const OBJECT_LIST_MAX = 100;

export const text = (value: unknown, max = TEXT_MAX): string =>
  typeof value === 'string' ? value.slice(0, max) : typeof value === 'number' ? String(value) : '';

/** Non-empty strings only (the old API's cleanArr). */
export const list = (value: unknown): string[] =>
  Array.isArray(value)
    ? value
        .filter((x) => (typeof x === 'string' || typeof x === 'number') && String(x).trim() !== '')
        .slice(0, LIST_MAX)
        .map((x) => String(x).slice(0, ITEM_MAX))
    : [];

/**
 * Lists of small objects ({ q, a } FAQ entries, { title, items } modules).
 * Each object keeps only text/number/boolean values and lists of text; entries
 * without a title (or question) are dropped, as the old API did.
 */
export const objectList = (value: unknown): Doc[] =>
  Array.isArray(value)
    ? value
        .filter((x): x is Doc => Boolean(x) && typeof x === 'object' && !Array.isArray(x))
        .map((x) => {
          const out: Doc = {};
          for (const [key, v] of Object.entries(x).slice(0, 20)) {
            if (key.startsWith('$') || key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
            if (typeof v === 'string') out[key] = v.slice(0, TEXT_MAX);
            else if (typeof v === 'number' || typeof v === 'boolean') out[key] = v;
            else if (Array.isArray(v)) out[key] = list(v);
          }
          return out;
        })
        .filter((x) => String(x.title ?? x.q ?? '').trim() !== '')
        .slice(0, OBJECT_LIST_MAX)
    : [];

const SAFE_LINK = /^(https?:\/\/[^\s]+|\/(?![/\\])[^\s]*|mailto:[^\s]+|tel:[+\d\s()-]+)$/i;

/** A web address or a path on this site; anything else (javascript:, data:) is dropped. */
export function link(value: unknown): string {
  const v = text(value, 2_000).trim();
  return v && SAFE_LINK.test(v) ? v : '';
}

/**
 * An image reference: a link as above, or an uploaded image still in data-URL
 * form, which the service moves to the media store before saving.
 */
export function image(value: unknown): string {
  if (typeof value === 'string' && /^data:image\/[a-z0-9.+-]+;base64,/i.test(value)) return value;
  return link(value);
}

export function slugify(value: unknown): string {
  return text(value, 200)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

const slugFrom = (b: Doc, fallback: unknown) => {
  const raw = typeof b.slug === 'string' && b.slug.trim() ? b.slug : fallback;
  return slugify(raw);
};

const order = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(-100_000, Math.min(100_000, Math.trunc(n))) : 0;
};

export const statusOf = (value: unknown): CmsStatus => (value === 'published' ? 'published' : 'draft');

/** Whitespace-normalised category name. */
export const tagOf = (value: unknown) => text(value, 120).trim().replace(/\s+/g, ' ');

const seo = (b: Doc, imageField = '') => ({
  keyword: text(b.keyword, 200),
  seoTitle: text(b.seoTitle, 300),
  seoDescription: text(b.seoDescription, 1_000),
  seoKeywords: list(b.seoKeywords),
  ogTitle: text(b.ogTitle, 300),
  ogDescription: text(b.ogDescription, 1_000),
  ogImage: image(b.ogImage) || imageField,
  canonicalUrl: link(b.canonicalUrl),
});

/** A normalised record plus the columns it is listed and looked up by. */
export interface Normalised {
  data: Doc;
  title: string;
  slug: string | null;
  status: CmsStatus;
  displayOrder: number;
  tag: string | null;
  year: string | null;
}

function learning(b: Doc): Normalised {
  const title = text(b.title, 300);
  if (!title.trim()) throw ApiError.badRequest('Program title is required');
  const img = image(b.image);
  const data = {
    title,
    slug: slugFrom(b, title),
    desc: text(b.desc),
    shortDescription: text(b.shortDescription) || text(b.desc),
    fullDescription: text(b.fullDescription),
    skills: list(b.skills),
    category: text(b.category, 200),
    image: img,
    status: statusOf(b.status),
    displayOrder: order(b.displayOrder),
    highlights: list(b.highlights),
    learn: list(b.learn),
    tools: list(b.tools),
    modules: objectList(b.modules),
    careers: list(b.careers),
    audience: list(b.audience),
    benefits: list(b.benefits),
    certification: text(b.certification),
    placement: text(b.placement),
    modes: list(b.modes),
    faq: objectList(b.faq),
    cta: text(b.cta, 1_000),
    brochure: link(b.brochure),
    ...seo(b, img),
  };
  return { data, title, slug: data.slug, status: data.status, displayOrder: data.displayOrder, tag: null, year: null };
}

function business(b: Doc): Normalised {
  const title = text(b.title, 300) || text(b.pageName, 300);
  if (!title.trim()) throw ApiError.badRequest('Solution title is required');
  const img = image(b.image);
  const data = {
    title,
    pageName: text(b.pageName, 300) || title,
    slug: slugFrom(b, title),
    shortDescription: text(b.shortDescription),
    fullDescription: text(b.fullDescription),
    image: img,
    status: statusOf(b.status),
    displayOrder: order(b.displayOrder),
    services: list(b.services),
    features: list(b.features),
    benefits: list(b.benefits),
    useCases: list(b.useCases),
    audience: list(b.audience),
    problems: list(b.problems),
    solutions: list(b.solutions),
    techniques: list(b.techniques),
    process: objectList(b.process),
    industries: list(b.industries),
    whyChoose: list(b.whyChoose),
    faq: objectList(b.faq),
    cta: text(b.cta, 1_000),
    brochure: link(b.brochure),
    ...seo(b, img),
  };
  return { data, title, slug: data.slug, status: data.status, displayOrder: data.displayOrder, tag: null, year: null };
}

function careers(b: Doc): Normalised {
  const title = text(b.title, 300) || text(b.pageName, 300);
  if (!title.trim()) throw ApiError.badRequest('Job title is required');
  const employmentType = (JOB_EMPLOYMENT_TYPES as readonly string[]).includes(String(b.employmentType)) ? String(b.employmentType) : 'FULL_TIME';
  const data = {
    title,
    pageName: text(b.pageName, 300) || title,
    slug: slugFrom(b, title),
    status: statusOf(b.status),
    displayOrder: order(b.displayOrder),
    jobType: text(b.jobType, 200),
    experience: text(b.experience, 200),
    department: text(b.department, 200),
    location: text(b.location, 200),
    employmentType,
    overview: text(b.overview),
    responsibilities: list(b.responsibilities),
    techStack: objectList(b.techStack),
    requiredSkills: list(b.requiredSkills),
    preferredSkills: list(b.preferredSkills),
    qualifications: list(b.qualifications),
    trainingAreas: list(b.trainingAreas),
    idealCandidate: list(b.idealCandidate),
    benefits: list(b.benefits),
    knowledgeAreas: list(b.knowledgeAreas),
    note: text(b.note, 2_000),
    /** Optional online assessment every applicant to this vacancy is given. */
    assessmentId: text(b.assessmentId, 64).trim(),
    ...seo(b),
  };
  return { data, title, slug: data.slug, status: data.status, displayOrder: data.displayOrder, tag: null, year: null };
}

const section = (value: unknown): Doc[] =>
  Array.isArray(value)
    ? value
        .filter((s): s is Doc => Boolean(s) && typeof s === 'object' && !Array.isArray(s))
        .slice(0, 50)
        .map((s) => ({
          heading: text(s.heading, 300),
          paragraphs: list(s.paragraphs),
          list: list(s.list),
          pathway: list(s.pathway),
          note: text(s.note, 2_000),
        }))
    : [];

function mou(b: Doc): Normalised {
  const name = text(b.name, 300);
  const tag = tagOf(b.tag);
  if (!name.trim()) throw ApiError.badRequest('MOU name is required');
  if (!tag) throw ApiError.badRequest('MOU category is required');
  const data = {
    tag,
    name,
    blurb: text(b.blurb, 2_000),
    logo: image(b.logo),
    images: Array.isArray(b.images) ? b.images.map(image).filter(Boolean).slice(0, 20) : [],
    sections: section(b.sections),
    status: statusOf(b.status),
  };
  return { data, title: name, slug: null, status: data.status, displayOrder: 0, tag, year: null };
}

function csr(b: Doc): Normalised {
  const title = text(b.title, 300);
  const year = text(b.year, 20).trim();
  if (!title.trim() || !year) throw ApiError.badRequest('Title and year are required');
  const tag = tagOf(b.tag);
  const data = {
    year,
    tag,
    title,
    desc: text(b.desc),
    partner: text(b.partner, 300),
    location: text(b.location, 300),
    beneficiaries: text(b.beneficiaries, 300),
    image: image(b.image),
    status: statusOf(b.status),
  };
  return { data, title, slug: null, status: data.status, displayOrder: 0, tag: tag || null, year };
}

function placement(b: Doc): Normalised {
  const name = text(b.name || b.title, 200);
  if (!name.trim()) throw ApiError.badRequest('Student name is required');
  const role = text(b.role || b.designation, 200);
  if (!role.trim()) throw ApiError.badRequest('Placed role is required');
  const tag = tagOf(b.tag || b.category);
  const templateStyle = b.templateStyle === 'framed' ? 'framed' : 'poster';
  const img = image(b.image);
  if (!img) throw ApiError.badRequest('Placement image is required');
  const data = {
    name,
    role,
    company: text(b.company, 200),
    tag,
    quote: text(b.quote, 500),
    image: img,
    templateStyle,
    displayOrder: order(b.displayOrder),
    status: statusOf(b.status),
  };
  return {
    data,
    title: name,
    slug: null,
    status: data.status,
    displayOrder: data.displayOrder,
    tag: tag || null,
    year: null,
  };
}

function review(b: Doc): Normalised {
  const author = text(b.author || b.name || b.title, 200).trim();
  if (!author) throw ApiError.badRequest('Reviewer name is required');
  const reviewText = text(b.text || b.quote || b.comment, 3_000).trim();
  if (!reviewText) throw ApiError.badRequest('Review text is required');
  const rawRating = Number(b.rating);
  const rating = Number.isFinite(rawRating) ? Math.max(1, Math.min(5, Math.round(rawRating))) : 5;
  const tag = tagOf(b.tag || b.role || b.course);
  const data = {
    author,
    role: tag,
    rating,
    text: reviewText,
    relativeTime: text(b.relativeTime || b.dateLabel, 100).trim() || 'Verified Review',
    authorUri: link(b.authorUri),
    reviewUri: link(b.reviewUri),
    photoUri: image(b.photoUri),
    displayOrder: order(b.displayOrder),
    status: statusOf(b.status),
  };
  return {
    data,
    title: author,
    slug: null,
    status: data.status,
    displayOrder: data.displayOrder,
    tag: tag || null,
    year: null,
  };
}

export const NORMALISE: Record<CmsCollection, (body: Doc) => Normalised> = {
  learning,
  business,
  careers,
  mou,
  csr,
  placement,
  review,
};

/** Collections whose records have their own page (and so a slug). */
export const HAS_SLUG: Record<CmsCollection, boolean> = {
  learning: true,
  business: true,
  careers: true,
  mou: false,
  csr: false,
  placement: false,
  review: false,
};

export const CATEGORY_PRESETS: Partial<Record<CmsCollection, readonly string[]>> = {
  mou: MOU_CATEGORIES,
  csr: CSR_CATEGORIES,
  placement: PLACEMENT_TRACK_CATEGORIES,
};

/**
 * Page copy: any JSON object the page editor sends, reduced to plain values
 * (text, numbers, booleans, and nested lists/objects of them), depth-limited.
 */
export function pageData(value: unknown, depth = 0): unknown {
  if (depth > 6) return null;
  // An uploaded image arrives as a data URL; the service stores it (and checks
  // its size) before saving, so it is not cut to the text limit here.
  if (typeof value === 'string') return /^data:image\//i.test(value) ? value : value.slice(0, TEXT_MAX);
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) return value;
  if (Array.isArray(value)) return value.slice(0, LIST_MAX).map((v) => pageData(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Doc = {};
    for (const [key, v] of Object.entries(value).slice(0, 100)) {
      if (key.startsWith('$') || key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      out[key] = pageData(v, depth + 1);
    }
    return out;
  }
  return null;
}
