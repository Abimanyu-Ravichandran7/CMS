import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CompletedCandidatesDialog } from './CompletedCandidatesDialog';

const candidateRow = {
  applicationId: 'app-1',
  candidateName: 'Karthik S',
  fatherName: 'Subramanian',
  email: 'karthik@example.com',
  phone: '9876543210',
  parentMobile: '9876500001',
  address: 'Peelamedu, Coimbatore',
  qualification: 'B.Sc Computer Science',
  experience: 'Fresher',
  jobTitle: 'Entry-Level Software Fresher',
  coverNote: 'Looking for full stack role',
  notes: null,
  applicationStatus: 'new',
  appliedAt: '2026-12-03T08:00:00.000Z',
  hasResume: true,
  resumeName: 'karthik_cv.pdf',
  assessmentId: null,
  assessmentTitle: null,
  score: null,
  totalMarks: null,
  percent: null,
  passed: null,
  submittedAt: '2026-12-03T08:00:00.000Z',
};

vi.mock('./api', () => ({
  useCompletedAssessmentCandidates: () => ({
    isPending: false,
    isError: false,
    data: [candidateRow],
    refetch: vi.fn(),
  }),
}));

describe('CompletedCandidatesDialog', () => {
  it('shows career application details straight in the new enquiry picker without requiring an assessment', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const qc = new QueryClient();

    render(
      <QueryClientProvider client={qc}>
        <CompletedCandidatesDialog open onOpenChange={vi.fn()} onSelect={onSelect} onSkipManual={vi.fn()} />
      </QueryClientProvider>,
    );

    expect(screen.getByText('Select career applicant for new enquiry')).toBeInTheDocument();
    expect(screen.getByText('Karthik S')).toBeInTheDocument();
    expect(screen.getByText('Entry-Level Software Fresher')).toBeInTheDocument();
    expect(screen.getByText(/Father: Subramanian/)).toBeInTheDocument();
    expect(screen.getByText(/Parent: 9876500001/)).toBeInTheDocument();
    expect(screen.getByText(/Qualification: B\.Sc Computer Science/)).toBeInTheDocument();
    expect(screen.getByText(/Peelamedu, Coimbatore/)).toBeInTheDocument();
    expect(screen.getByText(/karthik_cv\.pdf/)).toBeInTheDocument();
    expect(screen.queryByText(/Assessment:/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Karthik S/ }));
    expect(onSelect).toHaveBeenCalledWith(candidateRow);
  });
});
