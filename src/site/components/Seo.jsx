import { useEffect } from 'react';
import { SITE_URL } from '../data/site.js';
import { canonicalUrl } from '../seo/registry.js';

const DEFAULT_TITLE = 'Qaroo India Private Limited - Business Solutions & Career-Ready Learning';
const DEFAULT_DESC =
  'Qaroo India Private Limited builds digital solutions for businesses - CRM, marketing, design, software, strategy - and career-ready IT learning programs. Coimbatore & Chennai.';
const DEFAULT_OG_IMAGE = `${SITE_URL}/logos/qaroo-logo.jpg`;
const INDEX = 'index, follow, max-image-preview:large';
const NOINDEX = 'noindex, follow';

function setMeta(attrName, attrKey, content) {
  let el = document.head.querySelector(`meta[${attrName}="${attrKey}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrKey);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * Page title, description, canonical address, robots and structured data.
 *
 * The canonical address comes from seo/registry.js, the same rule the
 * prerendered HTML uses, so the two always agree. `noindex` is for pages
 * that should not be in search results (not found, a course that no longer
 * exists): Google's advice for single-page sites is to say so this way.
 *
 * Page-level structured data (`jsonLd`: one object or a list) replaces any
 * the prerendered HTML carried for this page (marked data-page-schema), so a
 * page never declares the same thing twice. Without `jsonLd` the prerendered
 * data is left as it is.
 */
export default function Seo({ title, description, path, image, jsonLd, noindex = false }) {
  useEffect(() => {
    const t = title || DEFAULT_TITLE;
    const d = description || DEFAULT_DESC;
    const url = canonicalUrl(path || window.location.pathname);
    const ogImage = image || DEFAULT_OG_IMAGE;

    document.title = t;
    setMeta('name', 'description', d);
    setMeta('name', 'robots', noindex ? NOINDEX : INDEX);
    setMeta('property', 'og:title', t);
    setMeta('property', 'og:description', d);
    setMeta('property', 'og:url', url);
    setMeta('property', 'og:image', ogImage);
    setMeta('name', 'twitter:title', t);
    setMeta('name', 'twitter:description', d);
    setMeta('name', 'twitter:image', ogImage);

    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (noindex) {
      canonical?.remove();
    } else {
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.setAttribute('rel', 'canonical');
        document.head.appendChild(canonical);
      }
      canonical.setAttribute('href', url);
    }
  }, [title, description, path, image, noindex]);

  // Structured data. Injected as real <script> elements in <head> because a
  // script created through innerHTML is never executed, and removed on
  // unmount so a route change cannot leave another page's schema behind.
  const blocks = (Array.isArray(jsonLd) ? jsonLd : jsonLd ? [jsonLd] : []).filter(Boolean);
  const serialized = JSON.stringify(blocks);
  useEffect(() => {
    const list = JSON.parse(serialized);
    // A page without its own structured data keeps what the prerendered HTML had.
    if (list.length === 0) return undefined;
    document.head.querySelectorAll('script[data-page-schema]').forEach((el) => el.remove());
    const added = list.map((block) => {
      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-page-schema', '');
      script.textContent = JSON.stringify(block);
      document.head.appendChild(script);
      return script;
    });
    return () => added.forEach((el) => el.remove());
  }, [serialized]);

  return null;
}
