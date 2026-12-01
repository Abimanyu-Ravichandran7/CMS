import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GoogleReviews from './GoogleReviews.jsx';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function serve(response) {
  vi.stubGlobal('IntersectionObserver', undefined);
  vi.stubGlobal('fetch', vi.fn(async () => response));
}

const live = {
  enabled: true,
  name: 'Qaroo India Private Limited',
  rating: 4.8,
  total: 128,
  mapsUri: 'https://maps.google.com/?cid=1',
  reviewsUri: 'https://maps.google.com/?cid=1&reviews',
  writeReviewUri: 'https://search.google.com/local/writereview?placeid=x',
  reviews: [
    {
      author: 'Student One',
      authorUri: 'https://maps.google.com/contrib/1',
      photoUri: 'https://lh3.googleusercontent.com/1',
      rating: 5,
      text: 'Great trainers.',
      translated: false,
      relativeTime: 'a week ago',
      reviewUri: 'https://maps.google.com/review/1',
    },
    {
      author: 'Student Two',
      authorUri: null,
      photoUri: null,
      rating: 4,
      text: 'Good overall, four stars.',
      translated: false,
      relativeTime: '2 weeks ago',
      reviewUri: 'https://maps.google.com/review/2',
    },
    {
      author: 'Student Three',
      authorUri: null,
      photoUri: null,
      rating: 5,
      text: 'Nalla course.',
      translated: true,
      relativeTime: '3 days ago',
      reviewUri: 'https://maps.google.com/review/3',
    },
  ],
};

describe('Google reviews section', () => {
  it('shows only 5-star reviews with live rating and required Google attributions', async () => {
    serve(json({ success: true, data: live }));
    render(<GoogleReviews />);
    expect(await screen.findByText('Great trainers.')).toBeInTheDocument();
    expect(screen.getByText('Nalla course.')).toBeInTheDocument();
    expect(screen.queryByText('Good overall, four stars.')).not.toBeInTheDocument();

    expect(screen.getByText(/4\.8 out of 5/)).toBeInTheDocument();
    expect(screen.getByText('128')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Student One' })).toHaveAttribute('href', 'https://maps.google.com/contrib/1');
    expect(screen.getByText(/Translated by Google/)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'View on Google Maps' })).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'See all reviews on Google' })).toHaveAttribute('href', live.reviewsUri);
    expect(screen.getByRole('link', { name: 'Write a review' })).toHaveAttribute('href', live.writeReviewUri);
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/google-reviews?minRating=5&sort=newest'), expect.anything());
  });

  it('shows nothing until it is set up', async () => {
    serve(json({ success: true, data: { enabled: false } }));
    render(<GoogleReviews />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.getByTestId('google-reviews')).toBeEmptyDOMElement();
  });

  it('shows nothing when Google is unavailable', async () => {
    serve(json({ success: false, error: { code: 'GOOGLE_UNAVAILABLE', message: 'Google reviews are not available right now.' } }, 502));
    render(<GoogleReviews />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.getByTestId('google-reviews')).toBeEmptyDOMElement();
  });

  it('renders CMS-managed 5-star reviews when source is cms', async () => {
    serve(
      json({
        success: true,
        data: {
          enabled: true,
          source: 'cms',
          name: 'Qaroo India Private Limited',
          rating: 5,
          total: 2,
          reviewsUri: 'https://maps.google.com/?cid=99',
          writeReviewUri: 'https://search.google.com/local/writereview?placeid=99',
          reviews: [
            {
              author: 'Karthik R',
              role: 'Full Stack Intern',
              rating: 5,
              text: 'Practical hands-on training and placement support.',
              relativeTime: 'March 2026',
              reviewUri: 'https://maps.google.com/?cid=99',
            },
          ],
        },
      }),
    );

    render(<GoogleReviews />);
    expect(await screen.findByText('Practical hands-on training and placement support.')).toBeInTheDocument();
    expect(screen.getByText('Verified Student & Client Reviews')).toBeInTheDocument();
    expect(screen.getByText('5-Star Only · Verified Reviews')).toBeInTheDocument();
    expect(screen.getByText('Full Stack Intern · March 2026')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See all reviews on Google' })).toHaveAttribute('href', 'https://maps.google.com/?cid=99');
  });
});
