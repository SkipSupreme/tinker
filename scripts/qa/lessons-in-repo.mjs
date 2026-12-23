// The lessons as they are written, for comparing with what is on the page.
import { readdirSync, readFileSync } from 'node:fs';
import { widgetsIn } from '../../apps/docs/scripts/questions.mjs';

const folder = new URL('../../apps/docs/src/content/lessons/', import.meta.url);

/** @returns {{ slug: string, widgets: { name: string, props: object }[] }[]} */
export const lessons = (only) => {
  const all = readdirSync(folder).filter((f) => f.endsWith('.mdx')).map((f) => f.slice(0, -4));
  const unknown = (only ?? []).filter((slug) => !all.includes(slug));
  if (unknown.length) throw new Error(`There is no lesson called ${unknown.join(' or ')}.`);
  return (only ?? all).map((slug) => ({ slug, widgets: widgetsIn(readFileSync(new URL(`${slug}.mdx`, folder), 'utf8')) }));
};
