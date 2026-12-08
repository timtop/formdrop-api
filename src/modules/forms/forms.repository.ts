import { all, one, run, type Param } from '../../db/index.js';
import { nowIso } from '../../lib/crypto.js';

export interface FormRow {
  id: number;
  user_id: number;
  hashid: string;
  name: string;
  notify_email: string | null;
  redirect_url: string | null;
  allowed_domain: string | null;
  honeypot_enabled: number;
  disabled: number;
  created_at: string;
  updated_at: string;
}

interface FormRowWithStats extends FormRow {
  submission_count: number;
  spam_count: number;
  last_submission_at: string | null;
}

export interface Form {
  hashid: string;
  name: string;
  notifyEmail: string | null;
  redirectUrl: string | null;
  allowedDomain: string | null;
  honeypotEnabled: boolean;
  disabled: boolean;
  submissionCount: number;
  spamCount: number;
  lastSubmissionAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const SELECT_WITH_STATS = `
  SELECT f.*,
    (SELECT COUNT(*) FROM submissions s WHERE s.form_id = f.id AND s.spam = 0) AS submission_count,
    (SELECT COUNT(*) FROM submissions s WHERE s.form_id = f.id AND s.spam = 1) AS spam_count,
    (SELECT MAX(created_at) FROM submissions s WHERE s.form_id = f.id AND s.spam = 0) AS last_submission_at
  FROM forms f`;

const toForm = (r: FormRowWithStats): Form => ({
  hashid: r.hashid,
  name: r.name,
  notifyEmail: r.notify_email,
  redirectUrl: r.redirect_url,
  allowedDomain: r.allowed_domain,
  honeypotEnabled: !!r.honeypot_enabled,
  disabled: !!r.disabled,
  submissionCount: r.submission_count,
  spamCount: r.spam_count,
  lastSubmissionAt: r.last_submission_at,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export function listFormsForUser(userId: number) {
  return all<FormRowWithStats>(`${SELECT_WITH_STATS} WHERE f.user_id = ? ORDER BY f.created_at DESC, f.id DESC`, userId).map(toForm);
}

export function findFormForUser(hashid: string, userId: number) {
  const row = one<FormRowWithStats>(`${SELECT_WITH_STATS} WHERE f.hashid = ? AND f.user_id = ?`, hashid, userId);
  return row && { id: row.id, form: toForm(row) };
}

/** Raw row lookup for the public submission endpoint. */
export const findFormRowByHashid = (hashid: string) => one<FormRow>('SELECT * FROM forms WHERE hashid = ?', hashid);

export const hashidExists = (hashid: string) => !!one('SELECT 1 FROM forms WHERE hashid = ?', hashid);

export function insertForm(input: { userId: number; hashid: string; name: string; notifyEmail: string | null }) {
  run('INSERT INTO forms (user_id, hashid, name, notify_email) VALUES (?, ?, ?, ?)', input.userId, input.hashid, input.name, input.notifyEmail);
}

const COLUMNS = {
  name: 'name',
  notifyEmail: 'notify_email',
  redirectUrl: 'redirect_url',
  allowedDomain: 'allowed_domain',
  honeypotEnabled: 'honeypot_enabled',
  disabled: 'disabled',
} as const;

export type FormUpdate = Partial<{
  name: string;
  notifyEmail: string | null;
  redirectUrl: string | null;
  allowedDomain: string | null;
  honeypotEnabled: boolean;
  disabled: boolean;
}>;

export function updateForm(id: number, changes: FormUpdate) {
  const entries = Object.entries(changes).filter(([, v]) => v !== undefined) as [keyof FormUpdate, unknown][];
  if (!entries.length) return;
  const sets = entries.map(([k]) => `${COLUMNS[k]} = ?`);
  const values = entries.map(([, v]) => (typeof v === 'boolean' ? Number(v) : v) as Param);
  run(`UPDATE forms SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`, ...values, nowIso(), id);
}

export const deleteForm = (id: number) => run('DELETE FROM forms WHERE id = ?', id);
