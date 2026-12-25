import type { Role } from '../types';

/**
 * Single source of truth for the three roles on the frontend.
 * Order is least-privileged first, so dropdowns default to EMPLOYEE — a safe
 * default when adding a new hire. Keep this in sync with the backend `ALL_ROLES`.
 */
export const ROLES = ['EMPLOYEE', 'MANAGER', 'HR_ADMIN'] as const satisfies readonly Role[];

/** Human-friendly labels shown in the UI. */
export const ROLE_LABELS: Record<Role, string> = {
  HR_ADMIN: 'HR Admin',
  MANAGER: 'Manager',
  EMPLOYEE: 'Employee',
};

/** Ready-to-render { value, label } options for any <select> dropdown. */
export const ROLE_OPTIONS: { value: Role; label: string }[] = ROLES.map((value) => ({
  value,
  label: ROLE_LABELS[value],
}));
