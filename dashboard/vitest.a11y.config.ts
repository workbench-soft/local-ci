import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['a11y/**/*.test.ts'],
    setupFiles: ['a11y/setup.ts'],
    maxWorkers: 2,
    retry: 0,
    testTimeout: 240_000,
    hookTimeout: 45_000,
  },
});
