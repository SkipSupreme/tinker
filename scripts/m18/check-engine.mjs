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
    const { CREDITS, RUNS } = await import('/credits.ts');
    const cfg = E.M18_CONFIG;
    const corpus = await E.loadTinyShakespeare();
    const trained = (await referenceModel()).weights;
    const engine = await E.Engine.create(cfg);
    const { x, y } = E.getBatch(corpus.valIds, 4, cfg.contextLen, E.seededRng('check'));
    const biggest = (a, b) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0);

    engine.loadParameters(trained);
    const forward = biggest(await engine.forward(x, 4), E.cpuForward(trained, x, cfg, 4));

    const tables = (p) => [p.wte, p.wpe, ...p.blocks.flatMap((b) => [b.ln1Gamma, b.ln1Beta, b.wQKV, b.wAttnOut, b.ln2Gamma, b.ln2Beta, b.wFFN1, b.wFFN2]), p.lnFGamma, p.lnFBeta];
    engine.initTraining(4);
    await engine.trainStep(x, y, 0, { beta1: 0.9, beta2: 0.95, eps: 1e-8, lambda: 0, clipNorm: 1e9 });
    const gradients = [];
    for (const t of tables(engine.gradients())) gradients.push(await engine.readTensor(t));

    // The same gradient in plain JavaScript, out of pieces that the unit tests check.
    const { dModel: d, dFF, nHead, contextLen: T, vocabSize: V } = cfg;
    const N = 4 * T;
    const { cpu } = E;
    const seen = [];
    let h = cpu.embeddingGather(x, T, trained.wte, trained.wpe, V, d);
    for (const b of trained.blocks) {
      const at = { b, in: h, ln1: cpu.layerNorm(h, b.ln1Gamma, b.ln1Beta, N, d) };
      at.qkv = cpu.matmul(at.ln1, b.wQKV, N, d, 3 * d);
      at.attn = cpu.causalSdpa(at.qkv, 4, T, d, nHead);
      at.mid = cpu.residualAdd(h, cpu.matmul(at.attn, b.wAttnOut, N, d, d));
      at.ln2 = cpu.layerNorm(at.mid, b.ln2Gamma, b.ln2Beta, N, d);
      at.pre = cpu.matmul(at.ln2, b.wFFN1, N, d, dFF);
      at.act = cpu.gelu(at.pre);
      h = cpu.residualAdd(at.mid, cpu.matmul(at.act, b.wFFN2, N, dFF, d));
      seen.push(at);
    }
    const last = cpu.layerNorm(h, trained.lnFGamma, trained.lnFBeta, N, d);
    const dScores = cpu.softmaxCrossEntropyBwd(cpu.unembedding(last, trained.wte, N, d, V), y, N, V);
    const fromScores = cpu.matmulBwdB(dScores, last, N, V, d);
    const end = cpu.layerNormBwd(cpu.matmul(dScores, trained.wte, N, V, d), h, trained.lnFGamma, N, d);
    let dh = end.dx;
    const blocks = seen.toReversed().map(({ b, ...at }) => {
      const dAct = cpu.matmulBwdA(dh, b.wFFN2, N, dFF, d);
      const dPre = cpu.geluBwd(dAct, at.pre);
      const ln2 = cpu.layerNormBwd(cpu.matmulBwdA(dPre, b.wFFN1, N, d, dFF), at.mid, b.ln2Gamma, N, d);
      const dMid = cpu.residualAdd(dh, ln2.dx);
      const dQkv = cpu.causalSdpaBwd(at.qkv, cpu.matmulBwdA(dMid, b.wAttnOut, N, d, d), 4, T, d, nHead);
      const ln1 = cpu.layerNormBwd(cpu.matmulBwdA(dQkv, b.wQKV, N, d, 3 * d), at.in, b.ln1Gamma, N, d);
      const g = {
        wFFN2: cpu.matmulBwdB(at.act, dh, N, dFF, d), wFFN1: cpu.matmulBwdB(at.ln2, dPre, N, d, dFF),
        wAttnOut: cpu.matmulBwdB(at.attn, dMid, N, d, d), wQKV: cpu.matmulBwdB(at.ln1, dQkv, N, d, 3 * d),
        ln1Gamma: ln1.dGamma, ln1Beta: ln1.dBeta, ln2Gamma: ln2.dGamma, ln2Beta: ln2.dBeta,
      };
      dh = cpu.residualAdd(dMid, ln1.dx);
      return g;
    });
    const { dWte, dWpe } = cpu.embeddingBwd(dh, x, T, V, d);
    const twins = tables({ wte: cpu.residualAdd(fromScores, dWte), wpe: dWpe, blocks: blocks.toReversed(), lnFGamma: end.dGamma, lnFBeta: end.dBeta });
    const each = Math.max(...gradients.map((g, i) => biggest(g, twins[i]) / Math.max(...twins[i].map(Math.abs))));

    // And neither knows whether they are both wrong, so walk a little way along each
    // table's gradient. The loss has to change by its length times the distance.
    const flat = E.flattenParams(trained, cfg);
    let slopes = 0;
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
      slopes = Math.max(slopes, Math.abs(slope - length) / length);
      at += g.length;
    }

    // The optimizer against its twin. Three steps, because in the first one Adam's
    // averages and their early bias cancel out.
    const together = (arrays) => Float32Array.from(arrays.flatMap((a) => [...a]));
    const clipNorm = 0.01;
    engine.loadParameters(trained);
    const twin = { weights: flat.slice(), m: new Float32Array(flat.length), v: new Float32Array(flat.length) };
    let clip = 0;
    for (let t = 1; t <= 3; t++) {
      await engine.trainStep(x, y, 1e-3, { beta1: 0.9, beta2: 0.95, eps: 1e-8, lambda: 0.1, clipNorm });
      const read = [];
      for (const table of tables(engine.gradients())) read.push(await engine.readTensor(table));
      const used = together(read);
      if (t === 1) {
        const scale = cpu.gradClipScale(gradients, clipNorm);
        clip = scale < 1 ? biggest(used, together(gradients).map((g) => g * scale)) / biggest(used, new Float32Array(used.length)) : NaN;
      }
      cpu.adamwStep(twin.weights, used, twin.m, twin.v, 1e-3, 0.9, 0.95, 1e-8, 0.1, t);
    }
    const adam = biggest(await engine.readWeights(), twin.weights) / biggest(twin.weights, flat);

    // An engine that has trained and gets new weights has to go on like a fresh one.
    const step = async (e) => {
      await e.trainStep(x, y, 1e-3, { beta1: 0.9, beta2: 0.95, eps: 1e-8, lambda: 0.1, clipNorm: 1 });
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
    const order = [];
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
    wrap(GPUComputePassEncoder, 'dispatchWorkgroups', () => {
      if (!counting) return;
      runs[current] = (runs[current] ?? 0) + 1;
      if (!order.includes(current)) order.push(current);
    });

    const again = [];
    for (let i = 0; i < 2; i++) {
      const fresh = await E.Engine.create(cfg);
      for await (const _ of train(fresh, corpus, { ...RECIPE, steps: 30, warmup: 3 }));
      again.push(await fresh.readWeights());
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
      await counted.trainStep(x, y, 1e-3, { beta1: 0.9, beta2: 0.95, eps: 1e-8, lambda: 0.1, clipNorm });
      counting = false;
      counts.push({ ...runs });
    }
    counted.destroy();
    engine.destroy();
    const wrong = counts.flatMap((seen, i) => {
      const expected = i === 0 ? RUNS : { ...RUNS, scaleInPlace: undefined };
      return Object.keys({ ...expected, ...seen }).filter((k) => expected[k] !== seen[k]).map((k) => `${k} ${seen[k]}, not ${expected[k]}`);
    });
    // zeroBuffer tidies up and has the last credit, wherever it ran.
    const listed = CREDITS.flatMap((act) => act.parts.flatMap((part) => part.shaders));
    const inOrder = order.filter((k) => k !== 'zeroBuffer').concat('zeroBuffer').join() === listed.join();
    return { forward, each, slopes, clip, adam, order: inOrder || order.join(' '), reload, finite, again: again[0].every((v, i) => Object.is(v, again[1][i])), wrong, totals: counts.map((c) => Object.values(c).reduce((a, b) => a + b, 0)) };
  });
  check('GPU and CPU agree on the scores', r.forward < 1e-3, `biggest difference ${r.forward.toExponential(1)}`);
  check('and on all 206,016 gradients', r.each < 1e-3, `biggest difference is ${r.each.toExponential(1)} of the biggest one in its table`);
  check('gradients match the slope of the loss', r.slopes < 0.01, `worst table is off by ${(100 * r.slopes).toFixed(2)}%`);
  check('a gradient that is too long gets cut the same', r.clip < 1e-3, `biggest difference is ${r.clip.toExponential(1)} of the biggest one`);
  check('and three steps of AdamW end up in the same place', r.adam < 1e-3, `biggest difference is ${r.adam.toExponential(1)} of the biggest change`);
  check('new weights start clean on an engine that has trained', r.reload === '0 weights differ', r.reload);
  check('huge numbers survive GELU', r.finite, r.finite ? 'no NaN' : 'NaN');
  check('same seed, same bytes', r.again, r.again ? 'all weights match after 30 steps' : 'weights differ');
  check('the credits have them in the order they ran', r.order === true, r.order === true ? 'zeroBuffer comes last' : r.order);
  check('the credits count right', r.wrong.length === 0, r.wrong.join(', ') || `${r.totals[1]} runs in a step, ${r.totals[0]} with a gradient that is too long`);
} finally {
  await lab.close();
}
process.exit(failed ? 1 : 0);
