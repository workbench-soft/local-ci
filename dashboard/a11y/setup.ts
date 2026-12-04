import AxeBuilder from '@axe-core/playwright';
import { browserMatchers } from '@workbench-soft/accessibility-checks';
import type { Page } from 'playwright';
import { expect } from 'vitest';

expect.extend(browserMatchers((page: Page, options) => new AxeBuilder({ page }).options(options).analyze()));

declare module 'vitest' {
  interface Matchers<R, T> {
    toBeAccessible(): Promise<void>;
  }
}
