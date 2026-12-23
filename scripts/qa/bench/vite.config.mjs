// The widget bench: one widget on a page, rebuilt as you type. See main.ts.
//   pnpm bench   then open http://127.0.0.1:4400/?w=BayesGrid
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = fileURLToPath(new URL('../../..', import.meta.url));
const engine = createRequire(`${repo}packages/svelte-mafs/package.json`);
const { svelte } = await import(pathToFileURL(engine.resolve('@sveltejs/vite-plugin-svelte')).href);

export default {
  root: fileURLToPath(new URL('.', import.meta.url)),
  cacheDir: `${repo}node_modules/.cache/bench`,
  plugins: [
    svelte({ configFile: false }),
    // Vite watches its own folder, so without this it never hears about a new widget.
    { name: 'watch-widgets', configureServer: (server) => void server.watcher.add(`${repo}apps/docs/src/components`) },
  ],
  resolve: {
    dedupe: ['svelte', 'katex'],
    alias: [
      { find: '@site', replacement: `${repo}apps/docs/src` },
      // Straight from source, so an engine edit shows up without a build.
      { find: 'svelte-mafs/core.css', replacement: `${repo}packages/svelte-mafs/src/styles/core.css` },
      { find: /^svelte-mafs$/, replacement: `${repo}packages/svelte-mafs/src/index.ts` },
      { find: /^svelte$/, replacement: `${repo}apps/docs/node_modules/svelte` },
      { find: /^katex/, replacement: `${repo}apps/docs/node_modules/katex` },
    ],
  },
  // One copy of Svelte. With a prebundled second one, clicks never reach the widgets.
  optimizeDeps: { exclude: ['svelte'] },
  publicDir: `${repo}apps/docs/public`,
  server: { port: 4400, strictPort: true, host: '127.0.0.1', fs: { strict: false } },
  logLevel: 'warn',
};
