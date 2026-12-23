import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

const css = postcss.parse(readFileSync(new URL('./global.css', import.meta.url), 'utf8'));

function tokensOf(selector: string): Map<string, string> {
  const out = new Map<string, string>();
  css.walkRules((rule) => {
    if (rule.selectors.includes(selector)) rule.walkDecls(/^--/, (d) => void out.set(d.prop, d.value));
  });
  return out;
}

const light = tokensOf(':root');
const themes = {
  light,
  dark: new Map([...light, ...tokensOf(':root[data-theme="dark"]')]),
};

function hexOf(tokens: Map<string, string>, name: string): string {
  const value = tokens.get(name);
  if (value === undefined) throw new Error(`${name} is not defined in global.css`);
  return value.startsWith('var(') ? hexOf(tokens, value.slice(4, -1)) : value;
}

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function luminance(rgb: number[]): number {
  const [r, g, b] = rgb.map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: number[], b: number[]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const SURFACES = ['--site-bg', '--site-surface', '--demo-card', '--demo-stage', '--band-river', '--band-sand', '--band-mint', '--band-butter'];
const TEXT = ['--site-fg', '--site-fg-muted', '--river', '--ok-text', '--ink-red-text', '--ink-orange-text', '--ink-sun-text', '--ink-teal-text', '--ink-sea-text'];
const INKS = ['--ink-red', '--ink-orange', '--ink-teal', '--ink-sea'];

describe.each(Object.entries(themes))('%s theme', (_theme, tokens) => {
  const rgb = (name: string) => channels(hexOf(tokens, name));

  it.each(TEXT)('%s is readable on every surface', (text) => {
    for (const surface of SURFACES) {
      expect(contrast(rgb(text), rgb(surface)), `${text} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(INKS)('%s text is readable on a pale tint of the same ink', (ink) => {
    const tint = rgb(ink).map((c, i) => c * 0.14 + rgb('--demo-card')[i] * 0.86);
    expect(contrast(rgb(`${ink}-text`), tint)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(INKS)('%s marks stand out from chart backgrounds', (ink) => {
    for (const surface of ['--demo-card', '--demo-stage']) {
      expect(contrast(rgb(ink), rgb(surface)), `${ink} on ${surface}`).toBeGreaterThanOrEqual(3);
    }
  });

  it.each(INKS)('words on a solid %s button are readable', (ink) => {
    expect(contrast(rgb('--on-ink'), rgb(`${ink}-text`))).toBeGreaterThanOrEqual(4.5);
  });

  // https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html
  it('the edge of a box or an option can be seen', () => {
    for (const surface of [...SURFACES, '--input-bg']) {
      expect(contrast(rgb('--input-border'), rgb(surface)), `--input-border on ${surface}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('button text is readable', () => {
    expect(contrast(rgb('--cta-fg'), rgb('--cta'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(rgb('--river-fg'), rgb('--river'))).toBeGreaterThanOrEqual(4.5);
  });
});

it('the browser chrome colors in Base.astro match the page', () => {
  const base = readFileSync(new URL('../layouts/Base.astro', import.meta.url), 'utf8');
  expect(base).toContain(`{ light: '${hexOf(themes.light, '--site-bg')}', dark: '${hexOf(themes.dark, '--site-bg')}' }`);
});
