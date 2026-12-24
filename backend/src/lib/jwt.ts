import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export interface JwtPayload {
  sub: string; // employee _id
}

export function signAuthToken(employeeId: string): string {
  return jwt.sign({ sub: employeeId }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAuthToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}

export const AUTH_COOKIE_NAME = 'nw_token';

/** Cookie options: HTTP-only, SameSite=Lax, Secure in production. */
export function authCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.isProduction,
    path: '/',
    maxAge: 24 * 60 * 60 * 1000, // 1 day, aligned with JWT_EXPIRES_IN default
  };
}
