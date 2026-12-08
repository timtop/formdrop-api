import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    execArgv: ['--disable-warning=ExperimentalWarning'],
    setupFiles: ['./test/setup.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_FILE: ':memory:',
      JWT_SECRET: 'test-secret-that-is-long-enough-123',
      APP_URL: 'http://app.test',
      PUBLIC_URL: 'http://api.test',
    },
  },
});
