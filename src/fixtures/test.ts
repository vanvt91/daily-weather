import { test as base, expect } from '@playwright/test';
import { AppContext } from '../context/AppContext';
import { createTestStore } from '../context/TestStore';
import type { TestStore } from '../context/TestStore';

type TestFixtures = {
  app: AppContext;
};

type WorkerFixtures = {
  store: TestStore;
};

/**
 * Extended Playwright test with:
 *  - `store`  — worker-scoped shared state (persists across serial tests)
 *  - `app`    — test-scoped AppContext with lazy-loaded page objects
 */
export const test = base.extend<TestFixtures, WorkerFixtures>({
  store: [
    async ({}, use) => {
      await use(createTestStore());
    },
    { scope: 'worker' },
  ],

  app: async ({ page, store }, use) => {
    await use(new AppContext(page, store));
  },
});

export { expect };
