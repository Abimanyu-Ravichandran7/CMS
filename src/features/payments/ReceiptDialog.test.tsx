import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReceiptDialog } from './ReceiptDialog';

vi.mock('./api', () => ({
  useReceipt: () => ({
    isPending: false,
    isError: false,
    data: {
      payment: {
        id: 'pay-1',
        receiptNumber: 'RCT-2026-00003',
        studentId: 'stu-1',
        studentName: 'Abimanyu R',
        studentCode: 'STU-001',
        admissionId: 'adm-1',
        admissionNumber: 'ADM-2026-00003',
        courseName: 'Full Stack Development',
        paymentDate: '2026-12-02',
        amountMinor: 5_100_000,
        direction: 'in',
        paymentType: 'full_payment',
        method: 'other',
        referenceNumber: null,
        notes: null,
        status: 'succeeded',
        reversedAt: null,
        reversalReason: null,
        reversedByName: null,
        refundOfId: null,
        recordedByName: 'Institute Owner',
        createdAt: '2026-12-02T09:00:00Z',
        allocations: [],
        feeHeads: null,
        verifyCode: 'abc1234567',
      },
      studentAddress: 'Coimbatore, Tamil Nadu',
      institute: {
        id: 'inst-1',
        name: 'Qaroo India Private Limited',
        legalName: 'Qaroo India Private Limited',
        logoUrl: '/logo.png',
        receiptNote: 'Fees once paid will not be refunded',
        receiptTerms: 'TERMS AND CONDITIONS\n1. Fees once paid will not be refunded.',
        timezone: 'Asia/Kolkata',
        currency: 'INR',
        locale: 'en-IN',
        dateFormat: 'dd MMM yyyy',
        hasReceiptLogo: false,
        hasSignature: false,
      },
      issuer: {
        name: 'Qaroo India Private Limited',
        legalName: 'Qaroo India Private Limited',
        address: 'Coimbatore',
        phone: '+91 90439 27967',
        email: 'support@qaroo.in',
        website: 'https://www.qaroo.in',
        taxId: null,
        cin: null,
        receiptNote: 'Fees once paid will not be refunded',
        receiptTerms: 'TERMS AND CONDITIONS\n1. Fees once paid will not be refunded.',
        signatoryName: 'Authorized Signatory',
      },
      verifyUrl: 'https://www.qaroo.in/app/verify/receipt/RCT-2026-00003?code=abc1234567',
      agreedFeeMinor: 5_100_000,
      totalReceivedMinor: 5_100_000,
      balanceAfterMinor: 0,
      amountInWords: 'Rupees Fifty One Thousand Only',
    },
  }),
}));

describe('ReceiptDialog', () => {
  it('renders admission payment receipts using the Bill Generator crimson A4 template', () => {
    const client = new QueryClient();
    const { container } = render(
      <QueryClientProvider client={client}>
        <ReceiptDialog paymentId="pay-1" onOpenChange={() => {}} />
      </QueryClientProvider>,
    );
    expect(container.querySelector('[data-receipt-document]') || document.body.querySelector('[data-receipt-document]')).toBeTruthy();
    expect(screen.getByText('RCT-2026-00003')).toBeInTheDocument();
    expect(screen.getByText('Abimanyu R')).toBeInTheDocument();
    expect(screen.getByText('Full Stack Development')).toBeInTheDocument();
    expect(screen.getByText('Coimbatore, Tamil Nadu')).toBeInTheDocument();
    expect(screen.getByText('Candidate/Parents Signature')).toBeInTheDocument();
    expect(screen.getByText('Rupees Fifty One Thousand Only')).toBeInTheDocument();
  });
});
