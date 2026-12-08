import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { one } from './db/index.js';
import { logger } from './lib/logger.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { formsRouter } from './modules/forms/forms.routes.js';
import { submitRouter } from './modules/submit/submit.routes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', env.trustProxy);
  app.disable('x-powered-by');

  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === '/health' || req.url === '/ready' },
      customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
    }),
  );
  // This is a JSON API: allow cross-origin reads (CORS still decides who may call it).
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/ready', (_req, res) => {
    one('SELECT 1');
    res.json({ ok: true });
  });

  app.use('/f', submitRouter);

  app.use('/api', cors({ origin: env.corsOrigins, credentials: true }), express.json({ limit: '100kb' }), cookieParser());
  app.use('/api/auth', authRouter);
  app.use('/api/forms', formsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
