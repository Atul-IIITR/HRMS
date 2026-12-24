import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/http';
import { AUTH_COOKIE_NAME, authCookieOptions } from '../../lib/jwt';
import * as authService from './auth.service';

export async function login(req: Request, res: Response) {
  const { token, user } = await authService.login(req.body);
  res.cookie(AUTH_COOKIE_NAME, token, authCookieOptions());
  sendSuccess(res, { user });
}

export async function logout(_req: Request, res: Response) {
  res.clearCookie(AUTH_COOKIE_NAME, { ...authCookieOptions(), maxAge: undefined });
  sendSuccess(res, { message: 'Logged out.' });
}

export async function me(req: Request, res: Response) {
  // req.user is populated by the authenticate middleware (fresh from DB).
  sendSuccess(res, { user: req.user });
}
