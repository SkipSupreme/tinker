#!/usr/bin/env node
// Trains the capstone model with the site's own WebGPU engine and saves what it
// writes along the way. The home page shows the result. Takes about eight minutes.
//   node scripts/m18/record-run.mjs
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const docs = fileURLToPath(new URL('../../apps/docs/', import.meta.url));
const out = `${docs}src/components/home/training-run.json`;
const engine = createRequire(fileURLToPath(new URL('../../packages/svelte-mafs/package.json', import.meta.url)));
const { createServer } = await import(pathToFileURL(engine.resolve('vite')).href);

const server = await createServer({
  configFile: false,
  root: `${docs}src/lib/m18`,
  publicDir: `${docs}public`,
  cacheDir: `${docs}../../node_modules/.cache/record-run`,
  server: { host: '127.0.0.1', port: 4420, hmr: false, watch: null, fs: { strict: false } },
  appType: 'mpa',
  logLevel: 'error',
});
await server.listen();

const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-webgpu', '--enable-gpu'] });
try {
  const page = await browser.newPage();
  page.on('console', (m) => console.log(m.text()));
  await page.route('**/blank', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>run</title>' }));
  await page.goto('http://127.0.0.1:4420/blank');
  const run = await page.evaluate(async () => {
    const E = await import('/engine/index.ts');
    const SEED = 'tinker';
    const STEPS = 2000;
    const STOPS = [0, 25, 50, 100, 200, 400, 700, 1000, 1500, 2000];
    const PROMPT = 'ROMEO:\n';
    const cfg = E.M18_CONFIG;
    const { contextLen: T, vocabSize: V } = cfg;
    const BATCH = 32;
    const HP = { beta1: 0.9, beta2: 0.95, eps: 1e-8, lambda: 0.1, clipNorm: 1 };

    const corpus = await E.loadTinyShakespeare();
    const engine = await E.Engine.create(cfg);
    engine.loadParameters(E.seededInitWeights(cfg, SEED));
    engine.initTraining(BATCH);
    const rng = E.seededRng(SEED);

    // Each stop writes from the same prompt with the same dice, so the only
    // thing that differs between them is how long the model has trained.
    async function write(length) {
      const dice = E.seededRng(`${SEED}:sample`);
      const ids = [...PROMPT].map((c) => corpus.vocab.indexOf(c));
      while (ids.length < PROMPT.length + length) {
        const seen = ids.slice(-T);
        const context = new Int32Array(T);
        context.set(seen);
        const logits = await engine.forward(context, 1);
        const row = logits.subarray((seen.length - 1) * V, seen.length * V);
        const top = Math.max(...row);
        const weights = Array.from(row, (x) => Math.exp((x - top) / 0.8));
        let left = dice() * weights.reduce((a, b) => a + b, 0);
        const next = weights.findIndex((w) => (left -= w) < 0);
        ids.push(next === -1 ? V - 1 : next);
      }
      return ids.map((i) => corpus.vocab[i]).join('');
    }
    async function loss() {
      const pick = E.seededRng(`${SEED}:val`);
      let sum = 0;
      for (let i = 0; i < 20; i++) {
        const { x, y } = E.getBatch(corpus.valIds, BATCH, T, pick);
        sum += await engine.valLoss(x, y);
      }
      return Number((sum / 20).toFixed(3));
    }

    const stops = [];
    let trainMs = 0;
    for (let step = 0; step <= STEPS; step++) {
      if (STOPS.includes(step)) {
        stops.push({ step, loss: await loss(), text: await write(240) });
        console.log(`step ${step}: loss ${stops.at(-1).loss}, ${Math.round(trainMs / 1000)}s of training`);
        console.log(stops.at(-1).text.slice(0, 160));
      }
      if (step === STEPS) break;
      const started = performance.now();
      const { x, y } = E.getBatch(corpus.trainIds, BATCH, T, rng);
      await engine.trainStep(x, y, E.cosineLR(step, 100, STEPS, 3e-4, 3e-5), step + 1, HP);
      trainMs += performance.now() - started;
    }
    return { parameters: E.paramElementCount(cfg), seed: SEED, prompt: PROMPT, stops };
  });
  writeFileSync(out, `${JSON.stringify(run, null, 2)}\n`);
  console.log(`saved ${out}`);
} finally {
  await browser.close();
  await server.close();
}
