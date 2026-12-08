import express, { Router, type Request, type Response } from 'express';
import cors from 'cors';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { env } from '../../config/env.js';
import { HttpError } from '../../lib/errors.js';
import { submit } from './submit.service.js';

// Public endpoint that HTML forms post to: <form action="PUBLIC_URL/f/:hashid" method="POST">
export const submitRouter = Router();

const wantsJson = (req: Request) => !!req.is('application/json') || req.accepts(['html', 'json']) === 'json';

/** JSON for fetch() callers; a redirect to the dashboard's /thanks page for browser posts. */
function respondError(req: Request, res: Response, status: number, message: string) {
  if (wantsJson(req)) return res.status(status).json({ ok: false, error: message });
  const url = new URL('/thanks', env.APP_URL);
  url.searchParams.set('error', message);
  res.redirect(303, url.toString());
}

// Any site may post to a form endpoint, so CORS is open here and only here.
submitRouter.use(cors({ origin: true, methods: ['POST'], maxAge: 86400 }));

submitRouter.use(
  express.urlencoded({ extended: true, limit: '256kb', parameterLimit: 200 }),
  express.json({ limit: '256kb' }),
);

submitRouter.post(
  '/:hashid',
  rateLimit({
    windowMs: 60_000,
    limit: env.SUBMIT_RATE_LIMIT_PER_MINUTE,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? '')}:${req.params.hashid}`,
    handler: (req, res) => respondError(req, res, 429, 'Too many submissions, try again in a minute'),
  }),
  (req, res) => {
    try {
      const result = submit(String(req.params.hashid), req.body, {
        ip: req.ip ?? null,
        origin: req.get('origin'),
        referer: req.get('referer'),
        userAgent: req.get('user-agent'),
      });
      req.log.info({ form: req.params.hashid, submission: result.id, spam: result.spam }, 'submission received');

      // Spam gets the same success response so bots can't tell they were caught.
      if (wantsJson(req)) return res.json({ ok: true, id: result.id, next: result.next });

      const thanks = new URL('/thanks', env.APP_URL);
      const referer = req.get('referer');
      if (referer) thanks.searchParams.set('back', referer);
      res.redirect(303, result.next ?? thanks.toString());
    } catch (err) {
      if (err instanceof HttpError) return respondError(req, res, err.status, err.message);
      throw err;
    }
  },
);

// Body parser failures (bad JSON, too large) on this router.
submitRouter.use((err: unknown, req: Request, res: Response, next: (e: unknown) => void) => {
  const status = (err as { status?: number })?.status;
  if (status && status < 500) return respondError(req, res, status, (err as Error).message);
  next(err);
});
