import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';

function open(file: string) {
  if (file !== ':memory:') mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const database = new DatabaseSync(file);
  database.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA synchronous = NORMAL;
  `);
  return database;
}

export const db = open(env.DATABASE_FILE);

const statements = new Map<string, StatementSync>();
function prepare(sql: string) {
  let stmt = statements.get(sql);
  if (!stmt) {
    stmt = db.prepare(sql);
    statements.set(sql, stmt);
  }
  return stmt;
}

export type Param = SQLInputValue;

export const one = <T>(sql: string, ...params: Param[]) => prepare(sql).get(...params) as T | undefined;
export const all = <T>(sql: string, ...params: Param[]) => prepare(sql).all(...params) as T[];
export const run = (sql: string, ...params: Param[]) => prepare(sql).run(...params);

let depth = 0;
/** Runs `fn` in a transaction. Nested calls join the outer transaction. */
export function transaction<T>(fn: () => T): T {
  if (depth > 0) return fn();
  db.exec('BEGIN IMMEDIATE');
  depth++;
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    depth--;
  }
}

export function closeDatabase() {
  statements.clear();
  if (db.isOpen) db.close();
}
