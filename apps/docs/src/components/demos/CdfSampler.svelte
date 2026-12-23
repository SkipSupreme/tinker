<script lang="ts">
  import { untrack } from 'svelte';
  import { Line, Mafs, MovablePoint, Point, Polygon, Text, type Vec2 } from 'svelte-mafs';
  import { seededRng } from '../../lib/m18/engine/rng';
  import { EDGE, countPairs, covariance, hundredths, mean, pick, runningTotals, shares, spread, writeWord } from './chance';
  import { clamp, fmt } from './row-vectors';

  interface Props {
    /**
     * shares   set the chances of five letters, then draw some
     * balance  the bars stand on a beam that balances at the mean
     * spread   the same, with the standard deviation marked
     * stairs   the bars as a staircase, and a ball that reaches one step
     * write    one throw after another spells a name
     * seed     a typed word decides every throw
     */
    show?: 'shares' | 'balance' | 'spread' | 'stairs' | 'write' | 'seed';
  }
  let { show = 'shares' }: Props = $props();

  // The same throws every time the page loads. The last lesson of the module says so.
  const dice = seededRng('tinker');

  const LETTERS = ['a', 'b', 'c', 'd', 'e'];
  const VALUES = [0, 1, 2, 3, 4];
  const STARTS = { balance: [0.1, 0.1, 0.2, 0.2, 0.4], spread: [0.1, 0.2, 0.4, 0.2, 0.1], letters: [0.1, 0.35, 0.25, 0.2, 0.1] };
  const start = untrack(() => (show === 'balance' || show === 'spread' ? STARTS[show] : STARTS.letters));
  const onBeam = $derived(show === 'balance' || show === 'spread');

  let chances = $state(start);
  let counts = $state([0, 0, 0, 0, 0]);
  let latest = $state(-1);
  const drawn = $derived(counts.reduce((a, b) => a + b, 0));

  /** The bar being moved, and all five as they were before. The others keep their proportions. */
  let held = -1;
  let before = start;
  /** The chances before rounding, or a few drags in a row would add up the rounding too. */
  let exact = start;
  function set(bar: number, to: number) {
    if (bar !== held) [held, before] = [bar, exact];
    const others = 1 - before[bar];
    exact = before.map((p, i) => (i === bar ? to : (1 - to) * (others > 1e-9 ? p / others : 1 / 4)));
    chances = hundredths(exact);
    forget();
  }

  // stairs
  const OPENS_AT = 0.55;
  let u = $state(OPENS_AT);
  let throws = $state<number[]>([]);
  const reached = $derived(pick(chances, u));
  const onSide = ([, y]: Vec2): Vec2 => [side, clamp(Math.round(y * 100) / 100, 0, 0.99)];
  /** Rounded down, so the readout is above a total only when u is. */
  const height = $derived(Math.floor(u * 100 + 1e-9) / 100);

  function draw(times: number) {
    const next = [...counts];
    for (let i = 0; i < times; i++) {
      u = dice();
      latest = pick(chances, u);
      next[latest] += 1;
      if (show === 'stairs' && throws.length < 400) throws.push(u);
    }
    counts = next;
  }
  function forget() {
    counts = [0, 0, 0, 0, 0];
    latest = -1;
    throws = [];
  }
  function startOver() {
    [held, before, exact, chances, u] = [-1, start, start, start, OPENS_AT];
    forget();
  }

  // balance and spread
  const middle = $derived(mean(VALUES, chances));
  const sigma = $derived(spread(VALUES, chances));

  // write and seed
  const rows = countPairs(['emma', 'olivia', 'noah', 'liam', 'ava', 'sophia', 'mason', 'isabella']);
  /** Everything so far, with a dot after each finished name. */
  let written = $state('');
  let last = $state<{ from: string; u: number } | null>(null);
  const names = $derived(written.split(EDGE));
  const row = $derived(rows.get(last?.from ?? EDGE)!);
  const rowReached = $derived(last ? pick(shares(row.counts), last.u) : -1);
  function nextLetter() {
    last = { from: written.at(-1) ?? EDGE, u: dice() };
    written += row.letters[rowReached];
  }
  function finishName() {
    do nextLetter();
    while (!written.endsWith(EDGE));
  }

  let seed = $state('hamlet');
  const fromSeed = $derived.by(() => {
    const [thrower, writer] = [seededRng(seed), seededRng(seed)];
    return { throws: Array.from({ length: 4 }, thrower), names: Array.from({ length: 5 }, () => writeWord(rows, writer)) };
  });

  // The chart is as many units wide as there are columns, plus a margin where the rows below have their names.
  const columns = $derived(show === 'write' ? Math.max(4, row.letters.length) : 5);
  const margin = $derived(columns * (onBeam ? 0.26 : 0.2));
  /** The ball goes in here, left of the first step. */
  const side = $derived(-0.45 * margin);
  /** Where in its column a blue bar has its handle. On the beam a bar has the column to itself. */
  const grip = $derived(onBeam ? 0.5 : 0.3);
  const verb = $derived(show === 'stairs' ? 'Throw' : 'Draw');
</script>

{#snippet levels(right: number)}
  {#each [0.25, 0.5, 0.75, 1] as level (level)}
    <Line.Segment point1={[0, level]} point2={[right, level]} color="var(--mafs-grid-color)" weight={1} />
  {/each}
{/snippet}

<!-- Each bar starts at the height where the one before it stopped. -->
{#snippet staircase(steps: readonly number[], at: number, on: number, ink: 'orange' | 'red')}
  {@render levels(steps.length)}
  <Line.Segment point1={[side, 0]} point2={[side, 1]} color="var(--site-fg-muted)" weight={3} />
  <Line.Segment point1={[0, 0]} point2={[steps.length, 0]} color="var(--mafs-fg)" weight={1} />
  {#each runningTotals(steps) as top, i (i)}
    <rect x={i + 0.03} y={top - steps[i]} width={0.94} height={steps[i]} class={i === on ? ink : 'sea'} />
  {/each}
  {#if on >= 0}<path d="M{side} {at}H{on + 0.5}V0" class={['path', ink]} />{/if}
  <Text x={-0.78 * margin} y={1} latex="1" />
  <Text x={-0.78 * margin} y={0} latex="0" />
{/snippet}

<!-- A row of numbers under the columns of the chart. -->
{#snippet line(name: string, cells: readonly (string | number)[], ink = '', lit = -1)}
  <span class={['name', ink]}>{name}</span>
  {#each cells as cell, i (i)}<span class={['cell', ink, { lit: i === lit }]}>{cell}</span>{/each}
{/snippet}

<div class="widget">
  <p class="try">
    {#if show === 'shares'}
      Drag the blue bars to set the chance of each letter. Then draw some letters.
    {:else if show === 'balance'}
      Drag the bars. Where does the beam balance?
    {:else if show === 'spread'}
      Keep the balance point at 2. How wide can you make the spread, and how narrow?
    {:else if show === 'stairs'}
      Slide the orange ball up and down. Which letter does it reach?
    {:else if show === 'write'}
      Press "Next letter" a few times and watch the staircase change.
    {:else}
      Read the names. Change one letter of the seed, and then change it back.
    {/if}
  </p>

  {#if show === 'write'}
    <p class="so-far">So far <strong>{names.at(-1) || names.at(-2)}<i>{written.endsWith(EDGE) ? EDGE : '_'}</i></strong></p>
    <div class="stage">
      <Mafs width={720} height={300} viewBox={{ x: [-margin, columns], y: [-0.06, 1.06] }} preserveAspectRatio={false} label="The chances of the next letter, as a staircase">
        {@render staircase(shares(row.counts), last?.u ?? 0, rowReached, 'red')}
        {#if last}<Point x={side} y={last.u} color="var(--ink-red)" />{/if}
      </Mafs>
    </div>
    <div class="table red-lit" style:--columns={columns} style:--margin="{margin}fr">
      {@render line('', row.letters, 'letter', rowReached)}
      {@render line('count', row.counts, 'sea')}
    </div>
    <p role="status">
      {#if !last}
        This is how names start. Eight names, eight first letters, one of each.
      {:else}
        {#if last.from === EDGE}At the start{:else}After <b>{last.from}</b>{/if}, the ball went in at {fmt(last.u, 2)} and
        {#if written.endsWith(EDGE)}reached the dot, which ends the name.{:else}reached <b>{written.at(-1)}</b>.{/if}
      {/if}
    </p>
    <div class="buttons">
      <button type="button" class="button plain" onclick={nextLetter}>Next letter</button>
      <button type="button" class="button plain" onclick={finishName}>Finish the name</button>
      <button type="button" class="button quiet" disabled={!last} onclick={() => ([written, last] = ['', null])}>Start over</button>
    </div>
    {#if names.length > 1}<p class="names">Names so far: {names.slice(0, -1).slice(-12).join(', ')}</p>{/if}
  {:else if show === 'seed'}
    <label class="seed">Seed <input type="text" bind:value={seed} maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" /></label>
    <p class="from-seed">The first four throws <output>{fromSeed.throws.map((t) => fmt(t, 3)).join('  ')}</output></p>
    <p class="from-seed">The first five names <output class="big">{fromSeed.names.join(', ')}</output></p>
  {:else}
    <div class="stage">
      {#if show === 'stairs'}
        <Mafs width={720} height={360} viewBox={{ x: [-margin, columns], y: [-0.06, 1.06] }} preserveAspectRatio={false} label="Five bars as a staircase, from 0 up to 1">
          {@render staircase(chances, u, reached, 'orange')}
          {#each throws as t, i (i)}
            <Line.Segment point1={[side, t]} point2={[side + 0.2, t]} color="var(--ink-red)" weight={1.5} opacity={0.45} />
          {/each}
          <MovablePoint x={side} bind:y={u} constrain={onSide} step={0.01} color="var(--ink-orange)" label="Where the ball goes in" />
        </Mafs>
      {:else}
        <Mafs width={720} height={330} viewBox={{ x: [-margin, columns], y: [onBeam ? -0.2 : -0.06, 1.08] }} preserveAspectRatio={false} label="Five bars whose heights add up to 1">
          {@render levels(5)}
          {#each [0, 0.5, 1] as level (level)}<Text x={-0.4} y={level} latex={String(level)} />{/each}
          {#each chances as p, i (i)}
            <rect x={i + (onBeam ? 0.22 : 0.1)} y={0} width={onBeam ? 0.56 : 0.4} height={p} class="sea" />
            {#if drawn > 0}<rect x={i + 0.52} y={0} width={0.4} height={counts[i] / drawn} class="red" />{/if}
          {/each}
          <Line.Segment point1={[0, 0]} point2={[5, 0]} color="var(--site-fg)" weight={onBeam ? 5 : 1} />
          {#if onBeam}
            {#if show === 'spread' && sigma > 0}
              <Line.Segment point1={[middle + 0.5 - sigma, -0.07]} point2={[middle + 0.5 + sigma, -0.07]} color="var(--ink-red)" weight={6} />
            {/if}
            <Polygon points={[[middle + 0.5, -0.015], [middle + 0.64, -0.15], [middle + 0.36, -0.15]]} color="var(--ink-red)" fillColor="var(--ink-red)" fillOpacity={1} />
          {/if}
          {#each chances as p, i (i)}
            <MovablePoint
              x={i + grip}
              bind:y={() => p, (to) => set(i, to)}
              constrain={([, y]) => [i + grip, clamp(Math.round(y * 100) / 100, 0, 1)]}
              step={0.01}
              color="var(--ink-sea)"
              label={`Chance of ${onBeam ? VALUES[i] : LETTERS[i]}`}
            />
          {/each}
        </Mafs>
      {/if}
    </div>

    <div class="table" style:--columns={columns} style:--margin="{margin}fr">
      {#if onBeam}
        {@render line('value', VALUES, 'letter')}
      {:else}
        {@render line('', LETTERS, 'letter', show === 'stairs' ? reached : -1)}
      {/if}
      {@render line('chance', chances.map((p) => fmt(p, 2)), 'sea')}
      {#if show === 'balance'}
        {@render line('value × chance', chances.map((p, i) => fmt(p * VALUES[i], 2)))}
      {:else if show === 'spread'}
        {@render line('distance', VALUES.map((x) => fmt(x - middle, 2)), 'red')}
        {@render line('squared', VALUES.map((x) => fmt((x - middle) ** 2, 2)))}
      {:else}
        {#if show === 'stairs'}{@render line('total', runningTotals(chances).map((t) => fmt(t, 2)))}{/if}
        {@render line('drawn', counts.map((n) => (drawn > 0 ? fmt(n / drawn, 2) : '·')), 'red')}
      {/if}
    </div>

    <p role="status">
      {#if show === 'balance'}
        The bottom row adds up to <strong>{fmt(middle, 2)}</strong>, and that's where it balances.
      {:else if show === 'spread'}
        mean <strong>{fmt(middle, 2)}</strong>, variance <strong>{fmt(covariance(VALUES, VALUES, chances), 2)}</strong>, standard deviation <strong>{fmt(sigma, 2)}</strong>
      {:else if show === 'stairs'}
        The ball goes in at <b>{fmt(height, 2)}</b>. The first total above that belongs to <b>{LETTERS[reached]}</b>.
        {#if drawn > 0}Thrown so far: {drawn.toLocaleString('en-US')}.{/if}
      {:else if drawn > 0}
        {drawn.toLocaleString('en-US')} drawn. The last one was <b>{LETTERS[latest]}</b>.
      {:else}
        Nothing drawn yet.
      {/if}
    </p>

    <div class="buttons">
      {#if !onBeam}
        <button type="button" class="button plain" onclick={() => draw(1)}>{verb} 1</button>
        <button type="button" class="button plain" onclick={() => draw(200)}>{verb} 200</button>
      {/if}
      <button type="button" class="button quiet" disabled={drawn === 0 && u === OPENS_AT && chances.every((p, i) => p === start[i])} onclick={startOver}>Start over</button>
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
    font-variant-numeric: tabular-nums;
  }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  @media (max-width: 640px) {
    .stage :global(svg) { height: 240px; }
  }
  rect.sea { fill: var(--ink-sea); }
  rect.red { fill: var(--ink-red); }
  rect.orange { fill: var(--ink-orange); }
  .path {
    fill: none;
    stroke-width: 2;
    stroke-dasharray: 5 4;
    vector-effect: non-scaling-stroke;
  }
  .path.orange { stroke: var(--ink-orange); }
  .path.red { stroke: var(--ink-red); }

  .table {
    display: grid;
    grid-template-columns: minmax(0, var(--margin)) repeat(var(--columns), minmax(0, 1fr));
    align-items: center;
    row-gap: 0.15rem;
    margin-top: -0.4rem;
    text-align: center;
  }
  .name { grid-column: 1; font-size: 0.8125rem; line-height: 1.2; text-align: left; }
  .cell { font-family: var(--font-mono); font-size: clamp(0.8125rem, 3.4vw, 0.95rem); }
  .cell.letter { font-size: 1.05rem; font-weight: 700; }
  .cell.lit {
    justify-self: center;
    min-width: 1.7em;
    border-radius: var(--radius-sm);
    background: var(--ink-orange-text);
    color: var(--on-ink);
  }
  .red-lit .cell.lit { background: var(--ink-red-text); }
  span.sea { color: var(--ink-sea-text); font-weight: 600; }
  span.red { color: var(--ink-red-text); font-weight: 600; }
  strong { font-size: 1.25rem; }

  .buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem; }
  .so-far strong { margin-left: 0.5rem; font-family: var(--font-mono); font-size: 1.6rem; line-height: 1.2; overflow-wrap: anywhere; }
  .so-far i { font-style: normal; color: var(--ink-red-text); }
  .names { overflow-wrap: anywhere; }

  .seed { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.9rem; font-weight: 600; }
  .seed input {
    flex: 1 1 10rem;
    min-width: 0;
    max-width: 20rem;
    min-height: 48px;
    padding: 0.5rem 0.75rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    color: var(--site-fg);
    font-weight: 400;
    font-size: 1rem;
  }
  .from-seed { display: grid; gap: 0.15rem; color: var(--site-fg-muted); }
  output { font-family: var(--font-mono); color: var(--site-fg); white-space: pre-wrap; overflow-wrap: anywhere; }
  output.big { min-height: 3.2em; font-size: 1.15rem; font-weight: 600; }
</style>
