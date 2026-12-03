import type { MonthlyReportImportPreview, MonthlyReportImportResult } from '@ims/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MonthlyReportImportDialog } from './MonthlyReportImportDialog';

const { mockUpload, mockPost, mockFetchFile } = vi.hoisted(() => ({
  mockUpload: vi.fn(),
  mockPost: vi.fn(),
  mockFetchFile: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  upload: mockUpload,
  api: { post: mockPost },
  fetchFile: mockFetchFile,
  saveBlob: vi.fn(),
}));

vi.mock('../shared/hooks', () => ({
  useLookup: () => ({ data: [{ id: 'src-1', name: 'Website', isActive: true }] }),
  useCourses: () => ({ data: [{ id: 'crs-1', code: 'DA', name: 'Data Analytics', isActive: true }] }),
  useUserOptions: () => ({ data: [{ id: 'usr-1', name: 'Counsellor' }] }),
  toOptions: (items: { id: string; name: string }[] = []) => items.map((i) => ({ value: i.id, label: i.name })),
}));

describe('MonthlyReportImportDialog', () => {
  it('previews multi-sheet Monthly Report sections, switches section tabs, and commits selected rows', async () => {
    const preview: MonthlyReportImportPreview = {
      token: 'tok-monthly-123456',
      fileName: 'november-report.xlsx',
      sheetNames: ['Summary', 'Admissions', 'Payments'],
      ignoredSheets: ['Summary'],
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      summary: { total: 2, valid: 2, invalid: 0, duplicates: 0 },
      sections: [
        {
          section: 'admissions',
          sheetName: 'Admissions',
          columns: [{ index: 0, header: 'Student', mappedField: 'studentName', samples: ['Rohan Nair'] }],
          availableFields: [{ key: 'studentName', label: 'Student name', required: true }],
          missingRequired: [],
          skippedSummaryRows: 1,
          summary: { total: 1, valid: 1, invalid: 0, duplicates: 0 },
          rows: [
            {
              row: 1,
              data: {
                admissionNumber: 'ADM-NOV-01',
                studentName: 'Rohan Nair',
                phone: '9876511223',
                courseName: 'Data Analytics',
                admissionDate: '2026-11-03',
                agreedFeeDisplay: 'Rs 43,000',
              },
              errors: [],
              duplicates: [],
            },
          ],
        },
        {
          section: 'payments',
          sheetName: 'Payments',
          columns: [{ index: 0, header: 'Amount', mappedField: 'amount', samples: ['10000'] }],
          availableFields: [{ key: 'amount', label: 'Amount (Rs)', required: true }],
          missingRequired: [],
          skippedSummaryRows: 1,
          summary: { total: 1, valid: 1, invalid: 0, duplicates: 0 },
          rows: [
            {
              row: 1,
              data: {
                receiptNumber: 'RCT-NOV-01',
                paymentDate: '2026-11-03',
                admissionNumber: 'ADM-NOV-01 (new row 1)',
                studentName: 'Rohan Nair',
                method: 'upi',
                amountDisplay: 'Rs 10,000',
              },
              errors: [],
              duplicates: [],
            },
          ],
        },
      ],
    };

    const committed: MonthlyReportImportResult = {
      created: 2,
      skipped: 0,
      sections: [
        { section: 'admissions', created: 1, skipped: 0, codes: ['ADM-2026-00011'], failures: [] },
        { section: 'payments', created: 1, skipped: 0, codes: ['RCT-2026-00022'], failures: [] },
      ],
    };

    mockUpload.mockResolvedValueOnce(preview);
    mockPost.mockResolvedValueOnce(committed);

    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MonthlyReportImportDialog open={true} onOpenChange={() => {}} />
      </QueryClientProvider>,
    );

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['dummy'], 'november-report.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    fireEvent.change(fileInput, { target: { files: [file] } });

    expect(await screen.findByText('november-report.xlsx')).toBeTruthy();
    expect(screen.getByText('Skipped summary tabs: Summary')).toBeTruthy();
    expect(screen.getByText('Rohan Nair')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Payments/i }));
    expect(screen.getByText('RCT-NOV-01')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Import 2 rows' }));
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith('/import/monthly-report/commit', {
        token: 'tok-monthly-123456',
        selections: [
          { section: 'admissions', rows: [1] },
          { section: 'payments', rows: [1] },
        ],
        allowDuplicates: false,
      }),
    );

    expect(await screen.findByText(/Imported 2 monthly report records/)).toBeTruthy();
    expect(screen.getByText('ADM-2026-00011')).toBeTruthy();
    expect(screen.getByText('RCT-2026-00022')).toBeTruthy();
  });
});
