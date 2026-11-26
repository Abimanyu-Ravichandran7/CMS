/**
 * Receipts written with the old standalone receipt generator, imported once
 * so a receipt a student still holds can be found. Read-only: every new
 * receipt is a payment, recorded under Fees & payments.
 */

import { FEE_HEAD_LABELS, type FeeHead } from '@ims/shared';
import { useQuery } from '@tanstack/react-query';
import { Archive, Search } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { Card, CardContent } from '@/components/ui/Card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Input';
import { PageHeader } from '@/components/ui/PageHeader';
import { api } from '@/lib/api';
import { date, money } from '@/utils/format';

interface LegacyReceipt {
  id: string;
  receiptNumber: number;
  receiptDate: string;
  studentName: string;
  courseName: string | null;
  feeHeads: { head: string; amountMinor: number }[];
  totalMinor: number;
  paymentMethod: string | null;
  transactionReference: string | null;
}

export function LegacyReceiptsPage() {
  const [q, setQ] = useState('');
  const term = useDeferredValue(q.trim());
  const receipts = useQuery({
    queryKey: ['legacy-receipts', term],
    queryFn: () => api.get<LegacyReceipt[]>(`/legacy-receipts${term ? `?q=${encodeURIComponent(term)}` : ''}`),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Earlier receipts"
        description="Receipts issued with the old receipt generator, before it became part of this application. They are kept for reference and cannot be changed."
      />
      <Card>
        <CardContent className="space-y-4">
          <Input aria-label="Search earlier receipts" placeholder="Receipt number, name or course" value={q} onChange={(e) => setQ(e.target.value)} leading={<Search aria-hidden className="size-4" />} />
          {receipts.isPending ? (
            <LoadingBlock />
          ) : receipts.isError ? (
            <ErrorState error={receipts.error} onRetry={() => void receipts.refetch()} />
          ) : receipts.data.length === 0 ? (
            <EmptyState
              icon={Archive}
              title={term ? 'No receipts match' : 'No earlier receipts imported'}
              description={term ? 'Try the receipt number alone, or part of the name.' : 'Receipts from the old receipt generator appear here once they are imported.'}
              compact
            />
          ) : (
            <div className="overflow-x-auto rounded-control border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-surface-raised text-left text-xs text-fg-subtle uppercase">
                    <th scope="col" className="px-3 py-2 font-medium">No.</th>
                    <th scope="col" className="px-3 py-2 font-medium">Date</th>
                    <th scope="col" className="px-3 py-2 font-medium">Student</th>
                    <th scope="col" className="px-3 py-2 font-medium">Particulars</th>
                    <th scope="col" className="px-3 py-2 font-medium">Method</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {receipts.data.map((r) => (
                    <tr key={r.id} className="border-b align-top last:border-b-0">
                      <td className="px-3 py-2 font-mono tabular-nums">{r.receiptNumber}</td>
                      <td className="px-3 py-2 tabular-nums">{date(r.receiptDate)}</td>
                      <td className="px-3 py-2">
                        <span className="font-medium text-fg">{r.studentName}</span>
                        {r.courseName && <span className="block text-xs text-fg-muted">{r.courseName}</span>}
                      </td>
                      <td className="px-3 py-2 text-xs text-fg-muted">
                        {r.feeHeads.map((l) => `${FEE_HEAD_LABELS[l.head as FeeHead] ?? l.head} ${money(l.amountMinor)}`).join(' · ') || '—'}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {r.paymentMethod ?? '—'}
                        {r.transactionReference && <span className="block text-fg-muted">{r.transactionReference}</span>}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{money(r.totalMinor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
