// A real browser with a real GPU, and lib/m18 served to it straight from source.
import { chromium } from '@playwright/test';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const path = (from) => fileURLToPath(new URL(`../../${from}`, import.meta.url));
const { createServer } = await import(pathToFileURL(createRequire(path('packages/svelte-mafs/package.json')).resolve('vite')).href);

/** A blank page that can `import('/train.ts')` and anything else in lib/m18. */
export async function openLab() {
  const server = await createServer({
    configFile: false,
    root: path('apps/docs/src/lib/m18'),
    publicDir: path('apps/docs/public'),
    cacheDir: path('node_modules/.cache/m18-lab'),
    server: { host: '127.0.0.1', hmr: false, watch: null, fs: { strict: false } },
    appType: 'mpa',
    logLevel: 'error',
  });
  await server.listen();
  // Playwright's default headless shell only has a software GPU.
  const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-webgpu', '--enable-gpu'] });
  const page = await browser.newPage();
  page.on('console', (m) => console.log(m.text()));
  await page.route('**/blank', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>lab</title>' }));
  await page.goto(new URL('/blank', server.resolvedUrls.local[0]).href);
  return {
    page,
    async close() {
      await browser.close();
      await server.close();
    },
  };
}
