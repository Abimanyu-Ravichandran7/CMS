import type { LeadIntegrationsConfigDto, LeadWebhookIngestResultDto } from '@ims/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronDown, ChevronRight, Copy, Eye, EyeOff, FileUp, FlaskConical, MailCheck, PhoneCall, RefreshCw, Trash2, Webhook } from 'lucide-react';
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

function GmailSyncCard({
  title,
  gmailId,
  badgeTone,
  description,
  fnName,
  scriptCode,
  copyLabel,
  testLabel,
  testing,
  onTest,
}: {
  title: string;
  gmailId: string;
  badgeTone: 'primary' | 'warning';
  description: string;
  fnName: string;
  scriptCode: string;
  copyLabel: string;
  testLabel: string;
  testing: boolean;
  onTest: () => void;
}) {
  const [showScript, setShowScript] = useState(false);
  const Icon = badgeTone === 'warning' ? PhoneCall : MailCheck;

  return (
    <div className="rounded-xl border border-primary/25 bg-primary-soft/15 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-fg">{title}</h3>
              <Badge tone={badgeTone}>{gmailId}</Badge>
            </div>
            <p className="text-xs text-fg-muted">{description}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyButton value={scriptCode} label={copyLabel} />
          <Button type="button" size="sm" variant="secondary" loading={testing} onClick={onTest}>
            <FlaskConical aria-hidden className="size-3.5" /> {testLabel}
          </Button>
        </div>
      </div>

      <ol className="list-decimal space-y-1 pl-5 text-xs text-fg-muted">
        <li>
          Sign into{' '}
          <a href="https://script.google.com" target="_blank" rel="noreferrer" className="font-medium text-primary underline">
            script.google.com
          </a>{' '}
          using <strong>{gmailId}</strong>.
        </li>
        <li>Click <strong>New project</strong>, paste the copied script, and Save (<code className="rounded bg-bg-subtle px-1 py-0.5 font-mono text-[11px]">Ctrl + S</code>).</li>
        <li>
          Run <code className="rounded bg-bg-subtle px-1 py-0.5 font-mono text-[11px]">{fnName}</code> once and grant Gmail access.
        </li>
        <li>
          Open <strong>Triggers</strong> (clock icon) → <strong>+ Add Trigger</strong> → Function:{' '}
          <code className="rounded bg-bg-subtle px-1 py-0.5 font-mono text-[11px]">{fnName}</code> · Event:{' '}
          <strong>Time-driven → Minutes timer → Every 5 minutes</strong>.
        </li>
      </ol>

      <div>
        <button
          type="button"
          className="text-xs font-medium text-primary hover:underline"
          onClick={() => setShowScript((s) => !s)}
        >
          {showScript ? 'Hide Apps Script code' : 'Preview Apps Script code'}
        </button>
        {showScript && (
          <pre className="mt-2 max-h-64 overflow-auto rounded-lg border bg-surface p-3 font-mono text-[11px] text-fg">
            {scriptCode}
          </pre>
        )}
      </div>
    </div>
  );
}

export function LeadIntegrationsPanel({ canRotate }: { canRotate: boolean }) {
  const queryClient = useQueryClient();
  const [showSecret, setShowSecret] = useState(false);
  const [showGmailSync, setShowGmailSync] = useState(false);

  const configQuery = useQuery({
    queryKey: ['settings', 'lead-integrations'],
    queryFn: () => api.get<LeadIntegrationsConfigDto>('/settings/lead-integrations'),
  });

  const rotate = useMutation({
    mutationFn: () => api.post<LeadIntegrationsConfigDto>('/settings/lead-integrations/rotate', {}),
    onSuccess: (next) => {
      queryClient.setQueryData(['settings', 'lead-integrations'], next);
      toast.success('Webhook secret rotated. Update Google Apps Script / Justdial with the new key.');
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

  const cleanup = useMutation({
    mutationFn: () => api.post<{ removed: number }>('/settings/lead-integrations/cleanup', {}),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['settings', 'lead-integrations'] });
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
      toast.success(
        res.removed > 0
          ? `Removed ${res.removed} non-lead Job Alert / Business Performance email entries`
          : 'No non-lead email alerts found',
      );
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
  const justdialRequestText = [
    'Hi Justdial Team,',
    'Please enable our Justdial Lead Push API / CRM Webhook integration so enquiries arrive in our CRM in real time (with caller name, mobile number, email, category, city, area, and leadid).',
    `Webhook URL (GET / POST): ${cfg.justdialWebhookUrl}`,
    'Thank you.',
  ].join('\n\n');

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-primary/25 bg-primary-soft/15 p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <Webhook aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <h3 className="text-sm font-semibold text-fg">Direct CRM Integration (No Email Tracking Needed)</h3>
              <p className="text-xs text-fg-muted">
                Capture real caller phone numbers and candidate details straight into <strong>Enquiries &amp; leads</strong> without syncing Gmail alert emails.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={testCapture.isPending && testCapture.variables === 'justdial'}
              onClick={() => testCapture.mutate('justdial')}
            >
              <FlaskConical aria-hidden className="size-3.5" /> Test Justdial Lead
            </Button>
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

        <div className="grid gap-3">
          <div className="rounded-lg border bg-surface p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-fg">1. Justdial Direct Lead Webhook (Real Phone Numbers Automatically)</span>
                <p className="text-xs text-fg-muted">
                  Paste this URL in your <strong>Justdial Client / Seller Panel → Lead API</strong>, or send the ready-made setup request to your Justdial Account Manager.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <CopyButton value={cfg.justdialWebhookUrl} label="Copy Justdial URL" />
                <CopyButton value={justdialRequestText} label="Copy Setup Message" />
              </div>
            </div>
            <p className="break-all rounded bg-bg-subtle/60 px-2.5 py-1.5 font-mono text-xs text-fg-muted">
              {showSecret ? cfg.justdialWebhookUrl : `${cfg.justdialWebhookUrl.split('?')[0]}?secret=••••••••••••••••`}
            </p>
          </div>

          <div className="rounded-lg border bg-surface p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-fg">2. Indeed Candidates (1-Click CSV Import or Automation Webhook)</span>
                <p className="text-xs text-fg-muted">
                  Export candidates CSV from <strong>Indeed for Employers</strong> and upload directly (auto-maps Name, Phone, Email, Job Title, Location), or connect Zapier / Pabbly / ATS via the endpoint below.
                </p>
              </div>
              <Link
                to="/leads?action=import"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-bg-subtle px-2.5 text-xs font-medium text-fg hover:bg-surface-raised"
              >
                <FileUp aria-hidden className="size-3.5" /> Import Indeed / Justdial CSV
              </Link>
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
      </div>

      <div className="rounded-xl border border-border bg-surface p-4 space-y-4">
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 text-left"
          onClick={() => setShowGmailSync((v) => !v)}
        >
          <div>
            <h3 className="text-sm font-semibold text-fg">Optional: Gmail Inbox Sync (Apps Script — Paused / Manual Opt-In)</h3>
            <p className="text-xs text-fg-muted">
              Indeed and Justdial notification emails mask personal phone numbers; use Direct Integration above whenever possible.
            </p>
          </div>
          {showGmailSync ? <ChevronDown aria-hidden className="size-4 text-fg-muted" /> : <ChevronRight aria-hidden className="size-4 text-fg-muted" />}
        </button>

        {showGmailSync && (
          <div className="space-y-4 pt-2">
            <GmailSyncCard
              title="Indeed Applications Sync (Indeed Only)"
              gmailId="qaroolearnings@gmail.com"
              badgeTone="primary"
              description="Syncs only Indeed applicant emails from qaroolearnings@gmail.com straight into Enquiries & leads every 5 minutes."
              fnName="syncIndeedApplicationsToQaroo"
              scriptCode={cfg.indeedAppsScriptCode}
              copyLabel="Copy Indeed Script"
              testLabel="Test Indeed Capture"
              testing={testCapture.isPending && testCapture.variables === 'indeed'}
              onTest={() => testCapture.mutate('indeed')}
            />

            <GmailSyncCard
              title="Justdial Enquiries Sync (Justdial Only)"
              gmailId="qarootech@gmail.com"
              badgeTone="warning"
              description="Syncs only Justdial enquiry emails from qarootech@gmail.com straight into Enquiries & leads every 5 minutes."
              fnName="syncJustdialLeadsToQaroo"
              scriptCode={cfg.justdialAppsScriptCode}
              copyLabel="Copy Justdial Script"
              testLabel="Test Justdial Lead"
              testing={testCapture.isPending && testCapture.variables === 'justdial'}
              onTest={() => testCapture.mutate('justdial')}
            />
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-fg">Recent auto-captured leads</h3>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={cleanup.isPending}
              onClick={() => cleanup.mutate()}
            >
              <Trash2 aria-hidden className="size-3.5" /> Clean up non-lead alerts
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => void configQuery.refetch()}>
              <RefreshCw aria-hidden className="size-3.5" /> Refresh
            </Button>
          </div>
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
