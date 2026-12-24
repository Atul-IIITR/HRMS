import rateLimit from 'express-rate-limit';
import { ApiError } from '../lib/api-error';

const handler = (message: string) => (_req: unknown, _res: unknown, next: (e: unknown) => void) =>
  next(ApiError.tooMany(message));

/** Protects the login endpoint from brute-force / credential-stuffing. */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: handler('Too many login attempts. Please try again in a few minutes.'),
});

/** Protects AI endpoints (and the provider budget) from abuse. */
export const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  handler: handler('Too many AI requests. Please slow down.'),
});
