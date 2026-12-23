// Mounts one component the way a lesson does, at a lesson's width.
//   /?w=BayesGrid
//   /?w=GaussianForge&props={"initialMu":2}&theme=dark
import 'katex/dist/katex.min.css';
import 'svelte-mafs/core.css';
import '@site/styles/global.css';
import '@site/styles/lesson.css';
import { mount, type Component } from 'svelte';

const components = import.meta.glob<{ default: Component }>('@site/components/{demos,brand,celebrate,lesson,course,auth,m18}/*.svelte');
const query = new URLSearchParams(location.search);
const name = query.get('w');
const path = Object.keys(components).find((p) => p.endsWith(`/${name}.svelte`));
const target = document.getElementById('app')!;

document.documentElement.dataset.theme = query.get('theme') ?? 'light';
if (path) {
  mount((await components[path]()).default, { target, props: JSON.parse(query.get('props') ?? '{}') });
  target.dataset.ready = 'true';
} else {
  target.textContent = `There is no component called ${name}.`;
}
