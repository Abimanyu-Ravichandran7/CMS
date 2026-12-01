import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext.jsx';
import ContentManagement from './ContentManagement.jsx';

vi.mock('../api/sessionApi.js', () => ({
  sessionApi: {
    me: vi.fn(async () => ({
      data: {
        user: {
          id: 'u1',
          name: 'Admin User',
          email: 'admin@qaroo.in',
          role: 'owner',
          accountType: 'team',
          permissions: ['website:read', 'website:write'],
        },
      },
    })),
    logout: vi.fn(async () => ({})),
  },
}));

vi.mock('../api/contentApi.js', () => ({
  contentApi: {
    get: vi.fn(async () => ({ data: { content: { data: {} } } })),
    update: vi.fn(async () => ({})),
  },
}));

vi.mock('../api/placementApi.js', () => ({
  placementAdminApi: {
    list: vi.fn(async () => ({ data: { placements: [] } })),
  },
}));

vi.mock('../../context/ToastContext', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

describe('Website Admin ContentManagement', () => {
  it('opens About editor when clicking About -> Edit with website:write permission', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuthProvider>
          <ContentManagement />
        </AuthProvider>
      </MemoryRouter>,
    );

    const aboutCard = await screen.findByRole('link', { name: /About/i });
    expect(aboutCard).not.toHaveStyle('pointer-events: none');

    await user.click(aboutCard);

    expect(await screen.findByRole('heading', { level: 1, name: 'Edit About content' })).toBeInTheDocument();
    expect(screen.getByText(/Google Reviews Widget ID \/ Feed URL/i)).toBeInTheDocument();
  });
});
