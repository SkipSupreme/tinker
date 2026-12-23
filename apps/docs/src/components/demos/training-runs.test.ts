import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ending, heldOut, highest, lowest, type TrainingRun } from './run-chart';
import { QUOTED, RUNS, type RunName } from './training-runs';

const kept: Record<string, TrainingRun['heldOut']> = { ...QUOTED, ...Object.fromEntries(Object.entries(RUNS).map(([name, run]) => [name, run.heldOut])) };
const nats = (hundredths: number | null) => ((hundredths ?? NaN) / 100).toFixed(2);
const first = (name: string) => nats(kept[name][0]);
const end = (name: string) => nats(kept[name][20]);
const best = (name: string) => {
  const losses = kept[name].map((loss) => loss ?? Infinity);
  const low = Math.min(...losses);
  return { loss: nats(low), step: (100 * losses.indexOf(low)).toLocaleString('en-US') };
};

it('has the same number of readings in every run', () => {
  for (const { loss, heldOut: marks } of Object.values(RUNS)) {
    expect(loss).toHaveLength(251);
    expect(marks).toHaveLength(21);
  }
});

// Each sentence is put together from the runs, and the lesson has to say it. If a run is recorded again and
// comes out differently, change the lesson.
describe('the lessons say what the runs show', () => {
  const lesson = (slug: string) => readFileSync(new URL(`../../content/lessons/${slug}.mdx`, import.meta.url), 'utf8');
  const row = (name: string, text: string) => `| ${text} | ${best(name).loss}, at ${best(name).step === '2,000' ? 'the end' : `step ${best(name).step}`} | ${end(name)} |`;

  it.each([
    ['when-your-model-memorizes', [
      row('text5k', '5,000 characters'),
      row('little', '20,000'),
      row('text50k', '50,000'),
      row('text200k', '200,000'),
      row('full', 'All of it, a million'),
    ]],
    ['ways-to-keep-weights-small', [
      `| As it is, with weight decay 0.1 | ${end('full')} | ${end('little')} |`,
      `| No weight decay | ${end('noDecay')} | ${end('littleNoDecay')} |`,
      `| Ten times the weight decay | ${end('moreDecay')} | ${end('littleMoreDecay')} |`,
      `| Dropout with $p = 0.2$ | ${end('dropout')} | ${end('littleDropout')} |`,
    ]],
    ['why-your-gradients-explode', [
      `| 0 | ${first('zeros')} | ${end('zeros')} |`,
      `| 0.002 | ${first('smallStart')} | ${end('smallStart')} |`,
      `| 0.02, yours | ${first('full')} | ${end('full')} |`,
      `| 0.1 | ${first('bigStart')} | ${end('bigStart')} |`,
      `| 1 | ${first('hugeStart')} | ${end('hugeStart')} |`,
      `The loss never left ${end('neither')}`,
    ]],
    ['normalize-what-exactly', [
      `it ended at a loss of ${end('noNorm')} on text it hadn't seen, and with them it gets to ${end('full')}`,
      `It went to ${end('wildWithNorm')} and never jumped.`,
    ]],
    ['tricks-that-make-depth-possible', [
      `the model ends at ${end('noNorm')} instead of ${end('full')}`,
      `after 2,000 it's at ${end('noShortcut')}.`,
      `it ends at a loss of ${end('noShortcut')} instead of ${end('full')}.`,
      `got ${end('gpt2Start')} instead of ${end('full')}`,
    ]],
  ])('%s', (slug, sentences) => {
    const text = lesson(slug);
    for (const sentence of sentences) expect(text).toContain(sentence);
  });
});

it('backs up what the lessons say without a number', () => {
  const at = (name: string) => (kept[name][20] ?? NaN) / 100;
  // Lesson 3: 0.1 beats ours, with all three sets of draws. Two seeds are about 0.02 apart.
  for (const [big, ours] of [['bigStart', 'full'], ['bigStartOtherSeed', 'otherSeed'], ['bigStartThirdSeed', 'thirdSeed']]) {
    expect(at(big)).toBeLessThan(at(ours) - 0.05);
  }
  // Lesson 4: it learned badly with the rate climbing to 0.3, but it never blew up.
  expect(at('wilderWithNorm')).toBeGreaterThan(2.5);
  expect(kept.wilderWithNorm.every((loss) => loss !== null && loss < 430)).toBe(true);
  // Lesson 5: GPT-2's smaller start changes no more than another seed does, and the warmup hardly shows.
  expect(Math.abs(at('gpt2Start') - at('full'))).toBeLessThan(Math.abs(at('otherSeed') - at('full')) + 0.01);
  expect(at('fullCold')).toBeCloseTo(at('full'), 1);
});

describe('the widgets say what the runs show', () => {
  const RUN = (name: RunName) => RUNS[name];

  it('blows up the way LossCurveDoctor says', () => {
    const { loss, steps } = RUN('wild');
    const apart = steps / 250;
    expect(ending(RUN('wild'))).toBeNull();
    expect(loss.findIndex((one) => one === null) * apart).toBe(410);
    expect(Math.floor(highest(RUN('wild')) / 1000)).toBe(36);
    expect(ending(RUN('wildAgain'))).toBeNull();
    expect(heldOut(RUN('wildAgain')).length).toBeGreaterThan(heldOut(RUN('wild')).length);
    expect(highest(RUN('wildSlower'))).toBeLessThan(4.3);
  });

  it('has a lowest dot to stop at, and a worse end', () => {
    const run = RUN('little');
    expect(lowest(run)).toBe(3);
    expect(ending(run)).toBeGreaterThan(Math.log(65));
  });

  it('gets nowhere without shortcuts', () => {
    // 3.35 is the score for knowing how common each letter is.
    for (const name of ['noShortcut', 'noShortcutCold'] as const) expect(ending(RUN(name))).toBeCloseTo(3.35, 1);
    for (const name of ['neither', 'neitherCold', 'zeros', 'zerosFast'] as const) expect(ending(RUN(name))).toBeCloseTo(Math.log(65), 1);
  });
});
