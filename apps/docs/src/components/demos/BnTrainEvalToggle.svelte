<script lang="ts">
  /**
   * Which numbers does yours get measured against? In a batch it depends on the
   * company, and in a table of characters it depends on whether you average down
   * a column or along a row.
   */
  import { Mafs, MovablePoint, Tex, Text, type Constraint, type Vec2 } from 'svelte-mafs';
  import { boxMuller, seededRng } from '../../lib/m18/engine/rng';
  import { mean, spread } from './chance';
  import { clamp, fmt, tenths } from './row-vectors';

  interface Props {
    /**
     * batch  one number to drag, and the batch it comes with
     * axes   a table of numbers, normalized down the columns or along the rows
     */
    show?: 'batch' | 'axes';
  }
  let { show = 'batch' }: Props = $props();

  /** The same as in PyTorch and in the capstone. It keeps a batch of one from dividing by 0. */
  const EPSILON = 1e-5;
  const normalize = (x: number, middle: number, wide: number) => (x - middle) / Math.sqrt(wide * wide + EPSILON);

  // batch
  /** What this feature is like over all the training data, and so what BatchNorm's stored averages settle at. */
  const STORED = { middle: 4.5, wide: 1.4 };
  let training = $state(true);
  let size = $state(8);
  let turn = $state(1);
  let mine = $state(7);
  const others = $derived.by(() => {
    const dice = seededRng(`batch ${turn}`);
    const drawn: number[] = [];
    while (drawn.length < 31) {
      const x = STORED.middle + STORED.wide * boxMuller(dice)[0];
      if (x > 0.3 && x < 9.7) drawn.push(x);
    }
    return drawn;
  });
  const batch = $derived(training ? [mine, ...others.slice(0, size - 1)] : [mine]);
  const middle = $derived(training ? mean(batch) : STORED.middle);
  const wide = $derived(training ? spread(batch) : STORED.wide);
  const out = $derived(normalize(mine, middle, wide));

  /** Both number lines are as wide as the chart. The lower one runs from -4 to 4. */
  const below = (z: number) => 5 + 1.25 * z;
  const [TOP, LOW] = [3, 0.6];
  const alongTop: Constraint = ([x]) => [clamp(tenths(x), 0.2, 9.8), TOP];
  let width = $state(740);
  const dot = $derived<Vec2>([(10.8 * 5) / width, (4.4 * 5) / 260]);

  // axes
  const NAMES = ['t', 'h', 'e', '␣'];
  /** Arranged by hand, so that every row and every column has something to say. */
  const START = [
    [2.1, -0.6, 0.9, 3.0, -1.4],
    [0.4, 1.7, -2.2, 0.8, 1.3],
    [-1.1, 0.5, 1.6, -0.3, 2.4],
    [1.2, -1.9, 0.2, 1.1, -0.7],
  ];
  const [ROW, COLUMN] = [1, 2];
  let along = $state<'column' | 'row'>('column');
  let changed = $state(START[ROW][COLUMN]);
  const table = $derived(START.map((row, r) => row.map((x, c) => (r === ROW && c === COLUMN ? changed : x))));
  const normalizeAll = (rows: number[][], way: 'column' | 'row') =>
    rows.map((row) => row.map((x, c) => {
      const company = way === 'row' ? row : rows.map((other) => other[c]);
      return normalize(x, mean(company), spread(company));
    }));
  const result = $derived(normalizeAll(table, along));
  const before = $derived(normalizeAll(START, along));
  const noticed = (r: number, c: number) => Math.abs(result[r][c] - before[r][c]) > 0.005;
  const count = $derived(result.flat().filter((_, k) => noticed(Math.floor(k / 5), k % 5)).length);
</script>

<div class="widget">
  {#if show === 'batch'}
    <p class="try">The orange number is yours. Shrink its batch step by step, and drag it every time.</p>

    <div class="chips" role="group" aria-label="What BatchNorm measures against">
      <button type="button" aria-pressed={training} onclick={() => (training = true)}>In training</button>
      <button type="button" aria-pressed={!training} onclick={() => (training = false)}>In use</button>
    </div>

    <div>
      <p class="caption"><span>top: what comes in, with the mean and one <Tex math="\sigma" /> either side</span><span>bottom: what comes out</span></p>
      <div class="stage" bind:clientWidth={width}>
        <Mafs width={740} height={260} viewBox={{ x: [-0.4, 10.4], y: [-0.4, 4] }} preserveAspectRatio={false} label="The numbers in a batch on one number line, and what they become on another">
          <path d="M0 {TOP}H10M0 {LOW}H10" class="axis" />
          <rect x={middle - wide} y={TOP - 0.13} width={2 * wide} height="0.26" class="band" />
          <path d="M{middle} {TOP - 0.3}V{TOP + 0.3}" class="middle" />
          {#each [0, 2, 4, 6, 8, 10] as x (x)}<Text {x} y={TOP + 0.62} latex={String(x)} size={14} />{/each}
          {#each [-4, -2, 0, 2, 4] as z (z)}
            <path d="M{below(z)} {LOW - 0.1}V{LOW + 0.1}" class="axis" />
            <Text x={below(z)} y={LOW - 0.55} latex={String(z)} size={14} />
          {/each}
          {#each batch.slice(1) as x, k (k)}
            <path d="M{x} {TOP}L{below(normalize(x, middle, wide))} {LOW}" class="way" />
            <ellipse cx={x} cy={TOP} rx={dot[0]} ry={dot[1]} class="other" />
            <ellipse cx={below(normalize(x, middle, wide))} cy={LOW} rx={dot[0]} ry={dot[1]} class="other" />
          {/each}
          <path d="M{mine} {TOP}L{below(out)} {LOW}" class="way mine" />
          <ellipse cx={below(out)} cy={LOW} rx={1.35 * dot[0]} ry={1.35 * dot[1]} class="mine-out" />
          <MovablePoint bind:x={mine} y={TOP} constrain={alongTop} color="var(--ink-orange)" label="Your number" />
        </Mafs>
      </div>
    </div>

    <div class="sliders">
      <label class:off={!training}>
        <span>batch of {size}</span>
        <input type="range" min="1" max="32" step="1" bind:value={size} disabled={!training} aria-label="Numbers in the batch" />
      </label>
    </div>

    <dl role="status">
      <div><dt>yours comes out as</dt><dd class="big">{fmt(out, 2)}</dd></div>
      <div class="against">
        <dt>measured against</dt>
        <dd>
          {#if training && size === 1}
            itself
          {:else}
            {training ? 'this batch' : 'the stored averages'}, mean {fmt(middle, 2)} and <span class="pair"><Tex math="\sigma" /> {fmt(wide, 2)}</span>
          {/if}
        </dd>
      </div>
    </dl>
    <button type="button" class="again" disabled={!training || size === 1} onclick={() => turn++}>Another batch</button>
  {:else}
    <p class="try">Change the orange number. Which of the numbers that come out can tell?</p>

    <div class="chips" role="group" aria-label="Which norm">
      <button type="button" aria-pressed={along === 'column'} onclick={() => (along = 'column')}>BatchNorm</button>
      <button type="button" aria-pressed={along === 'row'} onclick={() => (along = 'row')}>LayerNorm</button>
    </div>

    <div class="tables">
      <table>
        <caption>what comes in</caption>
        <tbody>
          {#each table as row, r (r)}
            <tr>
              <th scope="row">{NAMES[r]}</th>
              {#each row as x, c (c)}
                <td class:company={along === 'row' ? r === ROW : c === COLUMN} class:yours={r === ROW && c === COLUMN}>{fmt(x)}</td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
      <table>
        <caption>what comes out</caption>
        <tbody>
          {#each result as row, r (r)}
            <tr>
              <th scope="row">{NAMES[r]}</th>
              {#each row as x, c (c)}<td class:noticed={noticed(r, c)}>{fmt(x, 2)}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    <div class="sliders">
      <label>
        <span>the orange number is {fmt(changed)}</span>
        <input type="range" min="-6" max="6" step="0.1" bind:value={changed} aria-label="The orange number" />
      </label>
    </div>

    <p class="status" role="status">
      {#if count === 0}
        This is where it started. Move it, and whatever changes turns yellow.
      {:else if along === 'column'}
        It averages down the blue column, and every character has a number there. So all four of them noticed.
      {:else}
        It averages along the blue row. Only the <code>h</code> noticed, and for the other three nothing happened.
      {/if}
    </p>
  {/if}
</div>

<style>
  /* One column that never asks how wide its content is. Safari measures that once and keeps the answer, even when the words change. */
  .widget {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.9rem;
    padding: clamp(0.9rem, 2.5vw, 1.4rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
    font-variant-numeric: tabular-nums;
  }
  p, dl, dd { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .caption, caption { font-size: 0.9rem; color: var(--site-fg-muted); }
  .caption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1rem; margin-bottom: 0.4rem; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: 260px; }
  .stage path { fill: none; vector-effect: non-scaling-stroke; }
  .axis { stroke: var(--mafs-line-color); }
  .band { fill: var(--ink-sea); fill-opacity: 0.18; }
  .middle { stroke: var(--ink-sea); stroke-width: 2.5; }
  .way { stroke: var(--ink-sea); stroke-opacity: 0.3; }
  .way.mine { stroke: var(--ink-orange); stroke-opacity: 1; stroke-width: 2.5; }
  .other { fill: var(--ink-sea); }
  .mine-out { fill: var(--ink-orange); }

  .chips { display: flex; flex-wrap: wrap; gap: 0.6rem; }
  button {
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  button:hover:not(:disabled) { border-color: var(--river); }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }
  button:disabled { opacity: 0.45; cursor: not-allowed; }
  .again { justify-self: start; }

  .sliders label { display: grid; grid-template-columns: 14.5rem 1fr; align-items: center; }
  .off span { opacity: 0.75; }

  dl { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.35rem; }
  dl div { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 1rem; align-items: baseline; }
  dd { font-weight: 600; text-align: right; }
  /* There's room, but Safari would break the line anyway. */
  .against dd { white-space: nowrap; }
  .pair { display: inline-block; white-space: nowrap; }
  .big { font-size: 1.25rem; font-weight: 700; }

  .tables { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(17rem, 100%), 1fr)); gap: 1rem 1.5rem; }
  table { display: table; width: 100%; margin: 0; border-collapse: separate; border-spacing: 3px; table-layout: fixed; font-family: var(--font-mono); font-size: 0.875rem; }
  caption { margin-bottom: 0.25rem; font-family: var(--font-body); text-align: left; }
  th, td { padding: 0.45rem 0.1rem; border: 0; text-align: center; }
  th { width: 1.6rem; background: none; font-weight: 600; color: var(--site-fg-muted); }
  td { border-radius: var(--radius-sm); background: var(--demo-stage); color: var(--site-fg); }
  .company { background: color-mix(in srgb, var(--ink-sea) 20%, var(--demo-card)); }
  .yours { background: var(--ink-orange-text); color: var(--on-ink); font-weight: 700; }
  .noticed { background: color-mix(in srgb, var(--ink-sun) 45%, var(--demo-card)); font-weight: 700; }
  .status { min-height: 3em; }

  @media (max-width: 30rem) {
    .sliders label { grid-template-columns: 1fr; }
    .against { grid-template-columns: minmax(0, 1fr); }
    .against dd { text-align: left; white-space: normal; }
  }
  @media (max-width: 22rem) {
    table { font-size: 0.78rem; }
  }
</style>
