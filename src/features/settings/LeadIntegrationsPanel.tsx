import type { LeadIntegrationsConfigDto, LeadWebhookIngestResultDto } from '@ims/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Eye, EyeOff, FlaskConical, MailCheck, RefreshCw, Webhook } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { api } from '@/lib/api';
import { toastError } from '@/lib/forms';
import { dateTime } from '@/utils/format';

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="secondary"
      onClick={() => {
        void navigator.clipboard.writeText(value);
        setCopied(true);
        toast.success(`${label} copied`);
        setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? <Check aria-hidden className="size-3.5 text-success" /> : <Copy aria-hidden className="size-3.5" />}
      {copied ? 'Copied' : label}
    </Button>
  );
}

export function LeadIntegrationsPanel({ canRotate }: { canRotate: boolean }) {
  const queryClient = useQueryClient();
  const [showSecret, setShowSecret] = useState(false);
  const [showScript, setShowScript] = useState(false);

  const configQuery = useQuery({
    queryKey: ['settings', 'lead-integrations'],
    queryFn: () => api.get<LeadIntegrationsConfigDto>('/settings/lead-integrations'),
  });

  const rotate = useMutation({
    mutationFn: () => api.post<LeadIntegrationsConfigDto>('/settings/lead-integrations/rotate', {}),
    onSuccess: (next) => {
      queryClient.setQueryData(['settings', 'lead-integrations'], next);
      toast.success('Webhook secret rotated. Update Justdial / Google Apps Script with the new key.');
    },
    onError: (e) => toastError(e),
  });

  const testCapture = useMutation({
    mutationFn: (provider: 'justdial' | 'indeed') =>
      api.post<LeadWebhookIngestResultDto>('/settings/lead-integrations/test', { provider }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['settings', 'lead-integrations'] });
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
      toast.success(`Test ${res.sourceName} lead created: ${res.name}`);
    },
    onError: (e) => toastError(e),
  });

  if (configQuery.isPending) {
    return <p className="text-sm text-fg-muted">Loading Justdial &amp; Indeed integration settings…</p>;
  }
  if (configQuery.isError || !configQuery.data) {
    return (
      <div className="rounded-lg border border-danger/30 bg-danger-soft p-4 text-sm text-danger">
        Could not load webhook configuration.
      </div>
    );
  }

  const cfg = configQuery.data;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-primary/25 bg-primary-soft/15 p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <MailCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <h3 className="text-sm font-semibold text-fg">
                Automatic Gmail Sync (Indeed Applications + Justdial Alert Emails)
              </h3>
              <p className="text-xs text-fg-muted">
                Automatically reads new Indeed applicant emails and Justdial lead emails every 5 minutes and adds them straight into <strong>Enquiries &amp; leads</strong> (free, no Zapier/paid tool needed).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <CopyButton value={cfg.appsScriptCode} label="Copy Apps Script" />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={testCapture.isPending && testCapture.variables === 'indeed'}
              onClick={() => testCapture.mutate('indeed')}
            >
              <FlaskConical aria-hidden className="size-3.5" /> Test Indeed Capture
            </Button>
          </div>
        </div>

        <ol className="list-decimal space-y-1 pl-5 text-xs text-fg-muted">
          <li>
            Open{' '}
            <a href="https://script.google.com" target="_blank" rel="noreferrer" className="font-medium text-primary underline">
              script.google.com
            </a>{' '}
            while signed into the Gmail inbox where you receive Indeed &amp; Justdial emails.
          </li>
          <li>Click <strong>New project</strong>, paste the copied Google Apps Script code, and Save.</li>
          <li>
            Run <code className="rounded bg-bg-subtle px-1 py-0.5 font-mono text-[11px]">syncQarooLeadsAndApplications</code> once to grant Gmail permission.
          </li>
          <li>
            Open <strong>Triggers</strong> (clock icon) → <strong>Add Trigger</strong> → Function:{' '}
            <code className="rounded bg-bg-subtle px-1 py-0.5 font-mono text-[11px]">syncQarooLeadsAndApplications</code> · Event:{' '}
            <strong>Time-driven → Every 5 minutes</strong>.
          </li>
        </ol>

        <div>
          <button
            type="button"
            className="text-xs font-medium text-primary hover:underline"
            onClick={() => setShowScript((s) => !s)}
          >
            {showScript ? 'Hide Google Apps Script code' : 'Preview Google Apps Script code'}
          </button>
          {showScript && (
            <pre className="mt-2 max-h-64 overflow-auto rounded-lg border bg-surface p-3 font-mono text-[11px] text-fg">
              {cfg.appsScriptCode}
            </pre>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <Webhook aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <h3 className="text-sm font-semibold text-fg">Direct Webhook URLs (Justdial Lead API, Zapier, Make, Pabbly)</h3>
              <p className="text-xs text-fg-muted">
                Paste the Justdial URL directly into your Justdial Seller/Client Panel to receive enquiries instantly (supports GET &amp; POST). For Zapier/Pabbly/Indeed webhooks, send header{' '}
                <code className="rounded bg-bg-subtle px-1 py-0.5 font-mono text-[11px]">X-Webhook-Secret</code>.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={testCapture.isPending && testCapture.variables === 'justdial'}
            onClick={() => testCapture.mutate('justdial')}
          >
            <FlaskConical aria-hidden className="size-3.5" /> Test Justdial Lead
          </Button>
        </div>

        <div className="grid gap-3">
          <div className="rounded-lg border bg-bg-subtle/40 p-3 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-fg">Justdial Lead Webhook URL (includes secret)</span>
              <CopyButton value={cfg.justdialWebhookUrl} label="Copy Justdial URL" />
            </div>
            <p className="break-all font-mono text-xs text-fg-muted">
              {showSecret ? cfg.justdialWebhookUrl : `${cfg.justdialWebhookUrl.split('?')[0]}?secret=••••••••••••••••`}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border bg-bg-subtle/40 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-fg">Indeed Webhook Endpoint (POST)</span>
                <CopyButton value={cfg.indeedWebhookUrl} label="Copy URL" />
              </div>
              <p className="break-all font-mono text-xs text-fg-muted">{cfg.indeedWebhookUrl}</p>
            </div>

            <div className="rounded-lg border bg-bg-subtle/40 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-fg">Webhook Secret (X-Webhook-Secret)</span>
                <div className="flex items-center gap-1.5">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setShowSecret((s) => !s)}>
                    {showSecret ? <EyeOff aria-hidden className="size-3.5" /> : <Eye aria-hidden className="size-3.5" />}
                  </Button>
                  <CopyButton value={cfg.secret} label="Copy key" />
                  {canRotate && (
                    <Button type="button" size="sm" variant="ghost" loading={rotate.isPending} onClick={() => rotate.mutate()}>
                      <RefreshCw aria-hidden className="size-3.5" /> Rotate
                    </Button>
                  )}
                </div>
              </div>
              <p className="font-mono text-xs text-fg-muted">
                {showSecret ? cfg.secret : '••••••••••••••••••••••••'}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-fg">Recent auto-captured leads</h3>
          <Button type="button" size="sm" variant="ghost" onClick={() => void configQuery.refetch()}>
            <RefreshCw aria-hidden className="size-3.5" /> Refresh
          </Button>
        </div>

        {cfg.recentActivity.length === 0 ? (
          <p className="rounded-lg border border-dashed p-4 text-xs text-fg-muted">
            No leads captured via webhook yet. Click <strong>Test Indeed Capture</strong> or <strong>Test Justdial Lead</strong> above to verify end-to-end delivery.
          </p>
        ) : (
          <div className="overflow-auto rounded-lg border">
            <table className="w-full text-xs">
              <thead className="bg-bg-subtle text-left text-fg-muted">
                <tr>
                  <th className="px-3 py-2">Source</th>
                  <th className="px-3 py-2">Activity</th>
                  <th className="px-3 py-2">Time</th>
                  <th className="px-3 py-2 text-right">Lead</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-surface">
                {cfg.recentActivity.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2">
                      <Badge tone={item.provider === 'justdial' ? 'warning' : item.provider === 'indeed' ? 'primary' : 'neutral'}>
                        {item.provider === 'justdial' ? 'Justdial' : item.provider === 'indeed' ? 'Indeed' : 'Webhook'}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-fg">{item.summary}</td>
                    <td className="px-3 py-2 text-fg-subtle">{dateTime(item.occurredAt)}</td>
                    <td className="px-3 py-2 text-right">
                      {item.leadId ? (
                        <Link to={`/leads?lead=${item.leadId}`} className="font-medium text-primary hover:underline">
                          Open lead
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
