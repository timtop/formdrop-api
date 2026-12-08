import { z } from 'zod';

const DEV_SECRET = 'dev-only-secret-do-not-use-in-production';

// Treat empty strings from .env files as "not set".
const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || undefined);

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    APP_URL: z.url().default('http://localhost:3000'),
    PUBLIC_URL: z.url().default('http://localhost:4000'),
    CORS_ORIGINS: optionalString,
    DATABASE_FILE: z.string().default('./data/app.db'),
    JWT_SECRET: optionalString,
    ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    COOKIE_SECURE: optionalString.pipe(z.enum(['true', 'false']).optional()),
    COOKIE_DOMAIN: optionalString,
    TRUST_PROXY: z.string().default('loopback'),
    SMTP_URL: optionalString,
    MAIL_FROM: z.string().default('Formdrop <no-reply@formdrop.local>'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    SUBMIT_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(20),
  })
  .superRefine((v, ctx) => {
    if (v.NODE_ENV === 'production' && (!v.JWT_SECRET || v.JWT_SECRET.length < 32)) {
      ctx.addIssue({ code: 'custom', path: ['JWT_SECRET'], message: 'must be set to at least 32 characters in production' });
    }
    if (v.COOKIE_SAMESITE === 'none' && v.COOKIE_SECURE === 'false') {
      ctx.addIssue({ code: 'custom', path: ['COOKIE_SECURE'], message: 'browsers reject SameSite=None cookies without Secure' });
    }
  });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
  process.exit(1);
}

const v = parsed.data;

function parseTrustProxy(value: string): boolean | number | string {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

export const env = {
  ...v,
  JWT_SECRET: v.JWT_SECRET ?? DEV_SECRET,
  isProduction: v.NODE_ENV === 'production',
  isTest: v.NODE_ENV === 'test',
  corsOrigins: (v.CORS_ORIGINS ?? v.APP_URL).split(',').map((o) => o.trim().replace(/\/$/, '')),
  cookieSecure: v.COOKIE_SECURE ? v.COOKIE_SECURE === 'true' : v.NODE_ENV === 'production' || v.COOKIE_SAMESITE === 'none',
  trustProxy: parseTrustProxy(v.TRUST_PROXY),
};
