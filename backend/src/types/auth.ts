import type { Role } from '../constants/roles';

/**
 * The authenticated principal attached to every protected request.
 * Loaded fresh from the database on each request (never trusted from the JWT body
 * alone) so role/status changes take effect immediately.
 */
export interface AuthUser {
  id: string;
  employeeCode: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  managerId: string | null;
  isActive: boolean;
}
