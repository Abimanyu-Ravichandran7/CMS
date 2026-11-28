import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Seo from './Seo.jsx';

const canonical = () => document.head.querySelector('link[rel="canonical"]')?.getAttribute('href');
const robots = () => document.head.querySelector('meta[name="robots"]')?.getAttribute('content');

describe('Seo', () => {
  it('names the official address of a page shown under a second one', () => {
    render(<Seo title="UI/UX Design" description="d" path="/learning-programs/ui-ux-design" />);
    expect(canonical()).toBe('https://www.qaroo.in/courses/ui-ux-design-course-coimbatore');
    expect(robots()).toMatch(/^index/);
  });

  it('drops a trailing slash from the canonical address', () => {
    render(<Seo title="t" description="d" path="/courses/python-course-coimbatore/" />);
    expect(canonical()).toBe('https://www.qaroo.in/courses/python-course-coimbatore');
  });

  it('keeps a missing page out of search results', () => {
    render(<Seo title="Not found" description="d" path="/404" noindex />);
    expect(robots()).toBe('noindex, follow');
    expect(canonical()).toBeUndefined();
  });

  it('replaces the prerendered structured data with its own, and leaves it when it has none', () => {
    const pre = document.createElement('script');
    pre.type = 'application/ld+json';
    pre.setAttribute('data-page-schema', '');
    pre.textContent = '{"@type":"FAQPage"}';
    document.head.appendChild(pre);

    const { unmount } = render(<Seo title="t" description="d" path="/about" />);
    expect(document.head.querySelectorAll('script[data-page-schema]')).toHaveLength(1);
    unmount();

    render(<Seo title="t" description="d" path="/courses" jsonLd={[{ '@type': 'BreadcrumbList' }, { '@type': 'Course' }]} />);
    const types = [...document.head.querySelectorAll('script[data-page-schema]')].map((s) => JSON.parse(s.textContent)['@type']);
    expect(types).toEqual(['BreadcrumbList', 'Course']);
  });
});
