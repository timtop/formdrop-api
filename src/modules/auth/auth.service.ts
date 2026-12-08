import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';
import { transaction } from '../../db/index.js';
import { addMs, randomToken, sha256 } from '../../lib/crypto.js';
import { conflict, unauthorized, unprocessable } from '../../lib/errors.js';
import { sendMailInBackground } from '../../lib/mailer.js';
import { passwordReset } from '../../emails/templates.js';
import {
  createUser,
  findUserByEmail,
  findUserById,
  publicUser,
  updateUserName,
  updateUserPassword,
  type User,
} from '../users/users.repository.js';
import {
  deleteRefreshToken,
  deleteRefreshTokensForUser,
  findPasswordReset,
  findRefreshToken,
  insertPasswordReset,
  markPasswordResetUsed,
} from './tokens.repository.js';

const BCRYPT_ROUNDS = env.isTest ? 4 : 12;
const RESET_TTL_MINUTES = 60;
// Compared against when the email is unknown, so response time doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('dummy-password', BCRYPT_ROUNDS);

export async function register(input: { email: string; password: string; name?: string | null }): Promise<User> {
  if (findUserByEmail(input.email)) throw conflict('An account with that email already exists');
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  return publicUser(createUser({ email: input.email, name: input.name ?? null, passwordHash }));
}

export async function authenticate(email: string, password: string): Promise<User> {
  const user = findUserByEmail(email);
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw unauthorized('Invalid email or password');
  return publicUser(user);
}

/** Consumes a refresh token and returns its user, or null if it is unknown or expired. */
export function consumeRefreshToken(token: string | undefined): User | null {
  if (!token) return null;
  const hash = sha256(token);
  const row = findRefreshToken(hash);
  if (!row) return null;
  deleteRefreshToken(hash);
  if (new Date(row.expires_at) < new Date()) return null;
  const user = findUserById(row.user_id);
  return user ? publicUser(user) : null;
}

export function revokeRefreshToken(token: string | undefined) {
  if (token) deleteRefreshToken(sha256(token));
}

export function requestPasswordReset(email: string) {
  const user = findUserByEmail(email);
  if (!user) return;
  const token = randomToken(32);
  insertPasswordReset(user.id, sha256(token), addMs(RESET_TTL_MINUTES * 60_000));
  const resetUrl = new URL('/reset-password', env.APP_URL);
  resetUrl.searchParams.set('token', token);
  sendMailInBackground({ to: user.email, ...passwordReset({ resetUrl: resetUrl.toString(), expiresInMinutes: RESET_TTL_MINUTES }) });
}

export async function resetPassword(token: string, password: string) {
  const row = findPasswordReset(sha256(token));
  if (!row || row.used_at || new Date(row.expires_at) < new Date()) {
    throw unprocessable('This reset link is invalid or has expired');
  }
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  transaction(() => {
    updateUserPassword(row.user_id, passwordHash);
    markPasswordResetUsed(row.id);
    // Sign out every device.
    deleteRefreshTokensForUser(row.user_id);
  });
}

export async function changePassword(userId: number, currentPassword: string, newPassword: string) {
  const user = findUserById(userId);
  if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw unprocessable('Current password is incorrect');
  }
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  transaction(() => {
    updateUserPassword(userId, passwordHash);
    deleteRefreshTokensForUser(userId);
  });
  return publicUser(user);
}

export const updateProfile = (userId: number, name: string | null) => publicUser(updateUserName(userId, name));
