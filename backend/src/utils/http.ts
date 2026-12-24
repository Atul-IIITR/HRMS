import type { Response, RequestHandler } from 'express';

/** Standard success envelope: { success: true, data } (+ optional meta for pagination). */
export function sendSuccess<T>(res: Response, data: T, statusCode = 200, meta?: unknown): void {
  res.status(statusCode).json(meta === undefined ? { success: true, data } : { success: true, data, meta });
}

/**
 * Wraps an async route handler so rejected promises flow to the centralized
 * error handler instead of crashing the process (no try/catch in every controller).
 */
export function asyncHandler(fn: RequestHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
