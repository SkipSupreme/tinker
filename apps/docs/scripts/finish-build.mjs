/** Runs after `astro build`, on what is about to be deployed. */
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { SECURITY_HEADERS } from '../src/security-headers.ts';

const client = new URL('../dist/client/', import.meta.url);

// The widget lab and the chart fixtures don't get deployed. scripts/qa/serve.mjs still shows them.
const internal = new URL('../dist/internal/', import.meta.url);
rmSync(internal, { recursive: true, force: true });
mkdirSync(internal);
for (const pages of ['dev', 'examples']) renameSync(new URL(pages, client), new URL(pages, internal));

const junk = readdirSync(client, { recursive: true }).filter((f) => f.endsWith('.DS_Store'));
for (const file of junk) rmSync(new URL(file, client));

// With two copies of Svelte on a page, every chart is dead and nothing says why
// until someone opens one. Each copy has one link to the page about this error.
const scripts = new URL('_astro/', client);
const copies = readdirSync(scripts, { recursive: true })
  .filter((f) => f.endsWith('.js'))
  .flatMap((f) => readFileSync(new URL(f, scripts), 'utf8').match(/svelte\.dev\/e\/effect_orphan/g)?.map(() => f) ?? []);
if (copies.length !== 1) throw new Error(`The build has ${copies.length} copies of Svelte, not 1: ${copies.join(', ')}. Build it again.`);

// Built files have a hash in their names, so a browser never has to ask twice.
writeFileSync(
  new URL('_headers', client),
  `/*\n${Object.entries(SECURITY_HEADERS).map(([name, value]) => `  ${name}: ${value}`).join('\n')}\n\n/_astro/*\n  Cache-Control: public, max-age=31536000, immutable\n`,
);
console.log('Internal pages put aside, headers written.');
