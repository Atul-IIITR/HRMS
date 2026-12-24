/**
 * The three supported roles. Defined centrally so authorization, seeding,
 * validation and the frontend all agree on one source of truth.
 */
export const ROLES = {
  HR_ADMIN: 'HR_ADMIN',
  MANAGER: 'MANAGER',
  EMPLOYEE: 'EMPLOYEE',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ALL_ROLES: Role[] = Object.values(ROLES);

/** Roles that are allowed to be set as another employee's manager. */
export const MANAGER_ELIGIBLE_ROLES: Role[] = [ROLES.HR_ADMIN, ROLES.MANAGER];
