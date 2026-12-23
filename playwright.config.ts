import { defineConfig, devices } from "@playwright/test";

/**
 * Everything runs against the build, so `pnpm -F docs build` comes first.
 *
 *   svelte-mafs-*  the chart engine, on its fixture pages
 *   docs-*         the site
 *
 * Set BASE_URL to run the docs tests against a site that is already up, the real
 * one included. That one doesn't have the fixtures.
 */
const BASE_URL = process.env.BASE_URL ?? "http://localhost:4330";

export default defineConfig({
  // One set of pictures per system, because WebKit draws some charts a pixel
  // taller on Linux than on macOS.
  snapshotPathTemplate: "{testDir}/__screenshots__/{projectName}/{platform}/{arg}{ext}",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never", outputFolder: "playwright-report" }]]
    : [["list"], ["html", { open: "on-failure", outputFolder: "playwright-report" }]],

  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: process.env.CI ? "retain-on-failure" : "off",
  },

  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.02,
      animations: "disabled",
    },
  },

  projects: [
    {
      name: "svelte-mafs-chromium",
      testDir: "./packages/svelte-mafs/tests/e2e",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "svelte-mafs-iphone",
      testDir: "./packages/svelte-mafs/tests/e2e",
      use: { ...devices["iPhone 14"] },
    },
    {
      name: "docs-chromium",
      testDir: "./apps/docs/tests/e2e",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "docs-tablet",
      testDir: "./apps/docs/tests/e2e",
      use: { ...devices["iPad Mini"] },
    },
    {
      name: "docs-iphone",
      testDir: "./apps/docs/tests/e2e",
      use: { ...devices["iPhone 14"] },
    },
  ],

  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: "node scripts/qa/serve.mjs",
        url: BASE_URL,
        // One that is still up may have an older build. To test that one, set BASE_URL.
        reuseExistingServer: false,
        // It throws its database away when it's asked to stop.
        gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
        timeout: 120_000,
      },
});
