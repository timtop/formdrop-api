import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

// In-memory store: limits reset on restart and are per process. Use a shared
// store (e.g. rate-limit-redis) when running more than one instance.

export const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => env.isTest,
  message: { error: 'Too many attempts, try again in a few minutes' },
});
