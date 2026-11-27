/**
 * The Super Admin's inbox (a console tab): every request from staff,
 * faculty, students and candidates, filtered by status, type, module and
 * unread, with the conversation and the decision buttons beside it.
 */

import { MODULE_LABELS, MODULES, REQUEST_STATUS_LABELS, REQUEST_STATUSES, REQUEST_TYPE_LABELS, REQUEST_TYPES } from '@ims/shared';
import { Inbox } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { Card, CardContent } from '@/components/ui/Card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Input';
import { Checkbox } from '@/components/ui/Toggle';
import { useInbox } from './api';
import { RequestList } from './RequestList';
import { RequestThread } from './RequestThread';

export function InboxPanel({ selected, onSelect }: { selected: string | null; onSelect: (id: string | null) => void }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [type, setType] = useState('');
  const [module, setModule] = useState('');
  const [unread, setUnread] = useState(false);
  const term = useDeferredValue(search.trim());
  const inbox = useInbox({ search: term, status, type, module, unread: unread ? 'true' : '', limit: '100' });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input aria-label="Search requests" placeholder="Subject, name or email" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: 'active', label: 'Needs action' }, { value: '', label: 'Every status' }, ...REQUEST_STATUSES.map((s) => ({ value: s, label: REQUEST_STATUS_LABELS[s] }))]} />
        <Select aria-label="Type" value={type} onChange={(e) => setType(e.target.value)} options={[{ value: '', label: 'Every type' }, ...REQUEST_TYPES.map((t) => ({ value: t, label: REQUEST_TYPE_LABELS[t] }))]} />
        <Select aria-label="Module" value={module} onChange={(e) => setModule(e.target.value)} options={[{ value: '', label: 'Every module' }, ...MODULES.map((m) => ({ value: m, label: MODULE_LABELS[m] }))]} />
        <Checkbox id="inbox-unread" checked={unread} onCheckedChange={(v) => setUnread(v === true)} label="Unread only" />
        {inbox.data && <span className="text-sm text-fg-muted">{inbox.data.total} shown · {inbox.data.unread} unread</span>}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div>
          {inbox.isPending ? (
            <LoadingBlock />
          ) : inbox.isError ? (
            <ErrorState error={inbox.error} onRetry={() => void inbox.refetch()} />
          ) : inbox.data.items.length === 0 ? (
            <EmptyState icon={Inbox} title="Nothing here" description={status === 'active' ? 'No request is waiting for you.' : 'No request matches these filters.'} compact />
          ) : (
            <RequestList items={inbox.data.items} selected={selected} onSelect={onSelect} showRequester />
          )}
        </div>
        <Card>
          <CardContent className="pt-4">
            {selected ? <RequestThread key={selected} id={selected} asSuperAdmin /> : <EmptyState icon={Inbox} title="Choose a request" description="Read it, reply, and approve, reject or resolve it here." compact />}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
