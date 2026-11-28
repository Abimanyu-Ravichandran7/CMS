/**
 * Student reviews on a course page: shown with their average, and sent to
 * Google as the course's rating and reviews. The reviews below exist only in
 * this test (src/site/data/reviews.js holds real ones, with consent).
 */

import { render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import CourseDetailPage from './CourseDetailPage.jsx';

vi.mock('../../components/InkLines.jsx', () => ({ default: () => null }));
vi.mock('../../components/GradientBlobBackground.jsx', () => ({ default: () => null }));
vi.mock('../../data/reviews.js', () => ({
  STUDENT_REVIEWS: [
    { course: '/courses/python-course-coimbatore', name: 'Test Learner A', batch: 'Test batch', rating: 5, text: 'Test review text A.', date: '2026-11-01', consent: true },
    { course: '/courses/python-course-coimbatore', name: 'Test Learner B', rating: 4, text: 'Test review text B.', date: '2026-11-02', consent: true },
    { course: '/courses/python-course-coimbatore', name: 'No Consent', rating: 1, text: 'Must not be shown.', date: '2026-11-03', consent: false },
  ],
}));

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('student reviews on a course page', () => {
  it('show every consented review with the average, and declare them to Google', async () => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
    vi.stubGlobal('fetch', vi.fn(async (url) => (/\/learning(\?|$)/.test(String(url)) ? json({ success: true, data: { programs: [] } }) : json({ success: false, error: { code: 'NOT_FOUND', message: 'x' } }, 404))));
    const router = createMemoryRouter([{ path: '/courses/:slug', element: <CourseDetailPage /> }], { initialEntries: ['/courses/python-course-coimbatore'] });
    render(<RouterProvider router={router} />);

    expect(await screen.findByRole('heading', { name: 'What our students say' })).toBeInTheDocument();
    expect(screen.getByText(/4\.5 out of 5/)).toBeInTheDocument();
    expect(screen.getByText('Test review text A.')).toBeInTheDocument();
    expect(screen.queryByText('Must not be shown.')).toBeNull();

    await waitFor(() => {
      const course = [...document.head.querySelectorAll('script[data-page-schema]')].map((s) => JSON.parse(s.textContent)).find((s) => s['@type'] === 'Course');
      expect(course.aggregateRating).toMatchObject({ ratingValue: 4.5, reviewCount: 2 });
      expect(course.review.map((r) => r.author.name)).toEqual(['Test Learner B', 'Test Learner A']);
    });
  });
});
