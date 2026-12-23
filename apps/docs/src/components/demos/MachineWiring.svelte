<script lang="ts">
  /**
   * Two machines on one pipe.
   *   run         drag a number through both and watch it change
   *   swap        pick the rules and compare the two orders
   *   undo        pick the second machine so that every number comes back
   *   undoSquare  the same for x squared, where nothing brings them all back
   */
  import { Tex } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { frac, plain } from './algebra';

  type Mode = 'run' | 'swap' | 'undo' | 'undoSquare';
  const { mode = 'swap' }: { mode?: Mode } = $props();

  let widget: HTMLDivElement;

  // --- run and swap
  interface Rule {
    name: string;
    run: (x: number) => number;
    /** The rule with a number put in for x. */
    filled: (x: number) => string;
  }
  const RULES: Rule[] = [
    { name: '2x + 1', run: (x) => 2 * x + 1, filled: (x) => `2(${x}) + 1` },
    { name: 'x²', run: (x) => x * x, filled: (x) => (x < 0 ? `(${x})^2` : `${x}^2`) },
    { name: 'x + 3', run: (x) => x + 3, filled: (x) => `${x} + 3` },
    { name: 'x − 1', run: (x) => x - 1, filled: (x) => `${x} - 1` },
    { name: '2x', run: (x) => 2 * x, filled: (x) => `2(${x})` },
    { name: '3x', run: (x) => 3 * x, filled: (x) => `3(${x})` },
  ];
  /** Every x on the slider. */
  const XS = Array.from({ length: 11 }, (_, i) => i - 5);
  /** How far along the pipe, in percent, each machine starts and ends. The columns in the CSS match. */
  const [IN_1, OUT_1, IN_2, OUT_2] = [13, 44, 56, 87];

  type Name = 'f' | 'g';
  let x = $state(3);
  let ball = $state(0);
  let choice = $state<Record<Name, number>>({ f: 0, g: 1 });
  let order = $state<[Name, Name]>(['f', 'g']);
  /** Orders they have run to the end. Both results stay up from then on. */
  let done = $state({ f: false, g: false });

  const rule = (name: Name) => RULES[choice[name]];
  const both = (first: Name, second: Name, at: number) => rule(second).run(rule(first).run(at));
  const [first, second] = $derived(order);
  const middle = $derived(rule(first).run(x));
  const end = $derived(rule(second).run(middle));
  const fThenG = $derived(both('f', 'g', x));
  const gThenF = $derived(both('g', 'f', x));
  const alwaysSame = $derived(XS.every((at) => both('f', 'g', at) === both('g', 'f', at)));

  $effect(() => {
    if (ball >= OUT_2) done[first] = true;
  });

  // --- undo
  interface Attempt {
    tex: string;
    run: (y: number) => number;
    /** The answer, written exactly. Only needed when its decimals go on. */
    exact?: (y: number) => string;
    note: string;
  }
  const reciprocal = { tex: '\\tfrac{1}{x}', run: (y: number) => 1 / y, exact: (y: number) => frac(1, y) };
  const UNDO: { first: string; run: (x: number) => number; attempts: Attempt[] } = $derived(
    mode === 'undo'
      ? {
          first: '2x + 1',
          run: (n) => 2 * n + 1,
          attempts: [
            { tex: '\\tfrac{x}{2} - 1', run: (n) => n / 2 - 1, note: 'Right moves, wrong order. Adding 1 happened last, so it has to come off first.' },
            { ...reciprocal, note: 'That divides 1 by the output, which undoes nothing. Only −1 came back, and that was luck.' },
            { tex: '\\tfrac{x - 1}{2}', run: (n) => (n - 1) / 2, note: 'Every number came back. This one is the inverse.' },
          ],
        }
      : {
          first: 'x^2',
          run: (n) => n * n,
          attempts: [
            { tex: '\\tfrac{x}{2}', run: (n) => n / 2, note: 'Squaring multiplies a number by itself, and halving does not undo that. 0 and 2 came back by luck.' },
            { ...reciprocal, note: 'Only 1 came back, by luck, and 1 divided by 0 is no number at all.' },
            { tex: '\\sqrt{x}', run: Math.sqrt, note: '3 and −3 both turned into 9. The 9 does not say which one it came from, and √ picks 3 every time.' },
          ],
        },
  );
  const INPUTS = [-3, -2, -1, 0, 1, 2, 3];
  let picked = $state<number | null>(null);
  let gate = $state(false);
  const attempt = $derived(picked === null ? null : UNDO.attempts[picked]);
  const trips = $derived(
    INPUTS.map((n) => {
      const out = UNDO.run(n);
      const back = attempt ? attempt.run(out) : NaN;
      return { n, out, back, home: back === n, kept: !gate || n >= 0 };
    }),
  );
  const allHome = $derived(trips.every((t) => t.home || !t.kept));
  let celebrated = false;
  $effect(() => {
    if (!allHome || celebrated) return;
    celebrated = true;
    celebrateCorrect(widget);
  });
</script>

{#snippet machine(name: Name, input: number, reached: boolean)}
  <div class="machine {name}">
    <span class="rule">
      <Tex math={`${name}(x) =`} />
      {#if mode === 'run'}
        <Tex math={rule(name).name.replace('²', '^2')} />
      {:else}
        <select bind:value={choice[name]} onchange={() => ((ball = 0), (done = { f: false, g: false }))} aria-label={`Rule for ${name}`}>
          {#each RULES as { name: text }, i}<option value={i}>{text}</option>{/each}
        </select>
      {/if}
    </span>
    <span class="work">{#if reached}<Tex math={rule(name).filled(input)} />{/if}</span>
  </div>
{/snippet}

<div class="widget" bind:this={widget}>
  <p class="try">
    {#if mode === 'run'}
      Drag the ball through both machines.
    {:else if mode === 'swap'}
      Take the ball through, swap the order, and compare. Can you find two rules where the order makes no difference?
    {:else if mode === 'undo'}
      Pick a <Tex math="g" /> that undoes <Tex math="f" />, so every number comes back.
    {:else}
      Same job, harder machine. Can any <Tex math="g" /> bring them all back?
    {/if}
  </p>

  {#if mode === 'run' || mode === 'swap'}
    <div class="pipe">
      {@render machine(first, x, ball >= IN_1)}
      {@render machine(second, middle, ball >= IN_2)}
      <input
        class="ball"
        type="range"
        min="0"
        max="100"
        bind:value={ball}
        aria-label="Ball in the pipe"
        aria-valuetext={`carrying ${plain(ball < OUT_1 ? x : ball < OUT_2 ? middle : end)}`}
      />
      <span class="number at-start">{plain(x)}</span>
      <span class="number at-middle">{ball >= OUT_1 ? plain(middle) : ''}</span>
      <span class="number at-end">{ball >= OUT_2 ? plain(end) : ''}</span>
    </div>

    <div class="controls">
      <label class="slider">
        <Tex math={`x = ${x}`} />
        <input type="range" min="-5" max="5" step="1" bind:value={x} aria-label="The number that goes in" />
      </label>
      {#if mode === 'swap'}
        <button type="button" onclick={() => ((order = [second, first]), (ball = 0))}>Swap the order</button>
      {/if}
    </div>

    {#if mode === 'run'}
      <p class="chain" aria-live="polite">
        <Tex math={`g(f(${x}))${ball >= OUT_1 ? ` = g(${middle})` : ''}${ball >= OUT_2 ? ` = ${end}` : ''}`} />
      </p>
    {:else}
      <dl>
        <dt><b class="f">f</b> first, then <b class="g">g</b></dt>
        <dd><Tex math={`g(f(${x})) = ${done.f ? fThenG : '\\;?'}`} /></dd>
        <dt><b class="g">g</b> first, then <b class="f">f</b></dt>
        <dd><Tex math={`f(g(${x})) = ${done.g ? gThenF : '\\;?'}`} /></dd>
      </dl>
      <p class="verdict" role="status">
        {#if !(done.f && done.g)}
          Run both orders to fill these in.
        {:else if alwaysSame}
          The same both ways, and for every <Tex math="x" /> on the slider. These two don't care who goes first.
        {:else if fThenG === gThenF}
          The same at <Tex math={`x = ${x}`} />, but that is luck. Try another <Tex math="x" />.
        {:else}
          Same two machines, two different answers.
        {/if}
      </p>
    {/if}
  {:else}
    <div class="picks" role="group" aria-label="Rule for g">
      <Tex math="g(x) =" />
      {#each UNDO.attempts as { tex }, i}
        <button type="button" class="pick" aria-pressed={picked === i} onclick={() => (picked = i)}><Tex math={tex} /></button>
      {/each}
    </div>

    <table>
      <tbody>
        <tr>
          <th scope="row"><Tex math="x" /></th>
          {#each trips as { n, kept }}<td class={{ out: !kept }}>{plain(n)}</td>{/each}
        </tr>
        <tr class="f">
          <th scope="row"><Tex math={UNDO.first} /></th>
          {#each trips as { out, kept }}<td class={{ out: !kept }}>{kept ? plain(out) : ''}</td>{/each}
        </tr>
        <tr class="g">
          <th scope="row">{#if attempt}<Tex math="g" /> of that{:else}<Tex math="g" />{/if}</th>
          {#each trips as { out, back, kept }}
            <td class={{ out: !kept }}>
              {#if !kept || !attempt}{''}{:else if !Number.isFinite(back)}none{:else if attempt.exact}<Tex math={attempt.exact(out)} />{:else}{plain(back)}{/if}
            </td>
          {/each}
        </tr>
        <tr class="home">
          <th scope="row">back?</th>
          {#each trips as { home, kept }}
            <td class={{ yes: home }}>{!kept || !attempt ? '' : home ? '✓' : '✗'}</td>
          {/each}
        </tr>
      </tbody>
    </table>

    <p class="verdict" role="status">
      {#if !attempt}
        <Tex math="f" /> has already run. Choose what comes after it.
      {:else if mode === 'undoSquare' && gate && allHome}
        Keep the negative numbers out and everything that goes in comes back. Now <Tex math={'\\sqrt{x}'} /> really is the inverse.
      {:else}
        {attempt.note}
      {/if}
    </p>
    {#if mode === 'undoSquare'}
      <label class="gate"><input type="checkbox" bind:checked={gate} /> Only let in 0 and up</label>
    {/if}
  {/if}
</div>

<style>
  .widget {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    background: var(--demo-card);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    padding: clamp(0.9rem, 2vw, 1.25rem);
    box-shadow: var(--shadow-card);
  }
  .widget p {
    margin: 0;
  }
  .try {
    font-weight: 600;
  }

  .pipe {
    display: grid;
    grid-template-columns: 1fr 2.4fr 1fr 2.4fr 1fr;
    grid-template-rows: minmax(4.2rem, auto) 2.75rem 2.6rem;
    padding: 1rem 0;
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
  }
  .machine {
    grid-row: 1 / 4;
    grid-column: 2;
    display: grid;
    grid-template-rows: subgrid;
    justify-items: center;
    border: 1.5px solid var(--ink);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--ink) 9%, transparent);
  }
  .machine + .machine {
    grid-column: 4;
  }
  .machine.f {
    --ink: var(--ink-sea);
  }
  .machine.g {
    --ink: var(--ink-red);
  }
  .rule {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    align-content: center;
    gap: 0.1rem 0.5rem;
    padding: 0.4rem 0;
  }
  .work {
    grid-row: 3;
    align-self: center;
  }
  .ball {
    grid-row: 2;
    grid-column: 1 / -1;
    align-self: center;
    z-index: 1;
    margin: 0 0.6rem;
  }
  .number {
    grid-row: 3;
    align-self: center;
    justify-self: center;
    font-size: 1.15rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .at-start {
    grid-column: 1;
  }
  .at-middle {
    grid-column: 3;
  }
  .at-end {
    grid-column: 5;
  }

  .controls,
  .picks {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem 1rem;
  }
  .slider {
    flex: 1 1 14rem;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    white-space: nowrap;
  }
  .slider input {
    flex: 1;
    min-width: 0;
  }
  button,
  select {
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--demo-card);
    color: var(--site-fg);
    padding: 0.35rem 0.7rem;
    font-size: 0.95rem;
    cursor: pointer;
  }
  /* Safari ignores the height of a menu that keeps its own look, which leaves
     24px to tap. So the arrow is drawn here, from two triangles. */
  select {
    appearance: none;
    padding: 0.2rem 1.45rem 0.2rem 0.45rem;
    background-image:
      linear-gradient(45deg, transparent 50%, currentColor 50%),
      linear-gradient(-45deg, transparent 50%, currentColor 50%);
    background-position:
      right 0.72rem center,
      right 0.4rem center;
    background-size: 0.33rem 0.33rem;
    background-repeat: no-repeat;
  }
  button:hover,
  select:hover {
    border-color: var(--ink-orange);
  }
  .pick {
    border-radius: var(--radius-pill);
    padding: 0.35rem 0.95rem;
    font-size: 1.05rem;
  }
  .pick[aria-pressed='true'] {
    border-color: transparent;
    background: var(--ink-red-text);
    color: var(--on-ink);
  }

  .chain {
    font-size: 1.2rem;
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 0.3rem 1.25rem;
    margin: 0;
  }
  dd {
    margin: 0;
  }
  b.f {
    color: var(--ink-sea-text);
  }
  b.g {
    color: var(--ink-red-text);
  }
  .verdict {
    min-height: 3.4em;
  }

  .widget table {
    display: table;
    width: 100%;
    margin: 0;
    table-layout: fixed;
    font-size: clamp(0.82rem, 3.4vw, 0.95rem);
  }
  .widget :is(th, td) {
    padding: 0.35rem 0;
    text-align: center;
  }
  .widget th {
    width: 4.3em;
    text-align: left;
    font-weight: 600;
  }
  .widget tr.f :is(th, td) {
    color: var(--ink-sea-text);
  }
  .widget tr.g :is(th, td) {
    color: var(--ink-red-text);
  }
  .widget .home td {
    border-bottom: 0;
    font-weight: 700;
    color: var(--ink-red-text);
  }
  .widget .home td.yes {
    color: var(--ink-teal-text);
  }
  .widget .home th {
    border-bottom: 0;
  }
  .widget td.out {
    text-decoration: line-through;
    color: var(--site-fg-muted);
  }
  .gate {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 2.75rem;
    cursor: pointer;
  }
  .gate input {
    width: 1.25rem;
    height: 1.25rem;
    accent-color: var(--ink-orange);
  }
</style>
