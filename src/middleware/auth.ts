import type { NextFunction, Request, Response } from 'express';
import { unauthorized } from '../lib/errors.js';
import { verifyAccessToken } from '../modules/auth/session.js';
import { findUserById, publicUser, type User } from '../modules/users/users.repository.js';

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.get('authorization');
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw unauthorized();
  const userId = verifyAccessToken(token);
  const user = userId ? findUserById(userId) : undefined;
  if (!user) throw unauthorized('Invalid or expired token');
  req.user = publicUser(user);
  next();
}

/** The user set by `requireAuth`. Only call this in routes behind it. */
export function currentUser(req: Request): User {
  if (!req.user) throw unauthorized();
  return req.user;
}
