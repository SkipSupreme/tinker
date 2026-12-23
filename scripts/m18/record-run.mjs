#!/usr/bin/env node
// Trains the capstone once, with the recipe and the engine learners get, on this
// machine's GPU, and then the four broken recipes. Takes about three minutes and writes
//   apps/docs/src/lib/m18/reference-run.json  the losses and what it wrote
//   apps/docs/public/m18/reference.bin        the finished model
//   apps/docs/src/lib/m18/broken-runs.json    the same for the broken ones
//   node scripts/m18/record-run.mjs [--broken]     only the broken ones
//   node scripts/m18/record-run.mjs --steps 5000   a longer run, which it prints and doesn't keep
import { writeFileSync } from 'node:fs';
import { openLab } from './lab.mjs';

const docs = new URL('../../apps/docs/', import.meta.url);
const lab = await openLab();
const save = (path, run) => writeFileSync(new URL(path, docs), `${JSON.stringify(run)}\n`);
/** Runs in the page. Trains one recipe and keeps what a chart needs. */
const record = async ([recipe, stops, keep]) => {
  const E = await import('/engine/index.ts');
  const { train } = await import('/train.ts');
  const { toFile } = await import('/saved.ts');
  const engine = await E.Engine.create(E.M18_CONFIG);
  const run = { recipe, loss: [], stops: [] };
  const round = (x) => Number(x.toFixed(3));
  for await (const event of train(engine, await E.loadTinyShakespeare(), recipe, { stops })) {
    if (event.kind === 'step') run.loss.push(round(event.loss));
    if (event.kind !== 'stop') continue;
    run.stops.push({ ...event.stop, loss: round(event.stop.loss) });
    console.log(`step ${event.stop.step}: loss ${event.stop.loss.toFixed(3)}\n${event.stop.text.slice(0, 120)}\n`);
  }
  const file = keep ? [...new Uint8Array(await (await toFile(await engine.readWeights(), run)).arrayBuffer())] : null;
  engine.destroy();
  return { run, file };
};
try {
  const plan = await lab.page.evaluate(async () => {
    const { RECIPE, stopsFor } = await import('/train.ts');
    const { BROKEN, BROKEN_STOPS } = await import('/broken.ts');
    return { ours: [RECIPE, stopsFor(RECIPE.steps), true], broken: BROKEN.map((b) => [b.recipe, BROKEN_STOPS, false]) };
  });
  const longer = process.argv.indexOf('--steps');
  if (longer > 0) {
    const steps = Number(process.argv[longer + 1]);
    const { run } = await lab.page.evaluate(record, [{ ...plan.ours[0], steps }, [steps], false]);
    const last = run.loss.slice(-50);
    console.log(`${steps} steps: ${run.stops.at(-1).loss} on text it never saw, ${(last.reduce((a, b) => a + b) / last.length).toFixed(2)} on its own`);
    plan.broken = [];
  } else if (!process.argv.includes('--broken')) {
    const { run, file } = await lab.page.evaluate(record, plan.ours);
    save('src/lib/m18/reference-run.json', run);
    writeFileSync(new URL('public/m18/reference.bin', docs), Uint8Array.from(file));
  }
  const broken = [];
  for (const one of plan.broken) broken.push((await lab.page.evaluate(record, one)).run);
  if (broken.length) save('src/lib/m18/broken-runs.json', broken);
} finally {
  await lab.close();
}
