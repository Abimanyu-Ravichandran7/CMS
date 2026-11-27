import type { Permission } from '@ims/shared';
import { Checkbox } from '@/components/ui/Toggle';
import { PERMISSION_GROUPS } from './permissionGroups';

/**
 * Permissions grouped by area, with a select-all per group. Used by the staff
 * form and the Super Admin console. `locked` permissions show as ticked and
 * cannot be changed here (they come from a role); `only` limits the groups
 * shown (e.g. to one module's permissions).
 */
export function PermissionMatrix({
  value,
  onChange,
  disabled,
  locked = [],
  only,
}: {
  value: string[];
  onChange: (next: Permission[]) => void;
  disabled?: boolean;
  locked?: readonly string[];
  only?: readonly string[];
}) {
  const set = new Set(value);
  const fixed = new Set(locked);
  const toggle = (permission: Permission) => {
    const next = new Set(set);
    if (next.has(permission)) next.delete(permission);
    else next.add(permission);
    onChange([...next] as Permission[]);
  };
  const toggleGroup = (permissions: Permission[], on: boolean) => {
    const next = new Set(set);
    permissions.forEach((p) => (on ? next.add(p) : next.delete(p)));
    onChange([...next] as Permission[]);
  };
  const groups = PERMISSION_GROUPS.map((g) => ({ ...g, permissions: only ? g.permissions.filter((p) => only.includes(p.value)) : g.permissions })).filter((g) => g.permissions.length > 0);

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {groups.map((group) => {
        const values = group.permissions.map((p) => p.value).filter((p) => !fixed.has(p));
        const count = values.filter((p) => set.has(p)).length;
        return (
          <div key={group.key} className="rounded-control border bg-surface-sunken p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-fg">{group.label}</span>
              {values.length > 0 && (
                <Checkbox
                  aria-label={`All ${group.label} permissions`}
                  disabled={disabled}
                  checked={count === values.length ? true : count > 0 ? 'indeterminate' : false}
                  onCheckedChange={() => toggleGroup(values, count !== values.length)}
                />
              )}
            </div>
            <div className="space-y-1.5">
              {group.permissions.map((permission) => (
                <Checkbox
                  key={permission.value}
                  id={`perm-${permission.value}`}
                  disabled={disabled || fixed.has(permission.value)}
                  checked={fixed.has(permission.value) || set.has(permission.value)}
                  onCheckedChange={() => toggle(permission.value)}
                  label={
                    <span className="text-fg-muted">
                      {permission.label}
                      {fixed.has(permission.value) && <span className="ml-1 text-xs text-fg-subtle">(from role)</span>}
                    </span>
                  }
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
