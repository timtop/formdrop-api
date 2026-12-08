import type { CookieOptions, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { addMs, randomToken, sha256 } from '../../lib/crypto.js';
import type { User } from '../users/users.repository.js';
import { insertRefreshToken } from './tokens.repository.js';

export const REFRESH_COOKIE = 'fd_rt';

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.cookieSecure,
  sameSite: env.COOKIE_SAMESITE,
  domain: env.COOKIE_DOMAIN,
  path: '/api/auth',
};

export function signAccessToken(userId: number) {
  return jwt.sign({}, env.JWT_SECRET, {
    subject: String(userId),
    expiresIn: env.ACCESS_TOKEN_TTL_MINUTES * 60,
    algorithm: 'HS256',
  });
}

/** Returns the user id from a valid access token, or null. */
export function verifyAccessToken(token: string): number | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    return typeof payload === 'object' && payload.sub ? Number(payload.sub) : null;
  } catch {
    return null;
  }
}

/**
 * Issues a short-lived access token (returned in the body) and a refresh token
 * (httpOnly cookie, stored hashed, replaced on every refresh).
 */
export function startSession(res: Response, user: User) {
  const refreshToken = randomToken(48);
  const expires = addMs(env.REFRESH_TOKEN_TTL_DAYS * 864e5);
  insertRefreshToken(user.id, sha256(refreshToken), expires);
  res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieOptions, expires });
  return { user, accessToken: signAccessToken(user.id) };
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, cookieOptions);
}
