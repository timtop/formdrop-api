import { runMigrations } from '../src/db/migrate.js';

// Each test file gets its own module graph, so this is a fresh in-memory database per file.
runMigrations();
