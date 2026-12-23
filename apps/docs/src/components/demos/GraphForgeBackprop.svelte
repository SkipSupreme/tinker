<script lang="ts" module>
  import { Tex } from 'svelte-mafs';
  import { plain } from './algebra';
  import { wiresOf, type Box, type Numbers, type Wire } from './graphs';

  /** A graph as boxes and wires. TopoSortWalkthrough and ValueClassBuilder draw theirs with this too. */
  export interface Picture {
    boxes: Box[];
    data: Numbers;
    /** The red numbers. */
    grad?: Numbers;
    /** Write its slope on every wire. */
    slopes?: boolean;
    /** The box that sent something back last. Its wires are red. */
    sent?: string;
    /** One more class for a box. */
    look?: (name: string) => string;
    /** Turns boxes into buttons. Null for one that stays as it is. */
    press?: (name: string) => { says: string; ready: boolean; go: () => void } | null;
  }

  /** In percent. Two wires between the same two boxes bend away from each other. */
  function course(wire: Wire, all: Wire[], boxes: Box[]) {
    const [[x1, y1], [x2, y2]] = [wire.from, wire.to].map((name) => boxes.find((b) => b.name === name)!.at);
    const twins = all.filter((w) => w.from === wire.from && w.to === wire.to);
    const bend = twins.length === 1 ? 0 : twins[0] === wire ? -24 : 24;
    const [x, y] = [(x1 + x2) / 2, (y1 + y2) / 2];
    return { d: `M${x1} ${y1}Q${x} ${y + 2 * bend} ${x2} ${y2}`, x, y: y + bend };
  }

  export { graph, words };
</script>

<script lang="ts">
  /**
   * Formulas as graphs, for the first two lessons of module 12.
   *   build   pick an operation, then the boxes that go into it
   *   slopes  every wire has a slope, and only the ones into a × ever change
   *   back    every box multiplies its red number by the slope on each wire and sends it on
   */
  import { celebrateCorrect } from '../../lib/celebrate';
  import { forward, madeFrom, NEURON, PRODUCT, product, sendBack, SQUARE, SQUARE_PLUS, type Graph } from './graphs';

  interface Props {
    show?: 'build' | 'slopes' | 'back';
    /** For `back`. */
    walk?: 'product' | 'neuron' | 'square';
  }
  const { show = 'build', walk = 'product' }: Props = $props();

  let widget: HTMLDivElement;

  // --- build
  const FORMULAS: Graph[] = [{ ...PRODUCT, inputs: { a: 4, b: -1, c: 2 } }, SQUARE_PLUS, NEURON];
  const OPERATIONS = [
    { sign: '+', name: 'plus', math: '+' },
    { sign: '×', name: 'times', math: '\\times' },
    { sign: 'tanh', name: 'tanh', math: '\\tanh' },
  ];
  let round = $state(0);
  const formula = $derived(FORMULAS[round]);
  let made = $state<string[]>([]);
  let operation = $state.raw<(typeof OPERATIONS)[number] | null>(null);
  let first = $state<string | null>(null);
  /** What the last move came to. */
  let note = $state<{ math: string; says: string } | null>(null);
  const built = $derived(formula.boxes.filter((b) => !b.op || made.includes(b.name)));
  const values = $derived(forward(formula.boxes, formula.inputs));
  const full = $derived(built.length === formula.boxes.length);

  function start(next: number) {
    round = next % FORMULAS.length;
    made = [];
    [operation, first, note] = [null, null, null];
  }
  // "+, a, b" and "a, +, b" both work.
  function pick(next: (typeof OPERATIONS)[number]) {
    note = null;
    if (next.sign === 'tanh' && first) combine(next, [first]);
    else operation = next;
  }
  function feed(name: string) {
    note = null;
    if (!operation) first = first === name ? null : name;
    else if (operation.sign === 'tanh') combine(operation, [name]);
    else if (first) combine(operation, [first, name]);
    else first = name;
  }
  function combine({ sign, math }: (typeof OPERATIONS)[number], from: string[]) {
    const written = from.length === 1 ? `${math} ${from[0]}` : `${from[0]} ${math} ${from[1]}`;
    // A + and a × don't care which one comes first.
    const box = formula.boxes.find((b) => b.op?.sign === sign && b.from.toSorted().join() === from.toSorted().join());
    [operation, first] = [null, null];
    if (!box) note = { math: written, says: "isn't a piece of this formula. What has to happen first?" };
    else if (made.includes(box.name)) note = { math: written, says: 'is there already.' };
    else {
      made.push(box.name);
      note = { math: `${written} = ${plain(values[box.name])}`, says: full ? '. The last box holds the answer.' : '. That makes a new box, and you can use it like any other.' };
      if (full && round === FORMULAS.length - 1) celebrateCorrect(widget);
    }
  }

  // --- slopes
  const inputs = $state({ a: 4, b: -1, c: 2 });
  const NAMES = ['a', 'b', 'c'] as const;

  // --- back
  const { boxes: all, inputs: given } = $derived({ product: PRODUCT, neuron: NEURON, square: SQUARE }[walk]);
  const numbers = $derived(forward(all, given));
  const ways = $derived(wiresOf(all, numbers));
  const last = $derived(all.at(-1)!.name);
  /** The boxes that have had their turn, in order. */
  let turns = $state<string[]>([]);
  const gradAfter = (names: string[]) => names.reduce<Numbers>((sums, name) => sendBack(name, ways, sums), { [last]: 1 });
  const home = $derived(all.every((b) => !b.op || turns.includes(b.name)));
  const turn = $derived.by(() => {
    const name = turns.at(-1);
    if (!name) return null;
    const own = gradAfter(turns.slice(0, -1))[name];
    return ways.filter((w) => w.to === name).map(({ from, slope }) => ({ from, brings: own * slope, sum: product(own, slope) }));
  });
  function send(name: string) {
    turns.push(name);
    if (home) celebrateCorrect(widget);
  }
</script>

<!-- Words with `code` and $math$ in them. -->
{#snippet words(text: string)}
  {#each text.split(/(`[^`]+`|\$[^$]+\$)/) as part, i (i)}
    {#if part.startsWith('`')}<code>{part.slice(1, -1)}</code>{:else if part.startsWith('$')}<Tex math={part.slice(1, -1)} />{:else}{part}{/if}
  {/each}
{/snippet}

{#snippet graph({ boxes, data, grad, slopes, sent, look, press }: Picture)}
  {@const wires = wiresOf(boxes, data)}
  <div class={['graph', { tall: grad }]}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {#each wires as wire, i (i)}<path d={course(wire, wires, boxes).d} class={['wire', wire.to === sent && 'red']} />{/each}
    </svg>
    {#if slopes}
      {#each wires as wire, i (i)}
        {@const { x, y } = course(wire, wires, boxes)}
        <span class={['slope', wire.to === sent && 'red']} style:left="{x}%" style:top="{y}%">{plain(wire.slope)}</span>
      {/each}
    {/if}
    {#each boxes as box (box.name)}
      {@const button = press?.(box.name)}
      {#snippet inside()}
        {#if box.op}<span class="sign">{box.op.sign}</span>{/if}
        <Tex math={box.name} />
        <span class="data">{plain(data[box.name])}</span>
        {#if grad}<strong>{box.name in grad ? plain(grad[box.name]) : ''}</strong>{/if}
      {/snippet}
      {#if button}
        <button type="button" class={['box', look?.(box.name)]} style:left="{box.at[0]}%" style:top="{box.at[1]}%" disabled={!button.ready} aria-label="{button.says}, {plain(data[box.name])}" onclick={button.go}>{@render inside()}</button>
      {:else}
        <div class={['box', look?.(box.name)]} style:left="{box.at[0]}%" style:top="{box.at[1]}%">{@render inside()}</div>
      {/if}
    {/each}
  </div>
{/snippet}

<div class="widget" bind:this={widget}>
  {#if show === 'build'}
    <p class="try">Build <Tex math={formula.math} />. Pick an operation, then tap what goes into it.</p>
    <div class="row">
      <div class="chips">
        {#each OPERATIONS as op (op.sign)}
          <button type="button" class="pill" aria-label={op.name} aria-pressed={operation === op} disabled={full} onclick={() => pick(op)}><Tex math={op.math} /></button>
        {/each}
      </div>
      <p class="round">Formula {round + 1} of {FORMULAS.length}</p>
    </div>
    {@render graph({ boxes: built, data: values, look: (name) => (name === first ? 'picked' : ''), press: full ? undefined : (name) => ({ says: name, ready: true, go: () => feed(name) }) })}
    <div class="row">
      <p class="status" role="status">
        {#if note}
          <span><Tex math={note.math} />{note.says.startsWith('.') ? '' : ' '}{note.says}</span>
        {:else if first && !operation}
          <span>What happens to <Tex math={first} />?</span>
        {:else if operation && first}
          <span><Tex math={`${first} ${operation.math} {}`} /> what? Tap the second one. The same box twice is fine.</span>
        {:else if operation?.sign === 'tanh'}
          tanh takes one box. Tap it.
        {:else if operation}
          <span><Tex math={operation.math} /> takes two boxes. Tap the first one.</span>
        {:else}
          Which operation comes first?
        {/if}
      </p>
      <div class="chips">
        <button type="button" class="button quiet" disabled={made.length === 0} onclick={() => start(round)}>Start over</button>
        <button type="button" class="button plain" disabled={!full} onclick={() => start(round + 1)}>{round === FORMULAS.length - 1 ? 'Back to the first' : 'Next formula'}</button>
      </div>
    </div>
  {:else if show === 'slopes'}
    <p class="try">The number on a wire is its slope. Move <Tex math="a" />, <Tex math="b" /> and <Tex math="c" />. Which slopes change, and what do they follow?</p>
    {@render graph({ boxes: PRODUCT.boxes, data: forward(PRODUCT.boxes, inputs), slopes: true, look: (name) => (name in inputs ? 'orange' : '') })}
    <div class="sliders">
      {#each NAMES as name (name)}
        <label><span><Tex math={name} /> = <b class="orange">{plain(inputs[name])}</b></span><input type="range" min="-5" max="5" bind:value={inputs[name]} aria-label={name} /></label>
      {/each}
    </div>
  {:else}
    <p class="try">
      Tap your way back, starting at <Tex math={last} />. A box sends back its <span class="red">red number</span>, times the slope on the wire.
    </p>
    {@render graph({
      boxes: all,
      data: numbers,
      grad: gradAfter(turns),
      slopes: true,
      sent: turns.at(-1),
      look: (name) => (turns.includes(name) ? 'sent' : ''),
      press: (name) => (all.find((b) => b.name === name)?.op ? { says: `Send back from ${name}`, ready: !turns.includes(name) && madeFrom(name, all).every((n) => turns.includes(n)), go: () => send(name) } : null),
    })}
    <div class="row">
      <p class="status" role="status">
        {#if !turn}
          <span><Tex math={last} /> moves 1 for 1 with itself, so it starts with <b class="red">1</b>.</span>
        {:else if turn.length === 2 && turn[0].from === turn[1].from}
          <span><Tex math={turn[0].from} /> gets {plain(turn[0].brings)} along one wire and {plain(turn[1].brings)} along the other, <b class="red">{plain(turn[0].brings + turn[1].brings)}</b> in all.</span>
        {:else}
          <span>{#each turn as { from, sum }, i (from)}{i ? ', and ' : ''}<Tex math={from} /> gets <span class="sum">{sum}</span>{/each}.</span>
        {/if}
        {#if home}<span>Every box has its slope.</span>{/if}
      </p>
      <button type="button" class="button quiet" disabled={turns.length === 0} onclick={() => (turns = [])}>Start over</button>
    </div>
  {/if}
</div>

<style>
  .widget {
    display: grid;
    gap: 0.9rem;
    padding: clamp(0.9rem, 2.5vw, 1.4rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
  }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .round { font-size: 0.9375rem; color: var(--site-fg-muted); }
  .red { color: var(--ink-red-text); }
  .orange { color: var(--ink-orange-text); }
  b, .sum { font-variant-numeric: tabular-nums; }

  .graph {
    position: relative;
    height: 240px;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
    font-variant-numeric: tabular-nums;
  }
  .graph.tall { height: 290px; }
  .graph svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .wire { fill: none; stroke: color-mix(in srgb, var(--site-fg) 45%, var(--demo-stage)); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
  .wire.red { stroke: var(--ink-red); stroke-width: 3.5; }
  .box, .slope { position: absolute; transform: translate(-50%, -50%); white-space: nowrap; }
  .box {
    display: grid;
    justify-items: center;
    align-content: center;
    min-width: 3rem;
    min-height: 2.75rem;
    padding: 0.35rem 0.3rem 0.3rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-lg);
    background: var(--demo-card);
    color: var(--site-fg);
    line-height: 1.3;
  }
  .box:has(.sign) { padding-top: 0.6rem; }
  .box.picked { border: 2.5px solid var(--river); }
  .box.sent { border: 2.5px solid var(--ink-red); }
  .box.open { background: color-mix(in srgb, var(--ink-sun) 28%, var(--demo-card)); }
  .box.listed { border: 2.5px solid var(--ink-sea); }
  .box.orange .data { color: var(--ink-orange-text); }
  button.box { cursor: pointer; }
  button.box:hover:enabled { border-color: var(--river); }
  button.box:disabled { cursor: default; }
  button.box:disabled:not(.sent) { border-style: dashed; }
  /* On the narrowest phones, so that the slopes keep some room between the boxes. */
  @media (max-width: 360px) {
    .box { min-width: 2.5rem; padding-inline: 0.15rem; font-size: 0.9375rem; }
  }
  /* The operation sits on the lid of the box it made. */
  .sign {
    position: absolute;
    top: -0.7rem;
    padding: 0 0.45rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--site-surface);
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1.35;
  }
  .box strong { min-height: 1.3em; color: var(--ink-red-text); }
  .slope { padding: 0 0.25rem; border-radius: var(--radius-sm); background: var(--demo-stage); font-size: 0.9375rem; }
  .slope.red { font-weight: 700; }

  .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1.5rem; }
  .status { display: flex; flex-wrap: wrap; gap: 0 0.6rem; flex: 1 1 16rem; min-height: 3.2rem; align-content: center; }
  .sum { white-space: nowrap; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; }
  .pill {
    min-width: 3.25rem;
    min-height: 2.75rem;
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  .pill:hover:enabled { border-color: var(--river); }
  .pill:disabled { border-color: var(--site-border); color: var(--site-fg-muted); cursor: default; }
  .pill[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .sliders { display: grid; gap: 0.25rem 1.5rem; }
  .sliders label { display: grid; grid-template-columns: 4rem 1fr; align-items: center; }
  @media (min-width: 640px) {
    .sliders { grid-template-columns: repeat(3, 1fr); }
  }
  @media (prefers-reduced-motion: no-preference) {
    .wire { transition: stroke var(--motion-fast) var(--ease-out); }
  }
</style>
