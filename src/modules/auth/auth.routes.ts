import { Router } from 'express';
import { parse, unauthorized } from '../../lib/errors.js';
import { currentUser, requireAuth } from '../../middleware/auth.js';
import { authLimiter } from '../../middleware/rate-limit.js';
import * as auth from './auth.service.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from './auth.schemas.js';
import { REFRESH_COOKIE, clearSessionCookie, startSession } from './session.js';

export const authRouter = Router();

authRouter.post('/register', authLimiter, async (req, res) => {
  const user = await auth.register(parse(registerSchema, req.body));
  res.status(201).json(startSession(res, user));
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const { email, password } = parse(loginSchema, req.body);
  res.json(startSession(res, await auth.authenticate(email, password)));
});

authRouter.post('/refresh', (req, res) => {
  const user = auth.consumeRefreshToken(req.cookies[REFRESH_COOKIE]);
  if (!user) {
    clearSessionCookie(res);
    throw unauthorized('Session expired');
  }
  res.json(startSession(res, user));
});

authRouter.post('/logout', (req, res) => {
  auth.revokeRefreshToken(req.cookies[REFRESH_COOKIE]);
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.post('/forgot-password', authLimiter, (req, res) => {
  auth.requestPasswordReset(parse(forgotPasswordSchema, req.body).email);
  // Same response whether or not the account exists.
  res.status(204).end();
});

authRouter.post('/reset-password', authLimiter, async (req, res) => {
  const { token, password } = parse(resetPasswordSchema, req.body);
  await auth.resetPassword(token, password);
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: currentUser(req) });
});

authRouter.patch('/me', requireAuth, (req, res) => {
  const { name } = parse(updateProfileSchema, req.body);
  res.json({ user: auth.updateProfile(currentUser(req).id, name) });
});

authRouter.post('/change-password', requireAuth, authLimiter, async (req, res) => {
  const { currentPassword, newPassword } = parse(changePasswordSchema, req.body);
  const user = await auth.changePassword(currentUser(req).id, currentPassword, newPassword);
  // Other sessions were revoked; give this one a fresh refresh token.
  res.json(startSession(res, user));
});
