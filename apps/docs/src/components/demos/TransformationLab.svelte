<script lang="ts">
  /**
   * The four moves that turn one curve into a family, y = a f(k(x + c)) + v.
   *   outside  add to f(x) or multiply it: up, and taller
   *   inside   add to x or multiply it: across, and narrower, and backwards
   *   match    all four at once, with a dashed curve to land on
   *   twins    two different moves that put 2^x in the same place
   */
  import { untrack } from 'svelte';
  import { Coordinates, Line, Mafs, Plot, Point, Tex, Vector, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { speak } from '../../lib/speak';
  import { sum, term, tidy, wholeGrid } from './algebra';

  type Mode = 'outside' | 'inside' | 'match' | 'twins';
  const { mode = 'match' }: { mode?: Mode } = $props();

  type Name = 'square' | 'root' | 'abs' | 'wave' | 'power';
  interface Parent {
    f: (x: number) => number;
    /** The formula, with something other than a plain x inside. */
    write: (inside: string) => string;
    /** Points that get an arrow to where the move takes them. */
    marks: number[];
  }
  const bracket = (inside: string) => (inside === 'x' ? 'x' : `(${inside})`);
  const PARENTS: Record<Name, Parent> = {
    square: { f: (x) => x * x, write: (i) => `${bracket(i)}^2`, marks: [-1, 0, 1] },
    root: { f: Math.sqrt, write: (i) => `\\sqrt{${i}}`, marks: [0, 1, 4] },
    abs: { f: Math.abs, write: (i) => `\\lvert ${i} \\rvert`, marks: [-2, 0, 2] },
    wave: { f: Math.sin, write: (i) => `\\sin${i === 'x' ? ' x' : bracket(i)}`, marks: [-Math.PI / 2, Math.PI / 2] },
    power: { f: (x) => 2 ** x, write: (i) => `2^{${i}}`, marks: [-1, 0, 1] },
  };
  const NAMES = Object.keys(PARENTS) as Name[];

  /** The numbers in y = a f(k(x + c)) + v. */
  interface Numbers {
    a: number;
    k: number;
    c: number;
    v: number;
  }
  const STILL: Numbers = { a: 1, k: 1, c: 0, v: 0 };
  const PUZZLES: { parent: Name; to: Numbers }[] = [
    { parent: 'root', to: { a: 1, k: 1, c: 3, v: -2 } },
    { parent: 'abs', to: { a: -2, k: 1, c: -1, v: 3 } },
    { parent: 'wave', to: { a: 2, k: 2, c: 0, v: 1 } },
  ];
  const TWIN = { parent: 'power', to: { a: 2, k: 1, c: 0, v: 0 } } as const;

  let puzzle = $state(0);
  const goal = $derived(mode === 'match' ? PUZZLES[puzzle] : mode === 'twins' ? TWIN : null);
  let picked = $state<Name>(untrack(() => (mode === 'outside' ? 'square' : 'root')));
  const name = $derived(goal ? goal.parent : picked);
  const parent = $derived(PARENTS[name]);
  // One curve on top of another looks like one curve, so the first lab starts moved.
  let n = $state<Numbers>(untrack(() => ({ ...STILL, v: mode === 'outside' ? 1 : 0 })));

  const curve = (f: Parent['f'], { a, k, c, v }: Numbers) => (x: number) => a * f(k * (x + c)) + v;
  const mine = $derived(curve(parent.f, n));

  /** The formula the way a person would write it, with no 1x and no + 0. */
  function formula({ write }: Parent, { a, k, c, v }: Numbers): string {
    const shifted = sum('x', tidy(c));
    const inside = k === 1 ? shifted : k === 0 ? '0x' : term(tidy(k), c === 0 ? 'x' : `(${shifted})`);
    const body = write(inside);
    const front = a === 0 || (name === 'power' && Math.abs(a) !== 1) ? `${tidy(a)} \\cdot ${body}` : term(tidy(a), body);
    return sum(front, tidy(v));
  }

  // --- what each number does, in words
  const TALL: Record<string, string> = { 0.5: 'half as tall', 1.5: '1.5 times as tall', 2: 'twice as tall', 2.5: '2.5 times as tall', 3: '3 times as tall' };
  const WIDE: Record<string, string> = { 0.5: 'twice as wide', 1.5: 'two thirds as wide', 2: 'half as wide', 2.5: 'two fifths as wide', 3: 'a third as wide' };
  const slide = (by: number, plus: string, minus: string) => (by === 0 ? "doesn't move" : `${by > 0 ? plus : minus} ${Math.abs(by)}`);
  function stretch(by: number, sizes: Record<string, string>, flip: string, same: string): string {
    if (by === 0) return 'squashed flat';
    return [by < 0 ? flip : '', sizes[Math.abs(by)] ?? ''].filter(Boolean).join(', ') || same;
  }
  const signed = (by: number) => `${by < 0 ? '-' : '+'} ${Math.abs(by)}`;

  interface Move {
    key: keyof Numbers;
    most: number;
    step: number;
    name: string;
    math: (by: number) => string;
    says: (by: number) => string;
  }
  const UP: Move = { key: 'v', most: 3, step: 1, name: 'Add outside', math: (v) => `f(x) ${signed(v)}`, says: (v) => slide(v, 'up', 'down') };
  const TALLER: Move = { key: 'a', most: 3, step: 0.5, name: 'Multiply outside', math: (a) => `${a} \\cdot f(x)`, says: (a) => stretch(a, TALL, 'upside down', 'same height') };
  const ACROSS: Move = { key: 'c', most: 3, step: 1, name: 'Add inside', math: (c) => `f(x ${signed(c)})`, says: (c) => slide(c, 'left', 'right') };
  const NARROWER: Move = { key: 'k', most: 3, step: 0.5, name: 'Multiply inside', math: (k) => `f(${k} \\cdot x)`, says: (k) => stretch(k, WIDE, 'mirrored', 'same width') };
  const MOVES: Record<Mode, Move[]> = {
    outside: [UP, TALLER],
    inside: [ACROSS, NARROWER],
    match: [UP, ACROSS, TALLER, NARROWER],
    twins: [ACROSS, TALLER],
  };

  // --- arrows from the parent to the moved curve: straight up outside, straight across inside
  const arrows = $derived.by(() => {
    if (goal || n.k === 0) return [];
    return parent.marks.map((x): [Vec2, Vec2] => [
      [x, parent.f(x)],
      [x / n.k - n.c, n.a * parent.f(x) + n.v],
    ]);
  });

  // --- landing on the dashed curve
  const VIEW: { x: Vec2; y: Vec2 } = { x: [-5.5, 5.5], y: [-4.5, 4.5] };
  const target = $derived(goal ? curve(PARENTS[goal.parent].f, goal.to) : null);
  const landed = $derived.by(() => {
    if (!target) return false;
    for (let x = VIEW.x[0]; x <= VIEW.x[1]; x += 0.37) {
      const [p, q] = [mine(x), target(x)];
      if (Number.isNaN(p) !== Number.isNaN(q) || Math.abs(p - q) > 1e-6) return false;
    }
    return true;
  });
  /** Which single moves have landed the twin so far. */
  let ways = $state({ across: false, taller: false });

  let stage: HTMLDivElement;
  let marked = $state(false);
  function moved() {
    if (!landed) return;
    if (mode === 'twins') {
      const before = ways.across && ways.taller;
      if (n.a === 1) ways.across = true;
      if (n.c === 0) ways.taller = true;
      if (!before && ways.across && ways.taller) celebrateCorrect(stage);
    } else if (!marked) {
      marked = true;
      celebrateCorrect(stage);
    }
  }

  function nextPuzzle() {
    puzzle = (puzzle + 1) % PUZZLES.length;
    n = { ...STILL };
    marked = false;
  }
  const put = (key: keyof Numbers, by: number) => {
    n[key] = by;
    moved();
  };
  const still = $derived((Object.keys(STILL) as (keyof Numbers)[]).every((key) => n[key] === STILL[key]));
</script>

<div class="widget">
  <p class="try">
    {#if mode === 'outside'}
      Move both sliders. What do these numbers do to the curve?
    {:else if mode === 'inside'}
      Now the numbers go inside the brackets. Before you make it <Tex math="f(x + 2)" />, guess which way the curve will go.
    {:else if mode === 'match'}
      Put the orange curve on top of the dashed one.
    {:else}
      Put the orange curve on the dashed one with one slider. Then reset, and do it with the other.
    {/if}
  </p>

  {#if !goal}
    <div class="picker" role="group" aria-label="Parent">
      {#each NAMES as option (option)}
        <button type="button" aria-pressed={name === option} aria-label={speak(PARENTS[option].write('x'))} onclick={() => (picked = option)}><Tex math={PARENTS[option].write('x')} /></button>
      {/each}
    </div>
  {/if}

  <div class="body">
    <div class="stage" bind:this={stage}>
      <Mafs width={440} height={360} viewBox={VIEW} label="The parent curve and the moved curve">
        {#each wholeGrid(VIEW) as line}
          <Line.Segment {...line} color="var(--mafs-grid-color)" weight={1} />
        {/each}
        {#if target}<Plot.OfX y={target} color="var(--ink-teal)" weight={4} style="dashed" />{/if}
        <Plot.OfX y={parent.f} color="var(--ink-sea)" weight={2} />
        <Plot.OfX y={mine} color="var(--ink-orange)" weight={3} />
        <Coordinates.Cartesian grid={false} />
        {#each arrows as [from, to]}
          <Vector tail={from} tip={to} color="var(--site-fg)" weight={1.5} />
          <Point x={from[0]} y={from[1]} color="var(--ink-sea)" />
        {/each}
      </Mafs>
    </div>

    <div class="side">
      <ul class="names">
        <li><i class="sea"></i><Tex math={`f(x) = ${parent.write('x')}`} /></li>
        <li><i class="orange"></i><Tex math={`y = ${formula(parent, n)}`} /></li>
      </ul>
      <div class="moves">
        {#each MOVES[mode] as { key, most, step, name, math, says } (key)}
          <label>
            <Tex math={math(n[key])} />
            <span class={['says', { long: step < 1 }]}>{says(n[key])}</span>
            <input
              type="range"
              min={-most}
              max={most}
              {step}
              bind:value={() => n[key], (by) => put(key, by)}
              aria-label={name}
              aria-valuetext="{n[key]}, {says(n[key])}"
            />
          </label>
        {/each}
      </div>
    </div>
  </div>

  {#if goal}
    <div class="foot">
      <p role="status">
        {#if mode === 'match'}
          {landed ? "That's it." : `Curve ${puzzle + 1} of ${PUZZLES.length}`}
        {:else if ways.across && ways.taller}
          One curve, two moves: <Tex math="2^{'{'}x + 1{'}'} = 2 \cdot 2^x" />
        {:else if landed}
          That's one way.
        {/if}
      </p>
      <button type="button" disabled={still} onclick={() => (n = { ...STILL })}>Reset</button>
      {#if mode === 'match'}<button type="button" onclick={nextPuzzle}>Next</button>{/if}
    </div>
  {/if}
</div>

<style>
  .widget {
    display: grid;
    gap: 0.9rem;
    padding: clamp(0.9rem, 3vw, 1.25rem);
    background: var(--demo-card);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    box-shadow: var(--shadow-card);
    font-size: 1rem;
    line-height: 1.5;
  }
  p { margin: 0; }
  .try { font-weight: 600; }

  .picker { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  button {
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    cursor: pointer;
  }
  button:hover:enabled { border-color: var(--river); }
  button:disabled { opacity: 0.5; cursor: default; }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .body { display: grid; gap: 1rem 1.5rem; }
  .stage {
    align-self: center;
    overflow: hidden;
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
    user-select: none;
    -webkit-user-select: none;
  }
  .stage :global(svg) { width: 100%; height: auto; }

  .side { display: grid; gap: 1rem; align-content: center; }
  .names { display: grid; gap: 0.35rem; margin: 0; padding: 0; list-style: none; font-size: 1.1rem; }
  .names li { margin: 0; white-space: nowrap; }
  i { display: inline-block; width: 1.5rem; margin-right: 0.6rem; border-top: 3px solid; vertical-align: middle; }
  .sea { color: var(--ink-sea); }
  .orange { color: var(--ink-orange); }

  .moves { display: grid; grid-template-columns: 1fr 1fr; gap: 0.9rem 1.5rem; }
  label { display: grid; align-content: start; font-variant-numeric: tabular-nums; }
  /* Under the slider, which then stays put when the words take two lines. */
  .says { grid-row: 3; color: var(--ink-orange-text); font-weight: 600; }
  /* Room for "upside down, twice as tall", so what comes below stays put too. */
  .long { min-height: 3em; }
  input { width: 100%; }

  .foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0.5rem; }
  .foot p { flex: 1; font-weight: 600; }

  @media (min-width: 700px) {
    .body { grid-template-columns: 1.35fr 1fr; }
    .moves { grid-template-columns: 1fr; gap: 0.5rem; }
    label { grid-template-columns: auto 1fr; gap: 0 0.75rem; align-items: baseline; }
    .says { grid-area: 1 / 2; min-height: 0; text-align: right; }
    input { grid-column: 1 / -1; }
  }
</style>
