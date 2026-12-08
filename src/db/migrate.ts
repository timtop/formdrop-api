import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { all, db, run, transaction } from './index.js';
import { logger } from '../lib/logger.js';

const MIGRATIONS_DIR = fileURLToPath(new URL('../../migrations', import.meta.url));

/** Applies every migrations/*.sql file that hasn't run yet, in filename order. */
export function runMigrations(dir = MIGRATIONS_DIR) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name       TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`);
  const applied = new Set(all<{ name: string }>('SELECT name FROM schema_migrations').map((r) => r.name));
  const pending = readdirSync(dir)
    .filter((f) => f.endsWith('.sql') && !applied.has(f))
    .sort();

  for (const file of pending) {
    transaction(() => {
      db.exec(readFileSync(`${dir}/${file}`, 'utf8'));
      run('INSERT INTO schema_migrations (name) VALUES (?)', file);
    });
    logger.info({ migration: file }, 'applied migration');
  }
  return pending;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const applied = runMigrations();
  logger.info(applied.length ? `applied ${applied.length} migration(s)` : 'database is up to date');
}
