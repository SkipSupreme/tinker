import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seededRng } from './engine';
import { onCpu, openFile } from './model';
import recorded from './reference-run.json';
import { write } from './sampler';
import { decode, encode } from './text';

const lesson = (slug: string) => readFileSync(new URL(`../../content/lessons/${slug}.mdx`, import.meta.url), 'utf8');

describe('what the lessons quote is what the model wrote', () => {
  it.each([
    [0, 'r3BR!ywVH-UXju;DzaYOqlAx'],
    [100, "Whe'meind weved"],
    [100, 'An houtrlotheare fothend'],
    [700, 'MORUMCAUS:'],
    [2000, 'CORIOLANUS:'],
  ])('at step %i: %s', (step, quote) => {
    expect(lesson('watch-it-learn')).toContain(quote);
    expect(recorded.stops.find((s) => s.step === step)!.text).toContain(quote);
  });

  it.each([
    [0.1, 'The would the shall the shall be the shall be the will'],
    [2, 'Gulse,i, blUT; gyfelf;-wine-Eyir!'],
  ])('at temperature %f: %s', async (temperature, quote) => {
    expect(lesson('now-make-it-talk')).toContain(quote);
    const file = readFileSync(new URL('../../../public/m18/reference.bin', import.meta.url));
    const { weights } = await openFile(new Uint8Array(file).buffer);
    const start = encode('ROMEO:\n');
    let text = '';
    for await (const { id } of write(onCpu(weights), start, 180, { temperature, topK: 65, topP: 1 }, seededRng('dice 1'))) {
      text += decode([id]);
      if (text.includes(quote)) break;
    }
    expect(text).toContain(quote);
  }, 60_000);
});
