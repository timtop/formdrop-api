import { one, run } from '../../db/index.js';
import { nowIso } from '../../lib/crypto.js';

interface TokenRow {
  id: number;
  user_id: number;
  token_hash: string;
  expires_at: string;
  used_at?: string | null;
}

// Refresh tokens ------------------------------------------------------------

export function insertRefreshToken(userId: number, tokenHash: string, expiresAt: Date) {
  run('INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)', userId, tokenHash, expiresAt.toISOString());
}

export const findRefreshToken = (tokenHash: string) =>
  one<TokenRow>('SELECT * FROM refresh_tokens WHERE token_hash = ?', tokenHash);

export const deleteRefreshToken = (tokenHash: string) => run('DELETE FROM refresh_tokens WHERE token_hash = ?', tokenHash);

export const deleteRefreshTokensForUser = (userId: number) => run('DELETE FROM refresh_tokens WHERE user_id = ?', userId);

// Password resets -----------------------------------------------------------

export function insertPasswordReset(userId: number, tokenHash: string, expiresAt: Date) {
  run('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)', userId, tokenHash, expiresAt.toISOString());
}

export const findPasswordReset = (tokenHash: string) =>
  one<TokenRow>('SELECT * FROM password_resets WHERE token_hash = ?', tokenHash);

export const markPasswordResetUsed = (id: number) => run('UPDATE password_resets SET used_at = ? WHERE id = ?', nowIso(), id);

// Housekeeping --------------------------------------------------------------

export function deleteExpiredTokens() {
  const now = nowIso();
  const a = run('DELETE FROM refresh_tokens WHERE expires_at < ?', now).changes;
  const b = run('DELETE FROM password_resets WHERE expires_at < ? OR used_at IS NOT NULL', now).changes;
  return Number(a) + Number(b);
}
