#!/usr/bin/env node
// Runs the built site on this machine the way Cloudflare does, with an empty
// database and made-up secrets, so nothing it does can reach the real one. It
// also has the pages that never get deployed, /dev/widget-lab and /examples.
//   pnpm -F docs build && node scripts/qa/serve.mjs [--port 4330] [--dist DIR]
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const docs = fileURLToPath(new URL('../../apps/docs/', import.meta.url));
const { values: args } = parseArgs({ options: { port: { type: 'string', default: '4330' }, dist: { type: 'string', default: join(docs, 'dist') } } });
if (!existsSync(resolve(args.dist, 'server/wrangler.json'))) {
  console.error(`There is no build in ${args.dist}. Run \`pnpm -F docs build\` first.`);
  process.exit(1);
}
const wrangler = join(docs, 'node_modules/.bin/wrangler');
const state = mkdtempSync(join(tmpdir(), 'tinker-qa-'));

const built = JSON.parse(readFileSync(resolve(args.dist, 'server/wrangler.json'), 'utf8'));
delete built.routes;
built.d1_databases = [{ binding: 'DB', database_name: 'tinker', database_id: 'local', migrations_dir: join(docs, 'migrations') }];
built.vars = {
  PUBLIC_SITE_URL: `http://localhost:${args.port}`,
  BETTER_AUTH_SECRET: 'only-for-this-machine-only-for-this-machine',
  UNSUBSCRIBE_HMAC_SECRET: 'only-for-this-machine',
};
const pages = join(state, 'client');
for (const part of ['client', 'internal']) cpSync(resolve(args.dist, part), pages, { recursive: true });
built.assets.directory = pages;
// Next to the original, because the paths inside are relative to it, and with a
// name of its own, because two of these can run on one build.
const config = resolve(args.dist, `server/wrangler.qa-${args.port}.json`);
writeFileSync(config, JSON.stringify(built));

const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };
const local = ['--config', config, '--persist-to', state];
execFileSync(wrangler, ['d1', 'migrations', 'apply', 'tinker', '--local', ...local], { env, stdio: ['ignore', 'ignore', 'inherit'] });

const server = spawn(wrangler, ['dev', ...local, '--port', args.port, '--log-level', 'warn', '--show-interactive-dev-session=false'], { env, stdio: ['ignore', 'inherit', 'inherit'] });
console.log(`http://localhost:${args.port}, data in ${state} until you stop it`);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
server.on('exit', (code) => {
  rmSync(state, { recursive: true, force: true });
  rmSync(config, { force: true });
  process.exit(code ?? 0);
});
