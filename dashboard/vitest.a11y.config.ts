import { defineConfig } from 'vitest/config';

declare module 'vitest' {
  interface ProvidedContext {
    colorScheme: 'light' | 'dark';
    width: number;
  }
}

// Every page state runs in both themes, on a desktop and on a phone.
const matrix = [
  { name: 'light desktop', colorScheme: 'light', width: 1440 },
  { name: 'dark desktop', colorScheme: 'dark', width: 1440 },
  { name: 'light phone', colorScheme: 'light', width: 390 },
  { name: 'dark phone', colorScheme: 'dark', width: 390 },
] as const;

const providerControls = 'a11y/*-provider.test.ts';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['a11y/setup.ts'],
    maxWorkers: 2,
    retry: 0,
    testTimeout: 60_000,
    hookTimeout: 90_000,
    projects: [
      ...matrix.map(({ name, colorScheme, width }) => ({
        extends: true as const,
        test: { name, include: ['a11y/**/*.test.ts'], exclude: [providerControls], provide: { colorScheme, width } },
      })),
      {
        extends: true as const,
        test: {
          name: 'provider controls',
          include: [providerControls],
          provide: { colorScheme: 'light' as const, width: 390 },
        },
      },
    ],
  },
});
