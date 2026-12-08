import { env } from '../../config/env.js';
import { submissionNotification } from '../../emails/templates.js';
import { HttpError } from '../../lib/errors.js';
import { sendMailInBackground } from '../../lib/mailer.js';
import { findFormRowByHashid, type FormRow } from '../forms/forms.repository.js';
import { insertSubmission } from '../submissions/submissions.repository.js';

const MAX_FIELDS = 100;
const MAX_VALUE_LENGTH = 20_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isEmail = (v: unknown): v is string => typeof v === 'string' && EMAIL_RE.test(v);
const isHttpUrl = (v: unknown): v is string => {
  if (typeof v !== 'string') return false;
  try {
    return ['http:', 'https:'].includes(new URL(v).protocol);
  } catch {
    return false;
  }
};

function hostOf(value: string | undefined) {
  if (!value) return null;
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function stringify(value: unknown): string {
  if (Array.isArray(value)) return value.map(stringify).join(', ');
  if (value !== null && typeof value === 'object') return JSON.stringify(value);
  return String(value ?? '');
}

export interface SubmitContext {
  ip: string | null;
  origin: string | undefined;
  referer: string | undefined;
  userAgent: string | undefined;
}

export interface SubmitResult {
  id: number;
  spam: boolean;
  /** Where a browser (non-AJAX) submission should be redirected. */
  next: string | null;
}

function checkAccess(form: FormRow | undefined, ctx: SubmitContext): asserts form is FormRow {
  if (!form) throw new HttpError(404, 'Form not found');
  if (form.disabled) throw new HttpError(403, 'This form is not accepting submissions');
  if (form.allowed_domain) {
    const host = hostOf(ctx.origin) ?? hostOf(ctx.referer);
    const allowed = host === form.allowed_domain || !!host?.endsWith(`.${form.allowed_domain}`);
    if (!allowed) throw new HttpError(403, 'Submissions from this domain are not allowed');
  }
}

export function submit(hashid: string, body: unknown, ctx: SubmitContext): SubmitResult {
  const form = findFormRowByHashid(hashid);
  checkAccess(form, ctx);

  const fields = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  if (Object.keys(fields).length > MAX_FIELDS) throw new HttpError(413, `Too many fields (max ${MAX_FIELDS})`);

  // Fields starting with "_" are instructions to us, not data.
  const data: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (key.startsWith('_')) continue;
    const s = stringify(value);
    if (s.length > MAX_VALUE_LENGTH) throw new HttpError(413, `Field "${key}" is too long`);
    data[key] = s;
  }
  if (!Object.keys(data).length) throw new HttpError(422, 'Submission is empty');

  const replyTo = [fields._replyto, fields.email, fields._email].find(isEmail) ?? null;
  const subject = typeof fields._subject === 'string' ? fields._subject.slice(0, 200) : null;
  const spam = !!form.honeypot_enabled && !!fields._gotcha;

  const id = insertSubmission({
    formId: form.id,
    data,
    subject,
    replyTo,
    ip: ctx.ip,
    userAgent: ctx.userAgent ?? null,
    referer: ctx.referer ?? null,
    spam,
  });

  if (!spam && form.notify_email) {
    sendMailInBackground({
      to: form.notify_email,
      replyTo,
      ...submissionNotification({
        formName: form.name,
        subject,
        data,
        dashboardUrl: new URL(`/forms/${form.hashid}`, env.APP_URL).toString(),
      }),
    });
  }

  const next = [fields._next, form.redirect_url].find(isHttpUrl) ?? null;
  return { id, spam, next };
}
