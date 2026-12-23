// Which widgets to open on the bench, and where. Start it with `pnpm bench`.
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { lessons } from './lessons-in-repo.mjs';

export const ROOT = '[data-qa-root]';

/**
 * Each widget, in every way a lesson uses it, and on its own if none does.
 * @param {{ only?: string[], lessons?: string }} args
 */
export function targets(args) {
  const seen = new Map();
  const put = (name, props) => {
    const query = Object.keys(props).length ? `${name}&props=${JSON.stringify(props)}` : name;
    seen.set(query, name);
  };
  for (const { widgets } of lessons(args.lessons?.split(','))) for (const { name, props } of widgets) put(name, props);
  if (args.lessons) return [...seen.keys()];
  const demos = fileURLToPath(new URL('../../apps/docs/src/components/demos/', import.meta.url));
  const used = new Set(seen.values());
  for (const f of readdirSync(demos)) if (f.endsWith('.svelte') && !used.has(f.slice(0, -7))) put(f.slice(0, -7), {});
  if (!args.only) return [...seen.keys()];
  return args.only.flatMap((o) => (o.includes('&') ? [o] : o.split(','))).flatMap((o) => {
    const ways = [...seen].filter(([, name]) => name === o).map(([query]) => query);
    return ways.length ? ways : [o];
  });
}

export const urlFor = (target) => {
  const [name, props] = target.split('&props=');
  return `http://127.0.0.1:4400/?${new URLSearchParams({ w: name, ...(props && { props }) })}`;
};
