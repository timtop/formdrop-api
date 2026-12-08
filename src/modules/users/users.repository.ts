import { one, run } from '../../db/index.js';
import { nowIso } from '../../lib/crypto.js';

interface UserRow {
  id: number;
  email: string;
  name: string | null;
  password_hash: string;
  created_at: string;
}

export interface User {
  id: number;
  email: string;
  name: string | null;
  createdAt: string;
}

export interface UserWithPassword extends User {
  passwordHash: string;
}

const toUser = (r: UserRow): UserWithPassword => ({
  id: r.id,
  email: r.email,
  name: r.name,
  createdAt: r.created_at,
  passwordHash: r.password_hash,
});

/** Drops the password hash before a user leaves the service layer. */
export const publicUser = ({ passwordHash: _, ...user }: UserWithPassword): User => user;

export function findUserById(id: number) {
  const row = one<UserRow>('SELECT * FROM users WHERE id = ?', id);
  return row && toUser(row);
}

export function findUserByEmail(email: string) {
  const row = one<UserRow>('SELECT * FROM users WHERE email = ?', email);
  return row && toUser(row);
}

export function createUser(input: { email: string; name: string | null; passwordHash: string }) {
  const { lastInsertRowid } = run(
    'INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)',
    input.email,
    input.name,
    input.passwordHash,
  );
  return findUserById(Number(lastInsertRowid))!;
}

export function updateUserName(id: number, name: string | null) {
  run('UPDATE users SET name = ?, updated_at = ? WHERE id = ?', name, nowIso(), id);
  return findUserById(id)!;
}

export function updateUserPassword(id: number, passwordHash: string) {
  run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', passwordHash, nowIso(), id);
}
