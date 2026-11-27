import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/providers/AppProviders';
import { createTestQueryClient, jsonResponse } from '@/test/render';
import { MyInterviewsPage, type MyInterviewDto } from './MyInterviewsPage';

const round = (over: Partial<MyInterviewDto> = {}): MyInterviewDto => ({
  id: 'i1', roundNumber: 1, roundName: 'Technical', scheduledAt: '2027-01-15T05:00:00.000Z', mode: 'video', location: 'https://meet.example/abc',
  result: 'scheduled', rating: null, feedback: null, updatedAt: '2026-11-27T08:00:00.000Z',
  candidate: { id: 'a1', name: 'Meera Iyer', email: 'meera@example.com', phone: '9876543210', jobTitle: 'Python Trainer', qualification: 'M.Sc.', experience: '3 years', coverNote: null, resumeName: 'cv.pdf', hasResume: true },
  ...over,
});

function mockApi(data: { upcoming: MyInterviewDto[]; past: MyInterviewDto[] }) {
  const calls: { url: string; method: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET';
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url, method, body });
      const path = url.replace(/^.*\/api\/v1/, '').split('?')[0];
      if (path === '/auth/csrf') return jsonResponse({ success: true, data: { csrfToken: 'csrf-0123456789abcdefghijklmnopqrstuv' } });
      if (path === '/my-interviews') return jsonResponse({ success: true, data });
      if (path === '/my-interviews/i1' && method === 'GET') return jsonResponse({ success: true, data: data.upcoming[0] });
      if (path === '/my-interviews/i1/feedback') return jsonResponse({ success: true, data: { ...data.upcoming[0], ...body } });
      return jsonResponse({ success: false, error: { code: 'NOT_FOUND', message: 'not mocked' } }, 404);
    }),
  );
  return calls;
}

function renderAt(path: string) {
  const router = createMemoryRouter([{ path: '/interviews', element: <MyInterviewsPage /> }], { initialEntries: [path] });
  render(
    <AppProviders queryClient={createTestQueryClient()}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return userEvent.setup();
}

afterEach(() => vi.unstubAllGlobals());

describe('My interviews', () => {
  it('lists upcoming and past rounds', async () => {
    mockApi({ upcoming: [round()], past: [round({ id: 'i0', candidate: { ...round().candidate, name: 'Arjun Das' }, result: 'passed' })] });
    renderAt('/interviews');
    const upcoming = await screen.findByRole('list', { name: 'Upcoming interviews' });
    expect(within(upcoming).getByText('Meera Iyer')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Past interviews' })).getByText('Arjun Das')).toBeInTheDocument();
  });

  it('saves the interviewer’s outcome, rating and feedback', async () => {
    const calls = mockApi({ upcoming: [round()], past: [] });
    const user = renderAt('/interviews?interview=i1');
    expect(await screen.findByRole('heading', { name: 'Meera Iyer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download resume/i })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Outcome'), 'passed');
    await user.selectOptions(screen.getByLabelText(/rating/i), '4');
    await user.type(screen.getByLabelText(/^feedback/i), 'Clear explanations.');
    await user.click(screen.getByRole('button', { name: 'Save feedback' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ result: 'passed', rating: 4, feedback: 'Clear explanations.' }));
  });

  it('says so when nothing is assigned', async () => {
    mockApi({ upcoming: [], past: [] });
    renderAt('/interviews');
    expect(await screen.findByText('No interviews assigned to you')).toBeInTheDocument();
  });
});
