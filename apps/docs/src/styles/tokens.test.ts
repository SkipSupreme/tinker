import { globSync, readFileSync } from 'node:fs';
import postcss from 'postcss';
import { parse } from 'svelte/compiler';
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

/**
 * How somebody without one kind of cone sees a color, on linear light, from Machado,
 * Oliveira and Fernandes (2009). https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html
 */
const EYES = {
  'full color vision': [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  'no red cones': [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  'no green cones': [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  'no blue cones': [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const times = (m: number[][], v: number[]) => m.map((row) => row.reduce((sum, x, i) => sum + x * v[i], 0));

/** In OKLab, where the same distance looks like the same difference, whatever the colors. https://bottosson.github.io/posts/oklab/ */
function seen(rgb: number[], eyes: number[][]): number[] {
  const light = times(eyes, rgb.map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4))).map((c) => Math.min(1, Math.max(0, c)));
  const cones = times([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], light);
  return times([[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]], cones.map(Math.cbrt));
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

  it.each(Object.entries(EYES))('no two chart inks look alike with %s', (_who, eyes) => {
    const inks = [...INKS, '--ink-sun'].map((name) => ({ name, at: seen(rgb(name), eyes) }));
    for (const [i, a] of inks.entries()) {
      for (const b of inks.slice(i + 1)) expect(Math.hypot(...a.at.map((x, k) => x - b.at[k])), `${a.name} and ${b.name}`).toBeGreaterThan(0.08);
    }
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

describe('the copies of the page color match the page', () => {
  const [light, dark] = [themes.light, themes.dark].map((tokens) => hexOf(tokens, '--site-bg'));

  it('in Base.astro, for the bars of the browser', () => {
    expect(readFileSync(new URL('../layouts/Base.astro', import.meta.url), 'utf8')).toContain(`{ light: '${light}', dark: '${dark}' }`);
  });

  it('in the manifest, for the installed app', () => {
    const app = JSON.parse(readFileSync(new URL('../../public/site.webmanifest', import.meta.url), 'utf8'));
    expect([app.background_color, app.theme_color]).toEqual([light, light]);
  });
});

/** The colors that svg shapes in a component have written into their attributes. */
function colorsIn(source: string): string[] {
  const found: string[] = [];
  const look = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(look);
    if (typeof node !== 'object' || node === null) return;
    const { type, name, value } = node as { type?: string; name?: string; value?: unknown };
    if (type === 'Attribute' && ['fill', 'stroke', 'stop-color', 'color'].includes(name!) && Array.isArray(value)) {
      const written = value.map((part) => (part.type === 'Text' ? part.data : 'none')).join('');
      if (!/^(none|transparent|inherit|currentColor|var\(--[\w-]+\)|url\(#.*)$/.test(written)) found.push(`${name}="${written}"`);
    }
    Object.values(node).forEach(look);
  };
  look(parse(source, { modern: true }).fragment);
  return found;
}

it('shapes in components take their color from a token too, which stylelint cannot see', () => {
  expect(colorsIn('<svg><circle fill="#f0f" /><path stroke="var(--river)" fill="none" /></svg>')).toEqual(['fill="#f0f"']);
  const files = globSync('**/*.svelte', { cwd: new URL('../components/', import.meta.url) }) as string[];
  expect(files.length).toBeGreaterThan(100);
  const bad = files.flatMap((file) => colorsIn(readFileSync(new URL(`../components/${file}`, import.meta.url), 'utf8')).map((c) => `${file}: ${c}`));
  expect(bad).toEqual([]);
});
