import { expect, test as base } from '@playwright/test';

export { expect };
export type { BrowserContext, Locator, Page } from '@playwright/test';

/** Every test in here fails when a page throws something that nobody catches, in whichever tab. */
export const test = base.extend<{ nothingThrown: void }>({
  nothingThrown: [
    async ({ context }, use) => {
      const thrown: string[] = [];
      context.on('weberror', (e) => {
        const { message } = e.error();
        // Safari's engine reports this one, and scripts/qa/run.mjs says why it is harmless.
        if (!message.startsWith('ResizeObserver loop')) thrown.push(message);
      });
      await use();
      expect(thrown).toEqual([]);
    },
    { auto: true },
  ],
});
