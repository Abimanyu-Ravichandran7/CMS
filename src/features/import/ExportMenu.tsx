import { useMutation } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/Menu';
import { fetchFile, saveBlob, toQuery } from '@/lib/api';
import { toastError } from '@/lib/forms';

export interface ExportMenuProps {
  /** Base API path, e.g. "/students/export". */
  endpoint: string;
  /** File prefix used when Content-Disposition header is missing. */
  fileBase: string;
  /** Optional list query filters (page & limit are stripped automatically). */
  query?: Record<string, unknown>;
  /** Scope hint shown inside menu items, e.g. "current filters" or "all rows". */
  scopeLabel?: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md';
}

export function ExportMenu({
  endpoint,
  fileBase,
  query,
  scopeLabel = 'current filters',
  variant = 'secondary',
  size = 'md',
}: ExportMenuProps) {
  const run = useMutation({
    mutationFn: (format: 'xlsx' | 'csv') =>
      fetchFile(`${endpoint}${toQuery({ ...query, page: undefined, limit: undefined, format })}`, {
        fallbackName: `${fileBase}.${format}`,
      }),
    onSuccess: saveBlob,
    onError: (e) => toastError(e),
  });

  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant={variant} size={size} loading={run.isPending}>
          <Download aria-hidden className="size-4" /> Export
        </Button>
      </MenuTrigger>
      <MenuContent>
        <MenuItem onSelect={() => run.mutate('xlsx')}>Excel (.xlsx), {scopeLabel}</MenuItem>
        <MenuItem onSelect={() => run.mutate('csv')}>CSV (.csv), {scopeLabel}</MenuItem>
      </MenuContent>
    </Menu>
  );
}
