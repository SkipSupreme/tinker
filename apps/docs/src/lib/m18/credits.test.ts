import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CREDITS, RUNS } from './credits';

const parts = CREDITS.flatMap((c) => c.parts);

describe('the credits', () => {
  it('name every shader once', () => {
    expect(parts.flatMap((p) => p.shaders).sort()).toEqual(Object.keys(RUNS).sort());
  });

  it('come to as many lines as the lesson says', () => {
    const folder = new URL('./engine/kernels/', import.meta.url);
    const lines = readdirSync(folder).reduce((n, f) => n + readFileSync(new URL(f, folder), 'utf8').trimEnd().split('\n').length, 0);
    const lesson = readFileSync(new URL('../../content/lessons/the-credits-roll.mdx', import.meta.url), 'utf8');
    expect(lesson).toContain(`${lines} lines`);
  });

  it.each(parts.flatMap((p) => p.lesson ?? []))('call $slug by its title', ({ slug, title }) => {
    const lesson = readFileSync(new URL(`../../content/lessons/${slug}.mdx`, import.meta.url), 'utf8');
    const line = lesson.split('\n').find((l) => l.startsWith('title: '))!.slice(7);
    expect(line.replace(/^(["'])(.*)\1$/, '$2')).toBe(title);
  });
});
