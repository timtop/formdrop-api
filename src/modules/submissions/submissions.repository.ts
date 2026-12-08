import { all, one, run } from '../../db/index.js';

interface SubmissionRow {
  id: number;
  form_id: number;
  data: string;
  subject: string | null;
  reply_to: string | null;
  ip: string | null;
  user_agent: string | null;
  referer: string | null;
  spam: number;
  created_at: string;
}

export interface Submission {
  id: number;
  data: Record<string, string>;
  subject: string | null;
  replyTo: string | null;
  ip: string | null;
  userAgent: string | null;
  referer: string | null;
  spam: boolean;
  createdAt: string;
}

const toSubmission = (r: SubmissionRow): Submission => ({
  id: r.id,
  data: JSON.parse(r.data),
  subject: r.subject,
  replyTo: r.reply_to,
  ip: r.ip,
  userAgent: r.user_agent,
  referer: r.referer,
  spam: !!r.spam,
  createdAt: r.created_at,
});

export function insertSubmission(input: {
  formId: number;
  data: Record<string, string>;
  subject: string | null;
  replyTo: string | null;
  ip: string | null;
  userAgent: string | null;
  referer: string | null;
  spam: boolean;
}) {
  const { lastInsertRowid } = run(
    `INSERT INTO submissions (form_id, data, subject, reply_to, ip, user_agent, referer, spam)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    input.formId,
    JSON.stringify(input.data),
    input.subject,
    input.replyTo,
    input.ip,
    input.userAgent,
    input.referer,
    Number(input.spam),
  );
  return Number(lastInsertRowid);
}

export function pageSubmissions(formId: number, opts: { spam: boolean; page: number; pageSize: number }) {
  const { total } = one<{ total: number }>(
    'SELECT COUNT(*) AS total FROM submissions WHERE form_id = ? AND spam = ?',
    formId,
    Number(opts.spam),
  )!;
  const items = all<SubmissionRow>(
    `SELECT * FROM submissions WHERE form_id = ? AND spam = ?
     ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    formId,
    Number(opts.spam),
    opts.pageSize,
    (opts.page - 1) * opts.pageSize,
  ).map(toSubmission);
  return { items, total, page: opts.page, pageSize: opts.pageSize };
}

export function findSubmission(formId: number, id: number) {
  const row = one<SubmissionRow>('SELECT * FROM submissions WHERE id = ? AND form_id = ?', id, formId);
  return row && toSubmission(row);
}

export const setSubmissionSpam = (formId: number, id: number, spam: boolean) =>
  Number(run('UPDATE submissions SET spam = ? WHERE id = ? AND form_id = ?', Number(spam), id, formId).changes) > 0;

export const deleteSubmission = (formId: number, id: number) =>
  Number(run('DELETE FROM submissions WHERE id = ? AND form_id = ?', id, formId).changes) > 0;

export const allSubmissionsForExport = (formId: number) =>
  all<SubmissionRow>('SELECT * FROM submissions WHERE form_id = ? AND spam = 0 ORDER BY created_at ASC, id ASC', formId).map(
    toSubmission,
  );
