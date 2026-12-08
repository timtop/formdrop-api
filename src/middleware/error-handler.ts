import type { NextFunction, Request, Response } from 'express';
import { HttpError, notFound } from '../lib/errors.js';

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction) {
  next(notFound());
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  // body-parser errors carry a status (400 bad JSON, 413 too large).
  const status =
    err instanceof HttpError
      ? err.status
      : typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : 500;

  if (status >= 500) req.log.error({ err }, 'unhandled error');

  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : (err as Error).message,
    ...(err instanceof HttpError && err.details !== undefined && { details: err.details }),
  });
}
