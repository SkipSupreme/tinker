import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { onCpu, openFile } from '../../lib/m18/model';
import run from '../../lib/m18/reference-run.json';
import { rank, write } from '../../lib/m18/sampler';
import { decode, encode, VOCAB } from '../../lib/m18/text';
import batch from './first-batch.json';
import data from './next-letter.json';

/** The words of a lesson on one line, so a figure can be looked up together with what's said about it. */
const lesson = (slug: string): string => readFileSync(new URL(`../../content/lessons/${slug}.mdx`, import.meta.url), 'utf8').replace(/\s+/g, ' ');
const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

// Record the run again, or train other weights, and these say which sentences to change.
describe('the figures that module 17 quotes', () => {
  const { loss, stops } = run;

  it('about the recorded run', () => {
    const text = lesson('what-the-loss-curve-is-telling-you');
    const ups = (from: number) => loss.filter((l, i) => i >= from && l > loss[i - 1]).length;
    expect(text).toContain(`Over its last thousand steps the loss went up on ${Math.round((100 * ups(1000)) / 1000)}% of them.`);

    const last = loss.slice(-100);
    const spread = Math.sqrt(mean(last.map((l) => (l - mean(last)) ** 2)));
    expect(text).toContain(`moves the loss by about ${spread.toFixed(2)} either way`);
    // The two numbers the chart shows for the same stretch, each the mean of the 100 steps up to there.
    expect(text).toContain(`Over the last 500 steps that average came down from ${mean(loss.slice(1401, 1501)).toFixed(2)} to ${mean(last).toFixed(2)}.`);

    expect(text).toContain(`the model scores ${mean(last).toFixed(2)} on the text it trains on and ${stops.at(-1)!.loss.toFixed(2)} on the text it doesn't`);
    expect(text).toContain(`those tests went from ${stops[0].loss.toFixed(2)} down to ${stops.at(-1)!.loss.toFixed(2)}`);
    expect(stops).toHaveLength(10);

    const at100 = mean(loss.slice(95, 105));
    expect(text).toContain(`The first 100 steps bring the loss down by ${(loss[0] - at100).toFixed(1)}. The other 1,900 manage ${(at100 - mean(last)).toFixed(2)} between them.`);
  });

  it('about its first batch', () => {
    const text = lesson('wrapping-the-training-loop');
    const average = mean(batch.before.flat()) / 100;
    expect(average).toBeCloseTo(loss[0], 2);
    expect(text).toContain(`It came to ${average.toFixed(2)} for this batch, which is the first point on our loss curve.`);

    const [starts, inside]: number[][] = [[], []];
    batch.pieces.forEach((piece, row) =>
      batch.after[row].forEach((l, i) => {
        const [before, answer] = [piece[i], piece[i + 1]];
        if (/[a-z]/i.test(answer) && before !== "'") (/[a-z]/i.test(before) ? inside : starts).push(l / 100);
      }),
    );
    expect(text).toContain(`the first letter of a word costs ${mean(starts).toFixed(2)} on average, and the letters inside words cost ${mean(inside).toFixed(2)}.`);

    const worst = Math.max(...batch.after.flat());
    const row = batch.after.findIndex((losses) => losses.includes(worst));
    const place = batch.after[row].indexOf(worst);
    expect([row + 1, place + 1]).toEqual([2, 26]);
    expect(batch.pieces[row].slice(0, place + 1)).toMatch(/It is an here$/);
    expect(text).toContain('The worst guess of all is in the second row, at place 26.');
  });

  it('about one line of a play', () => {
    const text = lesson('how-distributions-become-text');
    const kept = (read: string, temperature: number) => {
      expect(data.line.startsWith(read)).toBe(true);
      return rank(data.scores[read.length], { temperature, topK: 65, topP: 0.9 });
    };
    expect(kept('My', 1).kept).toBe(1);
    expect(VOCAB[kept('My', 1).ids[0]]).toBe(' ');
    expect(text).toContain(`almost any word could come next, and ${kept('My tongue ', 1).kept} letters stay.`);
    expect(kept('My tongue will tell the ange', 1).kept).toBe(9);
    expect(text).toContain('At 0.90 nine letters stay in.');
    expect(kept('My tongue will tell the ange', 0.5).kept).toBe(4);
    expect(text).toContain("Turn the temperature down to 0.5 and it's only four");
  });

  it('about the trained model, whose scores are in the two data files', async () => {
    const file = readFileSync(new URL('../../../public/m18/reference.bin', import.meta.url));
    const next = onCpu((await openFile(new Uint8Array(file).buffer)).weights);
    const everything = { temperature: 1, topK: 65, topP: 1 };

    const plays = readFileSync(new URL('../../../public/m18/tinyshakespeare.txt', import.meta.url), 'utf8');
    const place = plays.indexOf(data.line) + 28;
    const scores = await next(encode(plays.slice(place - 64, place)));
    data.scores[28].forEach((score, id) => expect(Math.abs(score - scores[id])).toBeLessThan(0.01));

    // The second piece of the batch, as far as "It is an here".
    const read = batch.pieces[1].slice(0, 26);
    const guess = rank(await next(encode(read)), everything);
    expect(VOCAB[guess.ids[0]]).toBe(' ');
    expect(lesson('wrapping-the-training-loop')).toContain(`gave a space a chance of ${Math.round(100 * guess.p[0])}%.`);
    const wrong = guess.p[guess.ids.indexOf(VOCAB.indexOf(batch.pieces[1][26]))];
    expect(-Math.log(wrong)).toBeCloseTo(batch.after[1][25] / 100, 1);

    let greedy = '';
    for await (const { id } of write(next, encode('ROMEO:\n'), 45, { ...everything, topK: 1 }, () => 0)) greedy += decode([id]);
    expect(lesson('how-distributions-become-text')).toContain(`\`${greedy.trim()}\``);
  }, 120_000);
});
