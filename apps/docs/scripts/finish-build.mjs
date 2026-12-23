/** Runs after `astro build`, on what is about to be deployed. */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import ts from 'typescript';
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

// Search engines get told about pages that are there and want to be found.
const sitemap = readFileSync(new URL('sitemap-0.xml', client), 'utf8');
const listed = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => new URL(url).pathname);
for (const path of listed) {
  const page = new URL(`.${path}index.html`, client);
  if (!existsSync(page) || readFileSync(page, 'utf8').includes('<meta name="robots" content="noindex"')) throw new Error(`The sitemap lists ${path}, which isn't a page to find.`);
}
if (listed.length < 90) throw new Error(`The sitemap has only ${listed.length} pages.`);

// The otter on the home page is a drawing until its scripts are there. A browser
// finds them one after the other, so the page names all of them at the start.
const home = new URL('index.html', client);
const html = readFileSync(home, 'utf8');
const [island] = html.match(/<astro-island[^>]*client="load"[^>]*opts="[^"]*OtterSurf[^"]*"[^>]*>/) ?? [];
if (!island) throw new Error('The home page has no otter.');
const needed = new Set(['component-url', 'renderer-url'].map((name) => island.match(new RegExp(` ${name}="([^"]*)"`))[1]));
for (const url of needed) {
  const { statements } = ts.createSourceFile(url, readFileSync(new URL(`.${url}`, client), 'utf8'), ts.ScriptTarget.Latest);
  for (const { moduleSpecifier } of statements) if (moduleSpecifier) needed.add(new URL(moduleSpecifier.text, `https://site${url}`).pathname);
}
writeFileSync(home, html.replace('</title>', `</title>${[...needed].map((url) => `<link rel="modulepreload" href="${url}">`).join('')}`));

// Built files have a hash in their names, so a browser never has to ask twice.
writeFileSync(
  new URL('_headers', client),
  `/*\n${Object.entries(SECURITY_HEADERS).map(([name, value]) => `  ${name}: ${value}`).join('\n')}\n\n/_astro/*\n  Cache-Control: public, max-age=31536000, immutable\n`,
);
console.log('Internal pages put aside, headers written.');
