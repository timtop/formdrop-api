import { env } from './config/env.js';
import { createApp } from './app.js';
import { closeDatabase } from './db/index.js';
import { runMigrations } from './db/migrate.js';
import { logger } from './lib/logger.js';
import { deleteExpiredTokens } from './modules/auth/tokens.repository.js';

runMigrations();

const server = createApp().listen(env.PORT, () => {
  logger.info(`Formdrop API listening on port ${env.PORT} (${env.NODE_ENV}), endpoints at ${env.PUBLIC_URL}/f/:hashid`);
  if (!env.SMTP_URL) logger.warn('SMTP_URL is not set: emails will be logged, not sent');
});

const cleanup = setInterval(() => {
  const removed = deleteExpiredTokens();
  if (removed) logger.debug({ removed }, 'deleted expired tokens');
}, 60 * 60_000);
cleanup.unref();

let shuttingDown = false;
function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'shutting down');
  clearInterval(cleanup);
  server.close((err) => {
    closeDatabase();
    if (err) logger.error({ err }, 'error while closing server');
    process.exit(err ? 1 : 0);
  });
  server.closeIdleConnections();
  setTimeout(() => {
    logger.error('forced exit after 10s');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (err) => logger.error({ err }, 'unhandled rejection'));
