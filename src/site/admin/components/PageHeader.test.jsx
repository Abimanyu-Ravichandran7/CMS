import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import PageHeader, { SECTION } from './PageHeader.jsx';

describe('website admin page header (the application PageHeader)', () => {
  it('shows breadcrumbs, the title, the description and the actions', () => {
    render(
      <MemoryRouter>
        <PageHeader
          title="MOU Directory"
          description="Manage memorandums."
          breadcrumbs={[{ label: SECTION.website }, { label: 'MOU Directory' }]}
          actions={<a href="/admin/mous/create">Add MOU</a>}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'MOU Directory' })).toBeInTheDocument();
    expect(screen.getByText('Manage memorandums.')).toBeInTheDocument();
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(crumbs).toHaveTextContent('Website & content');
    // The last crumb is the current page.
    expect(screen.getAllByText('MOU Directory').some((el) => el.getAttribute('aria-current') === 'page')).toBe(true);
    expect(screen.getByRole('link', { name: 'Add MOU' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
  });

  it('Back opens the list when there is no earlier page in the admin', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/mous/create']}>
        <Routes>
          <Route path="/admin/mous/create" element={<PageHeader title="Add MOU" back="/admin/mous" />} />
          <Route path="/admin/mous" element={<p>The list</p>} />
        </Routes>
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('The list')).toBeInTheDocument();
  });

  it('Back can be a function, and a breadcrumb a button (an in-page editor)', async () => {
    const onBack = vi.fn();
    render(
      <MemoryRouter>
        <PageHeader title="Edit Home content" breadcrumbs={[{ label: 'Website Content', onClick: onBack }, { label: 'Home' }]} back={onBack} />
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    await userEvent.click(screen.getByRole('button', { name: 'Website Content' }));
    expect(onBack).toHaveBeenCalledTimes(2);
  });
});
