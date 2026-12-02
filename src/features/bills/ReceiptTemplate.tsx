import {
  DEFAULT_RECEIPT_NOTE,
  DEFAULT_RECEIPT_TERMS,
  FEE_HEAD_LABELS,
  FEE_HEADS,
  parseTerms,
  splitTermsIntoColumns,
  type FeeHead,
  type InstituteInfo,
  type TermsEntry,
} from '@ims/shared';
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { date, humanize, money } from '@/utils/format';
import './receipt-template.css';

export const RECEIPT_WIDTH = 794;
export const RECEIPT_HEIGHT = 1123;

export interface ReceiptTemplateData {
  billNumber: number | string | null;
  billDate: string;
  payerName: string;
  courseName?: string | null;
  address?: string | null;
  feeHeads: { head: string; amountMinor: number }[];
  totalMinor: number;
  amountInWords: string;
  method: string;
  referenceNumber?: string | null;
  notes?: string | null;
  terms?: string | null;
  hideTerms?: boolean;
  status?: 'draft' | 'issued' | 'cancelled';
  title?: string;
  watermark?: string;
  verifyUrl?: string | null;
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rd-field">
      <span className="rd-field-label">{label}:</span>
      <span className="rd-field-value">{value}</span>
    </div>
  );
}

function TermsColumn({ entries }: { entries: TermsEntry[] }) {
  return (
    <div className="rd-terms-col">
      {entries.map((entry, index) =>
        entry.kind === 'heading' ? (
          <p key={index} className="rd-terms-heading">
            {entry.text}
          </p>
        ) : (
          <div key={index} className="rd-terms-item">
            <span className="rd-terms-num">{entry.number && `${entry.number}.`}</span>
            <span>{entry.text}</span>
          </div>
        ),
      )}
    </div>
  );
}

function ReceiptDocumentBase({ data, institute }: { data: ReceiptTemplateData; institute: InstituteInfo | null }) {
  const displayName = (institute?.legalName || institute?.name || 'QAROO LEARNINGS INDIA PRIVATE LIMITED').toUpperCase();
  const logoSrc = institute?.hasReceiptLogo ? '/api/v1/settings/receipt-images/logo' : (institute?.logoUrl || '/logo.png');
  const signatureSrc = institute?.hasSignature ? '/api/v1/settings/receipt-images/signature' : null;
  const registration = [institute?.cin && `CIN: ${institute.cin}`, institute?.taxId && `GSTIN: ${institute.taxId}`]
    .filter(Boolean)
    .join('     |     ');
  const contact = [institute?.phone && `Ph: ${institute.phone}`, institute?.email, institute?.website]
    .filter(Boolean)
    .join('   |   ');

  const amountByHead = useMemo(() => new Map(data.feeHeads.map((l) => [l.head, l.amountMinor])), [data.feeHeads]);
  const rawTerms = data.hideTerms ? '' : (data.terms?.trim() || institute?.receiptTerms?.trim() || DEFAULT_RECEIPT_TERMS);
  const [termsLeft, termsRight] = useMemo(() => (rawTerms ? splitTermsIntoColumns(parseTerms(rawTerms)) : [[], []]), [rawTerms]);
  const note = institute?.receiptNote?.trim() || DEFAULT_RECEIPT_NOTE;
  const currencySymbol = institute?.currency === 'INR' || !institute?.currency ? '₹' : institute.currency;
  const watermark = data.watermark || (data.status === 'cancelled' ? 'CANCELLED' : undefined);

  return (
    <div className="rd-page" data-receipt-document="">
      <div className="rd-frame">
        {watermark && <div className="rd-watermark">{watermark}</div>}
        <header className="rd-header">
          {logoSrc && <img className="rd-logo" src={logoSrc} alt="" />}
          <h1 className="rd-company">{displayName}</h1>
          <div className="rd-title">{data.title || 'RECEIPT'}</div>
          {institute?.address && <p className="rd-address">{institute.address}</p>}
          {registration && <p className="rd-cin">{registration}</p>}
          {contact && <p className="rd-contact">{contact}</p>}
        </header>

        <div className="rd-meta">
          <div>
            <span className="rd-meta-label">Receipt No:</span>
            <span className="rd-meta-value rd-number">{data.billNumber ?? 'DRAFT'}</span>
          </div>
          <div>
            <span className="rd-meta-label">Date:</span>
            <span className="rd-meta-value">{date(data.billDate)}</span>
          </div>
        </div>

        <div className="rd-fields">
          <Field label="Name of Student" value={data.payerName || '—'} />
          <Field label="Name of Course" value={data.courseName || '—'} />
          <Field label="Address" value={data.address || '—'} />
        </div>

        <table className="rd-table">
          <thead>
            <tr>
              <th className="rd-col-sno">S.No.</th>
              <th>Particulars</th>
              <th className="rd-col-amount">Amount ({currencySymbol})</th>
            </tr>
          </thead>
          <tbody>
            {FEE_HEADS.map((head, index) => (
              <tr key={head}>
                <td className="rd-col-sno">{index + 1}</td>
                <td>{FEE_HEAD_LABELS[head as FeeHead]}</td>
                <td className="rd-col-amount">{money(amountByHead.get(head) ?? 0)}</td>
              </tr>
            ))}
            <tr className="rd-total-row">
              <td colSpan={2} className="rd-total-label">TOTAL</td>
              <td className="rd-col-amount">{money(Number.isFinite(data.totalMinor) ? data.totalMinor : 0)}</td>
            </tr>
          </tbody>
        </table>

        <div className="rd-words">
          <span className="rd-small-label">Total Amount in Words</span>
          <span className="rd-words-value">{data.amountInWords || '—'}</span>
        </div>

        <div className="rd-payment">
          <div className="rd-payment-item">
            <span className="rd-small-label">Payment Method</span>
            <span className="rd-payment-value">{humanize(data.method)}</span>
          </div>
          <div className="rd-payment-item">
            <span className="rd-small-label">Transaction Reference</span>
            <span className="rd-payment-value">{data.referenceNumber || '—'}</span>
          </div>
        </div>

        {data.notes && (
          <div className="rd-words" style={{ marginTop: 8 }}>
            <span className="rd-small-label">Notes</span>
            <span>{data.notes}</span>
          </div>
        )}

        {termsLeft.length + termsRight.length > 0 && (
          <div className="rd-terms">
            <TermsColumn entries={termsLeft} />
            <TermsColumn entries={termsRight} />
          </div>
        )}

        <div className="rd-spacer" />

        <div className="rd-signs">
          <div className="rd-sign">
            <div className="rd-sign-area" />
            <div className="rd-sign-line">Candidate/Parents Signature</div>
            {institute?.signatoryName && <p className="rd-sign-name">&nbsp;</p>}
          </div>
          <div className="rd-sign">
            <div className="rd-sign-for">For {institute?.legalName || institute?.name || 'QAROO LEARNINGS INDIA PRIVATE LIMITED'}</div>
            <div className="rd-sign-area">
              {signatureSrc && <img className="rd-sign-img" src={signatureSrc} alt="" />}
            </div>
            <div className="rd-sign-line">Authorized Signatory</div>
            {institute?.signatoryName && <p className="rd-sign-name">{institute.signatoryName}</p>}
          </div>
        </div>

        <footer className="rd-footer">
          {note && <p className="rd-note">{note}</p>}
          <p className="rd-footnote">
            This is a computer-generated receipt.
            {data.verifyUrl ? ` Verify: ${data.verifyUrl}` : ''}
          </p>
        </footer>
      </div>
    </div>
  );
}

export const ReceiptTemplate = memo(ReceiptDocumentBase);

/** Scales the 794px A4 receipt template smoothly to fit its preview pane. */
export function ReceiptTemplatePreview({ data, institute }: { data: ReceiptTemplateData; institute: InstituteInfo | null }) {
  const outerRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [pageHeight, setPageHeight] = useState(RECEIPT_HEIGHT);

  useLayoutEffect(() => {
    const outer = outerRef.current;
    const page = pageRef.current;
    if (!outer || !page) return;
    const update = () => {
      const nextWidth = outer.clientWidth || RECEIPT_WIDTH;
      setScale(Math.min(1, nextWidth / RECEIPT_WIDTH));
      setPageHeight(page.offsetHeight || RECEIPT_HEIGHT);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(outer);
    observer.observe(page);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={outerRef} className="w-full min-w-0 overflow-hidden">
      <div
        className="mx-auto overflow-hidden rounded-sm shadow-[0_4px_24px_rgba(15,23,42,0.12)] ring-1 ring-slate-200"
        style={{ width: RECEIPT_WIDTH * scale, height: pageHeight * scale }}
      >
        <div ref={pageRef} style={{ width: RECEIPT_WIDTH, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          <ReceiptTemplate data={data} institute={institute} />
        </div>
      </div>
    </div>
  );
}
