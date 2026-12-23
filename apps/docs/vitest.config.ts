import { fileURLToPath } from 'node:url';
import { compileModule } from 'svelte/compiler';
import { defineConfig, type Plugin } from 'vitest/config';

/** Lets a test import a .svelte.ts file. There is no page here, so its state is plain values. */
const runes: Plugin = {
  name: 'runes',
  enforce: 'post',
  transform: (code, id) => (id.endsWith('.svelte.ts') ? compileModule(code, { filename: id, generate: 'server' }).js : null),
};

export default defineConfig({
  plugins: [runes],
  resolve: {
    alias: Object.fromEntries(
      ['cloudflare:workers', 'astro:content'].map((name) => [name, fileURLToPath(new URL(`./tests/support/${name.replace(':', '-')}.ts`, import.meta.url))]),
    ),
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts', 'scripts/**/*.test.ts'],
    globals: false,
    // The auth tests hash passwords many times over, and hashing is slow on
    // purpose. The 5s default fails them on a busy machine.
    testTimeout: 30_000,
  },
});
