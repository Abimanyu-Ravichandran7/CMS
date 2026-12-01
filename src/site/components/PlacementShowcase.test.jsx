// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PlacementShowcase from './PlacementShowcase.jsx';

const SAMPLE_PLACEMENTS = [
  {
    id: 'p1',
    title: 'Ms. Gowri Settu',
    tag: 'Design & UI/UX',
    data: {
      name: 'Ms. Gowri Settu',
      role: 'Designer',
      tag: 'Design & UI/UX',
      image: '/images/placements/01-gowri-settu.jpg',
      templateStyle: 'poster',
    },
  },
  {
    id: 'p2',
    title: 'Mr. Gowrisanker V',
    tag: 'Development',
    data: {
      name: 'Mr. Gowrisanker V',
      role: 'Fullstack Developer',
      tag: 'Development',
      image: '/images/placements/08-gowrisanker-v.jpg',
      templateStyle: 'framed',
      company: 'QAROO Partner',
    },
  },
];

describe('PlacementShowcase', () => {
  it('renders both poster and framed templates and filters by track', () => {
    render(<PlacementShowcase placements={SAMPLE_PLACEMENTS} loading={false} />);

    expect(screen.getByText('Our Placed Students')).toBeInTheDocument();
    expect(screen.getByText('Ms. Gowri Settu')).toBeInTheDocument();
    // Framed card shows both the poster nameplate and card footer name
    expect(screen.getAllByText('Mr. Gowrisanker V').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('tab', { name: 'Development (1)' }));
    expect(screen.queryByText('Ms. Gowri Settu')).not.toBeInTheDocument();
    expect(screen.getAllByText('Mr. Gowrisanker V').length).toBeGreaterThanOrEqual(1);
  });

  it('caps each carousel slide to 2 rows (8 cards on desktop) and paginates the remaining placements', () => {
    window.innerWidth = 1280;
    const many = Array.from({ length: 10 }, (_, idx) => ({
      id: `p-${idx + 1}`,
      title: `Placed Student ${idx + 1}`,
      tag: 'Development',
      data: {
        name: `Placed Student ${idx + 1}`,
        role: `Engineer ${idx + 1}`,
        tag: 'Development',
        image: '/images/placements/05-suwathi-p.jpg',
        templateStyle: 'poster',
      },
    }));

    render(<PlacementShowcase placements={many} loading={false} />);

    // Desktop renders 4 columns x 2 rows = 8 cards per carousel slide
    expect(screen.getByText('1–8 of 10')).toBeInTheDocument();
    expect(screen.getByText('Placed Student 1')).toBeInTheDocument();
    expect(screen.getByText('Placed Student 8')).toBeInTheDocument();
    expect(screen.queryByText('Placed Student 9')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next placement slide' }));
    expect(screen.getByText('9–10 of 10')).toBeInTheDocument();
    expect(screen.getByText('Placed Student 9')).toBeInTheDocument();
    expect(screen.getByText('Placed Student 10')).toBeInTheDocument();
    expect(screen.queryByText('Placed Student 1')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Previous placement slide' }));
    expect(screen.getByText('1–8 of 10')).toBeInTheDocument();
  });

  it('opens and closes lightbox when a placement card is clicked', () => {
    render(<PlacementShowcase placements={SAMPLE_PLACEMENTS} loading={false} />);

    fireEvent.click(screen.getByRole('button', { name: /View placement poster for Ms. Gowri Settu/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Close placement preview/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
