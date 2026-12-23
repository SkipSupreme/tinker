// Checks the capstone's engine on this machine's GPU, in about half a minute:
//   node scripts/m18/check-engine.mjs
// The unit tests cover everything that doesn't need a GPU.
import { openLab } from './lab.mjs';

const lab = await openLab();
let failed = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
  if (!ok) failed++;
};
try {
  const r = await lab.page.evaluate(async () => {
    const E = await import('/engine/index.ts');
    const { train, RECIPE } = await import('/train.ts');
    const { referenceModel } = await import('/model.ts');
    const { RUNS } = await import('/credits.ts');
    const cfg = E.M18_CONFIG;
    const corpus = await E.loadTinyShakespeare();
    const trained = (await referenceModel()).weights;
    const engine = await E.Engine.create(cfg);
    const { x, y } = E.getBatch(corpus.valIds, 4, cfg.contextLen, E.seededRng('check'));
    const biggest = (a, b) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0);

    engine.loadParameters(trained);
    const forward = biggest(await engine.forward(x, 4), E.cpuForward(trained, x, cfg, 4));

    // Walk a little way along one table's gradient. The loss has to change by
    // the length of that gradient times the distance.
    const tables = (p) => [p.wte, p.wpe, ...p.blocks.flatMap((b) => [b.ln1Gamma, b.ln1Beta, b.wQKV, b.wAttnOut, b.ln2Gamma, b.ln2Beta, b.wFFN1, b.wFFN2]), p.lnFGamma, p.lnFBeta];
    const flat = E.flattenParams(trained, cfg);
    engine.initTraining(4);
    await engine.trainStep(x, y, 0, 1, { beta1: 0.9, beta2: 0.95, eps: 1e-8, lambda: 0, clipNorm: 1e9 });
    const gradients = [];
    for (const t of tables(engine.gradients())) gradients.push(await engine.readTensor(t));
    let gradient = 0;
    let at = 0;
    for (const g of gradients) {
      const length = Math.hypot(...g);
      const far = 0.01;
      const lossAt = async (step) => {
        const moved = flat.slice();
        g.forEach((v, i) => (moved[at + i] += (step * v) / length));
        engine.loadParameters(E.unflattenParams(moved, cfg));
        return engine.valLoss(x, y);
      };
      const slope = ((await lossAt(far)) - (await lossAt(-far))) / (2 * far);
      gradient = Math.max(gradient, Math.abs(slope - length) / length);
      at += g.length;
    }

    // An engine that has trained and gets new weights has to go on like a fresh one.
    const step = async (e) => {
      await e.trainStep(x, y, 1e-3, 1, { beta1: 0.9, beta2: 0.95, eps: 1e-8, lambda: 0.1, clipNorm: 1 });
      return e.readWeights();
    };
    engine.loadParameters(trained);
    const reused = await step(engine).catch((e) => e.message);
    const unused = await E.Engine.create(cfg);
    unused.loadParameters(trained);
    unused.initTraining(4);
    const fresh = await step(unused);
    unused.destroy();
    const reload = typeof reused === 'string' ? reused : `${fresh.reduce((n, v, i) => n + !Object.is(v, reused[i]), 0)} weights differ`;

    // tanh of a big number is NaN on some GPUs. The engine has to survive one.
    const loud = E.unflattenParams(flat, cfg);
    loud.blocks[0].wFFN1.forEach((v, i, all) => (all[i] = v * 1000));
    engine.loadParameters(loud);
    const finite = (await engine.forward(x, 4)).every(Number.isFinite);

    // Count what one step runs.
    const names = new Map();
    const runs = {};
    let counting = false;
    const wrap = (type, method, before) => {
      const real = type.prototype[method];
      type.prototype[method] = function (...args) {
        const result = real.apply(this, args);
        before(this, args, result);
        return result;
      };
    };
    wrap(GPUDevice, 'createComputePipeline', (_, [d], pipeline) => names.set(pipeline, d.label));
    let current;
    wrap(GPUComputePassEncoder, 'setPipeline', (_, [pipeline]) => (current = names.get(pipeline)));
    wrap(GPUComputePassEncoder, 'dispatchWorkgroups', () => counting && (runs[current] = (runs[current] ?? 0) + 1));

    const twins = [];
    for (let i = 0; i < 2; i++) {
      const fresh = await E.Engine.create(cfg);
      for await (const _ of train(fresh, corpus, { ...RECIPE, steps: 30, warmup: 3 }));
      twins.push(await fresh.readWeights());
      fresh.destroy();
    }
    // One step with a gradient that is too long, and one where nothing is.
    const counts = [];
    const counted = await E.Engine.create(cfg);
    counted.loadParameters(trained);
    counted.initTraining(4);
    for (const clipNorm of [1e-6, 1e6]) {
      for (const k in runs) delete runs[k];
      counting = true;
      await counted.trainStep(x, y, 1e-3, 1, { beta1: 0.9, beta2: 0.95, eps: 1e-8, lambda: 0.1, clipNorm });
      counting = false;
      counts.push({ ...runs });
    }
    counted.destroy();
    engine.destroy();
    const wrong = counts.flatMap((seen, i) => {
      const expected = i === 0 ? RUNS : { ...RUNS, scaleInPlace: undefined };
      return Object.keys({ ...expected, ...seen }).filter((k) => expected[k] !== seen[k]).map((k) => `${k} ${seen[k]}, not ${expected[k]}`);
    });
    return { forward, gradient, reload, finite, twins: twins[0].every((v, i) => Object.is(v, twins[1][i])), wrong, totals: counts.map((c) => Object.values(c).reduce((a, b) => a + b, 0)) };
  });
  check('GPU and CPU agree on the scores', r.forward < 1e-3, `biggest difference ${r.forward.toExponential(1)}`);
  check('gradients match the slope of the loss', r.gradient < 0.01, `worst table is off by ${(100 * r.gradient).toFixed(2)}%`);
  check('new weights start clean on an engine that has trained', r.reload === '0 weights differ', r.reload);
  check('huge numbers survive GELU', r.finite, r.finite ? 'no NaN' : 'NaN');
  check('same seed, same bytes', r.twins, r.twins ? 'all weights match after 30 steps' : 'weights differ');
  check('the credits count right', r.wrong.length === 0, r.wrong.join(', ') || `${r.totals[1]} runs in a step, ${r.totals[0]} with a gradient that is too long`);
} finally {
  await lab.close();
}
process.exit(failed ? 1 : 0);
