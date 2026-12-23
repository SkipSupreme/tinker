/** Runs after `astro build`, on what is about to be deployed. */
import { readdirSync, rmSync, writeFileSync } from 'node:fs';
import { SECURITY_HEADERS } from '../src/security-headers.ts';

const client = new URL('../dist/client/', import.meta.url);

for (const internal of ['dev/', 'examples/']) rmSync(new URL(internal, client), { recursive: true, force: true });

const junk = readdirSync(client, { recursive: true }).filter((f) => f.endsWith('.DS_Store'));
for (const file of junk) rmSync(new URL(file, client));

// Built files have a hash in their names, so a browser never has to ask twice.
writeFileSync(
  new URL('_headers', client),
  `/*\n${Object.entries(SECURITY_HEADERS).map(([name, value]) => `  ${name}: ${value}`).join('\n')}\n\n/_astro/*\n  Cache-Control: public, max-age=31536000, immutable\n`,
);
console.log('Internal pages removed, headers written.');
