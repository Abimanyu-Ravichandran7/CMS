/**
 * Course pages render in the browser: a new course from the code copy, and
 * a programme from the website admin whose empty fields fall back to the code
 * copy; the visible FAQ is the declared one; a missing course is noindex.
 */

import { render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import CourseDetailPage from './CourseDetailPage.jsx';

// Decorative WebGL backgrounds need a real GPU; the test browser has none.
vi.mock('../../components/InkLines.jsx', () => ({ default: () => null }));
vi.mock('../../components/GradientBlobBackground.jsx', () => ({ default: () => null }));

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function mockPublicApi(programs = {}) {
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const m = /\/learning\/by-slug\/([^?]+)/.exec(String(url));
      if (m) return programs[m[1]] ? json({ success: true, data: { program: programs[m[1]] } }) : json({ success: false, error: { code: 'NOT_FOUND', message: 'Not found' } }, 404);
      if (/\/learning(\?|$)/.test(String(url))) return json({ success: true, data: { programs: [] } });
      return json({ success: false, error: { code: 'NOT_FOUND', message: 'Not found' } }, 404);
    }),
  );
}

function renderAt(path) {
  const router = createMemoryRouter(
    [
      { path: '/courses/:slug', element: <CourseDetailPage /> },
      { path: '/learning-programs/:slug', element: <CourseDetailPage /> },
    ],
    { initialEntries: [path] },
  );
  return render(<RouterProvider router={router} />);
}

const faqSchema = () => [...document.head.querySelectorAll('script[data-page-schema]')].map((s) => JSON.parse(s.textContent)).find((s) => s['@type'] === 'FAQPage');

describe('course pages in the browser', () => {
  it('render a new course from the code copy, with its syllabus, FAQ and related courses', async () => {
    mockPublicApi();
    renderAt('/courses/python-course-coimbatore');
    expect(await screen.findByRole('heading', { level: 1, name: 'Python Course in Coimbatore' })).toBeInTheDocument();
    expect(screen.getByText('Object-Oriented Programming')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Data Analyst Course in Coimbatore' })).toHaveAttribute('href', '/courses/data-analyst-course-coimbatore');
    // The FAQ shown is exactly the FAQ declared to search engines.
    await waitFor(() => expect(faqSchema()).toBeTruthy());
    for (const q of faqSchema().mainEntity) expect(screen.getByText(q.name)).toBeInTheDocument();
    expect(document.head.querySelector('link[rel="canonical"]').getAttribute('href')).toBe('https://www.qaroo.in/courses/python-course-coimbatore');
    // The facts: duration and schedule, and an "ask us" line instead of a fee amount.
    expect(screen.getByText(/fees, duration and batches/i)).toBeInTheDocument();
    expect(screen.getAllByText(/for the current fee/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/₹/)).toBeNull();
    expect(screen.getAllByText(/9 weeks \(about 2 months\)/).length).toBeGreaterThan(0);
  });

  it('fill fields left empty in the website admin from the code copy', async () => {
    mockPublicApi({ 'digital-marketing': { slug: 'digital-marketing', title: 'Digital Marketing', shortDescription: 'From the admin.', modules: [], faq: [] } });
    renderAt('/courses/digital-marketing-course-coimbatore');
    expect(await screen.findByText('From the admin.')).toBeInTheDocument();
    expect(screen.getByText('Search Engine Optimisation (SEO)')).toBeInTheDocument();
  });

  it('move an old /learning-programs address to its course page', async () => {
    mockPublicApi();
    renderAt('/learning-programs/ui-ux-design');
    expect(await screen.findByRole('heading', { level: 1, name: 'UI/UX Design Course in Coimbatore' })).toBeInTheDocument();
    await waitFor(() => expect(document.head.querySelector('link[rel="canonical"]').getAttribute('href')).toBe('https://www.qaroo.in/courses/ui-ux-design-course-coimbatore'));
  });

  it('keep a course that does not exist out of search results', async () => {
    mockPublicApi();
    renderAt('/courses/no-such-course');
    expect(await screen.findByText('Course not found')).toBeInTheDocument();
    await waitFor(() => expect(document.head.querySelector('meta[name="robots"]').getAttribute('content')).toBe('noindex, follow'));
  });
});
