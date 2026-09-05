import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    globalSetup: './tests/setup.ts',
    testTimeout: 20000,
    hookTimeout: 30000,
    fileParallelism: false,
    include: ['tests/**/*.test.ts'],
    env: {
      LOGIN_RATE_LIMIT: '1000',
      API_RATE_LIMIT: '100000',
    },
  },
});