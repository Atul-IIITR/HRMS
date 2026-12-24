import type { AuthUser } from './auth';

// Augment Express' Request with the authenticated user set by the authenticate middleware.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
