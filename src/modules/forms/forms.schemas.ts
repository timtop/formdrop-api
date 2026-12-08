import { z } from 'zod';

const emptyToNull = (v: unknown) => (v === '' ? null : v);

const name = z
  .string({ error: 'Form name is required' })
  .trim()
  .min(1, { error: 'Form name is required' })
  .max(100, { error: 'Form name must be at most 100 characters' });

const notifyEmail = z.preprocess(
  emptyToNull,
  z.union([z.null(), z.string().trim().toLowerCase().pipe(z.email({ error: 'Notification email is invalid' }))], {
    error: 'Notification email is invalid',
  }),
);

const redirectUrl = z.preprocess(
  emptyToNull,
  z.union([z.null(), z.url({ protocol: /^https?$/, error: 'Redirect URL must be an http(s) URL' })], {
    error: 'Redirect URL must be an http(s) URL',
  }),
);

// Accepts "example.com", "https://example.com/path", etc. and stores the bare hostname.
const allowedDomain = z.preprocess(
  emptyToNull,
  z.union([
    z.null(),
    z
      .string()
      .trim()
      .toLowerCase()
      .transform((v) => v.replace(/^https?:\/\//, '').replace(/[/:?#].*$/, ''))
      .pipe(z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, { error: 'Allowed domain must be a hostname like example.com' })),
  ]),
);

export const createFormSchema = z.object({
  name,
  notifyEmail: notifyEmail.optional(),
});

export const updateFormSchema = z
  .object({
    name,
    notifyEmail,
    redirectUrl,
    allowedDomain,
    honeypotEnabled: z.boolean({ error: 'honeypotEnabled must be a boolean' }),
    disabled: z.boolean({ error: 'disabled must be a boolean' }),
  })
  .partial();
