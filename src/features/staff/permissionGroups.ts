import { PERMISSION_ACTION_LABELS, PERMISSION_GROUP_LABELS, PERMISSIONS, type Permission } from '@ims/shared';

export { permissionLabel } from '@ims/shared';

export interface PermissionGroup {
  key: string;
  label: string;
  permissions: { value: Permission; label: string }[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = Object.entries(
  PERMISSIONS.reduce<Record<string, Permission[]>>((groups, permission) => {
    const [resource] = permission.split(':') as [string];
    (groups[resource] ??= []).push(permission);
    return groups;
  }, {}),
).map(([key, permissions]) => ({
  key,
  label: PERMISSION_GROUP_LABELS[key] ?? key,
  permissions: permissions.map((value) => ({ value, label: PERMISSION_ACTION_LABELS[value.split(':')[1]!] ?? value })),
}));

/** A readable random password that satisfies the policy (letters + digits, 14 chars). */
export function generateTemporaryPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(14);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]!);
  // Guarantee at least one digit and one letter.
  chars[3] = String(2 + (bytes[3]! % 8));
  chars[9] = 'K';
  return `${chars.slice(0, 7).join('')}-${chars.slice(7).join('')}`;
}
