/**
 * Help & requests: everyone's line to the Super Admin.
 *
 * Office staff and faculty can send a message, ask for a permission (or a
 * switched-off module), ask for technical support, or make an
 * administrative request. Students and candidates can open support
 * requests. Each request keeps its whole conversation and status here.
 * The Super Admin answers from the console inbox, so an owner opening this
 * page is taken there.
 */

import {
  MODULE_LABELS,
  MODULES,
  OWNER_GRANTED_PERMISSIONS,
  PERMISSIONS,
  PORTAL_REQUEST_TYPES,
  REQUEST_TYPE_LABELS,
  REQUEST_TYPES,
  permissionLabel,
  type Module,
  type Permission,
  type RequestType,
} from '@ims/shared';
import { LifeBuoy, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { DialogContent, DialogRoot } from '@/components/ui/Dialog';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/Feedback';
import { Field } from '@/components/ui/Field';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { PageHeader } from '@/components/ui/PageHeader';
import { SegmentedItem, SegmentedList } from '@/components/ui/Segmented';
import { api } from '@/lib/api';
import { useAction, useFieldErrors } from '../campus/api';
import { useMyRequests, type RequestDetailDto } from './api';
import { RequestList } from './RequestList';
import { RequestThread } from './RequestThread';

const TYPE_HINTS: Record<RequestType, string> = {
  message: 'A question or a note for the Super Admin.',
  permission: 'Access you need for your work. The Super Admin approves or rejects it; an approval takes effect at once.',
  support: 'Something is not working, or you cannot find how to do something.',
  administrative: 'Anything about your account or records that the Super Admin must change or decide.',
};

function NewRequestDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: string) => void }) {
  const { accountType, can } = useAuth();
  const portal = accountType === 'student' || accountType === 'candidate';
  const types = portal ? PORTAL_REQUEST_TYPES : REQUEST_TYPES;
  const fields = useFieldErrors();
  const blank = { type: types[0]! as RequestType, module: 'crm' as Module, ask: 'permission' as 'permission' | 'module', requestedPermission: '', requestedModule: '', subject: '', body: '' };
  const [form, setForm] = useState(blank);
  useEffect(() => {
    if (open) {
      fields.clear();
      setForm(blank);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Permissions this person does not have yet (owner-granted ones can still be asked for).
  const missing = PERMISSIONS.filter((p) => !can(p));
  const save = useAction(
    () =>
      api.post<RequestDetailDto>('/requests', {
        type: form.type,
        subject: form.subject,
        body: form.body,
        ...(portal ? {} : { module: form.module }),
        ...(form.type === 'permission' ? (form.ask === 'permission' ? { requestedPermission: form.requestedPermission || undefined } : { requestedModule: form.requestedModule || undefined }) : {}),
      }),
    { invalidate: [['requests']], success: 'Request sent to the Super Admin', onDone: (r) => { onOpenChange(false); onCreated(r.id); }, silentErrors: true },
  );
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={portal ? 'Ask for help' : 'New request'}
        description={portal ? 'Your message goes to the institute’s Super Admin. You will be notified of the reply.' : 'It goes to the Super Admin. You are notified of every reply and decision.'}
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button loading={save.isPending} onClick={() => save.mutate(undefined, { onError: fields.capture })}>Send</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {!portal && (
            <>
              <Field label="Kind of request" hint={TYPE_HINTS[form.type]} className="sm:col-span-2" error={fields.errors.type}>
                <Select value={form.type} onChange={(e) => set('type', e.target.value as RequestType)} options={types.map((t) => ({ value: t, label: REQUEST_TYPE_LABELS[t] }))} />
              </Field>
              {form.type === 'permission' ? (
                <>
                  <Field label="I need">
                    <Select value={form.ask} onChange={(e) => set('ask', e.target.value as 'permission' | 'module')} options={[{ value: 'permission', label: 'A permission' }, { value: 'module', label: 'A switched-off module back' }]} />
                  </Field>
                  {form.ask === 'permission' ? (
                    <Field label="Permission" required error={fields.errors.requestedPermission}>
                      <Select
                        value={form.requestedPermission}
                        onChange={(e) => set('requestedPermission', e.target.value)}
                        placeholder="Choose…"
                        options={missing.map((p: Permission) => ({ value: p, label: `${permissionLabel(p)}${OWNER_GRANTED_PERMISSIONS.includes(p) ? ' (owner grants only)' : ''}` }))}
                      />
                    </Field>
                  ) : (
                    <Field label="Module" required error={fields.errors.requestedModule}>
                      <Select value={form.requestedModule} onChange={(e) => set('requestedModule', e.target.value)} placeholder="Choose…" options={MODULES.filter((m) => m !== 'admin').map((m) => ({ value: m, label: MODULE_LABELS[m] }))} />
                    </Field>
                  )}
                </>
              ) : (
                <Field label="About" className="sm:col-span-2" error={fields.errors.module}>
                  <Select value={form.module} onChange={(e) => set('module', e.target.value as Module)} options={MODULES.map((m) => ({ value: m, label: MODULE_LABELS[m] }))} />
                </Field>
              )}
            </>
          )}
          <Field label="Subject" required className="sm:col-span-2" error={fields.errors.subject}>
            <Input value={form.subject} onChange={(e) => set('subject', e.target.value)} maxLength={200} placeholder={portal ? 'e.g. My assessment link does not open' : 'A few words'} />
          </Field>
          <Field label="Message" required className="sm:col-span-2" error={fields.errors.body}>
            <Textarea rows={5} value={form.body} onChange={(e) => set('body', e.target.value)} maxLength={5000} placeholder="What happened, what you need, and anything that helps." />
          </Field>
        </div>
      </DialogContent>
    </DialogRoot>
  );
}

export function RequestsPage() {
  const { isOwner, accountType } = useAuth();
  const [params, setParams] = useSearchParams();
  const [scope, setScope] = useState<'active' | 'all'>('all');
  const [creating, setCreating] = useState(false);
  const selected = params.get('request');
  const list = useMyRequests({ status: scope === 'active' ? 'active' : '', limit: '100' });
  const portal = accountType === 'student' || accountType === 'candidate';

  // The Super Admin answers from the console inbox.
  if (isOwner) return <Navigate to={`/console?tab=inbox${selected ? `&request=${selected}` : ''}`} replace />;

  const select = (id: string | null) => setParams(id ? { request: id } : {}, { replace: false });

  return (
    <div className="space-y-6">
      <PageHeader
        title={portal ? 'Help & support' : 'Help & requests'}
        description={portal ? 'Ask the institute for help. Replies appear here and in your notifications.' : 'Message the Super Admin, ask for access or a module, report a problem, or make an administrative request.'}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden className="size-4" /> {portal ? 'Ask for help' : 'New request'}
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card>
          <CardContent className="space-y-3 pt-4">
            <SegmentedList label="Which requests" className="flex w-fit gap-1 rounded-control border bg-surface p-1">
              <SegmentedItem selected={scope === 'all'} onClick={() => setScope('all')}>All</SegmentedItem>
              <SegmentedItem selected={scope === 'active'} onClick={() => setScope('active')}>Still open</SegmentedItem>
            </SegmentedList>
            {list.isPending ? (
              <LoadingBlock />
            ) : list.isError ? (
              <ErrorState error={list.error} onRetry={() => void list.refetch()} />
            ) : list.data.items.length === 0 ? (
              <EmptyState icon={LifeBuoy} title="No requests yet" description={portal ? 'Ask for help whenever something is not working.' : 'Your messages and requests to the Super Admin appear here.'} compact />
            ) : (
              <RequestList items={list.data.items} selected={selected} onSelect={select} />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            {selected ? <RequestThread key={selected} id={selected} /> : <EmptyState icon={LifeBuoy} title="Choose a request" description="Its conversation and status appear here." compact />}
          </CardContent>
        </Card>
      </div>
      <NewRequestDialog open={creating} onOpenChange={setCreating} onCreated={(id) => select(id)} />
    </div>
  );
}
