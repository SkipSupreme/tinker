<script lang="ts">
  /**
   * One number line, used three ways.
   *   <NumberLineWalker start={3} />              a number, and how far it is from zero
   *   <NumberLineWalker start={-2} other={3} />   two numbers, and how far apart they are
   *   <NumberLineWalker start={-1} moves={[['+', 5], ['-', -3]]} />   steps, and where they land
   */
  import { cubicOut } from 'svelte/easing';
  import { prefersReducedMotion, Tween } from 'svelte/motion';
  import { Line, Mafs, MovablePoint, Point, Polygon, Tex, Text } from 'svelte-mafs';

  /** ['-', -3] is "take away −3". */
  type Move = ['+' | '-', number];

  interface Props {
    start?: number;
    /** A second number, to measure the gap between the two. */
    other?: number;
    /** One button for each. */
    moves?: Move[];
    domain?: [number, number];
  }
  let { start = 3, other, moves = [], domain = [-6, 6] }: Props = $props();

  const MOST_STEPS = 4;
  const AXIS = 'var(--site-fg-muted)';

  let x = $state(start);
  let y = $state(other ?? 0);
  let taken: Move[] = $state([]);
  let width = $state(640);

  const walking = $derived(moves.length > 0);
  const [lo, hi] = $derived(domain);

  // Up and down is in screen px, so handles, arrows and labels keep their
  // distance from the line at any width.
  const above = $derived(walking ? 146 : 56);
  const below = 44;
  const rowOf = (step: number) => 34 + 26 * step;

  const PAD = 0.9;
  const ticks = $derived(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i));
  /** How much of the number line one screen px covers. */
  const px = $derived((hi - lo + 2 * PAD) / width);
  const labelEvery = $derived(1 / px >= 26 ? 1 : 1 / px >= 20 ? 2 : 5);

  /** Places the dot can stop, for each whole step. */
  const stopsPerStep = $derived(walking ? 1 : other === undefined ? 10 : 2);
  // Adding 0 turns −0 into 0.
  const tidy = (v: number) => Math.round(v * stopsPerStep) / stopsPerStep + 0;
  const between = (min: number, v: number, max: number) => Math.min(max, Math.max(min, v));

  const length = ([op, n]: Move) => (op === '+' ? n : -n);
  const stops = $derived(taken.reduce((at, move) => [...at, at[at.length - 1] + length(move)], [x]));
  const landed = $derived(stops[stops.length - 1]);

  // The last arrow draws itself from its tail to its tip.
  const drawn = new Tween(1, { duration: 480, easing: cubicOut });
  const tipOf = (step: number) =>
    step === taken.length - 1 ? stops[step] + (stops[step + 1] - stops[step]) * drawn.current : stops[step + 1];

  const leaves = (move: Move) => landed + length(move) < lo || landed + length(move) > hi;
  const isFull = $derived(taken.length >= MOST_STEPS);

  function take(move: Move) {
    taken.push(move);
    if (prefersReducedMotion.current) return;
    drawn.set(0, { duration: 0 });
    drawn.set(1);
  }
  function startOver() {
    taken = [];
    x = start;
  }

  // Dragging the start carries the whole walk along, so keep all of it in view.
  const constrainX = ([to]: readonly [number, number]): [number, number] => {
    const reach = stops.map((s) => s - x);
    return [between(lo - Math.min(...reach), tidy(to), hi - Math.max(...reach)), 0];
  };
  const constrainY = ([to]: readonly [number, number]): [number, number] => [between(lo, tidy(to), hi), 0];

  const inBrackets = (n: number) => (n < 0 ? `(${n})` : `${n}`);
  const bars = (inside: string | number) => `\\lvert ${inside} \\rvert`;
  const label = ([op, n]: Move) => `${op}\\,${inBrackets(n)}`;
  const steps = (n: number) => (Math.abs(n) === 1 ? 'step' : 'steps');
  const sayMove = ([op, n]: Move) => `${op === '+' ? 'Add' : 'Subtract'} ${n < 0 ? 'negative ' : ''}${Math.abs(n)}`;

  // Side by side, the letters would read as x times y, so they stay 22px apart.
  const lean = $derived(other === undefined ? 0 : (Math.max(0, 22 * px - Math.abs(x - y)) / 2) * (x <= y ? -1 : 1));
</script>

{#snippet arrow(tail: number, tip: number, row: number, color: string, weight: number)}
  {@const head = Math.min(11 * px, Math.abs(tip - tail)) * Math.sign(tip - tail)}
  <Line.Segment point1={[tail, row]} point2={[tip - head / 2, row]} {color} {weight} />
  <Polygon points={[[tip, row], [tip - head, row + 5.5], [tip - head, row - 5.5]]} {color} fillColor={color} fillOpacity={1} weight={0} />
{/snippet}

{#snippet dots(at: number, from: number, to: number)}
  <Line.Segment point1={[at, from]} point2={[at, to]} color={AXIS} weight={1} svg={{ 'stroke-dasharray': '2 3' }} />
{/snippet}

<div class="widget">
  <p class="try">
    {#if walking}
      Take a step. Drag the orange dot to start somewhere else.
    {:else if other !== undefined}
      Drag either dot.
    {:else}
      Drag the orange dot.
    {/if}
  </p>

  <div class="stage" bind:clientWidth={width} style:--height="{above + below}px">
    <Mafs
      {width}
      height={above + below}
      viewBox={{ x: [lo - PAD, hi + PAD], y: [-below, above] }}
      preserveAspectRatio={false}
      label="Number line from {lo} to {hi}"
    >
      {@render arrow(0, lo - PAD, 0, AXIS, 1.5)}
      {@render arrow(0, hi + PAD, 0, AXIS, 1.5)}
      {#each ticks as t (t)}
        {@const half = t === 0 ? 10 : 5}
        <Line.Segment point1={[t, -half]} point2={[t, half]} color={t === 0 ? 'var(--site-fg)' : AXIS} weight={t === 0 ? 2 : 1.25} />
        {#if t % labelEvery === 0}
          <Text x={t} y={-31} latex={String(t)} size={14} color={t === 0 ? 'var(--site-fg)' : AXIS} />
        {/if}
      {/each}

      {#if walking}
        {#each taken as _, i (i)}
          {@render dots(stops[i], i === 0 ? 0 : rowOf(i - 1), rowOf(i))}
        {/each}
        {#if taken.length > 0}
          {@const tip = tipOf(taken.length - 1)}
          {@render dots(tip, rowOf(taken.length - 1), 0)}
          <Point x={tip} y={0} color="var(--site-fg)" />
        {/if}
        {#each taken as move, i (i)}
          {@const row = rowOf(i)}
          {@const color = length(move) > 0 ? 'sea' : 'red'}
          {@const middle = (stops[i] + stops[i + 1]) / 2}
          {@const half = (move[1] < 0 ? 21 : 11) * px}
          <!-- Clears the dotted lines away from behind the label. -->
          <Polygon points={[[middle - half, row + 3], [middle + half, row + 3], [middle + half, row + 19], [middle - half, row + 19]]} weight={0} fillColor="var(--demo-stage)" fillOpacity={1} />
          {@render arrow(stops[i], tipOf(i), row, `var(--ink-${color})`, 3)}
          <Text x={middle} y={row + 11} latex={label(move)} size={14} color="var(--ink-{color}-text)" />
        {/each}
      {:else}
        <Line.Segment point1={[y, 0]} point2={[x, 0]} color="var(--ink-sea)" weight={6} />
        <Text x={x + lean} y={35} latex={other === undefined ? String(x) : 'x'} size={18} color="var(--ink-orange-text)" />
      {/if}

      {#if other !== undefined}
        <Text x={y - lean} y={35} latex="y" size={18} color="var(--ink-orange-text)" />
        <MovablePoint bind:x={y} y={0} color="var(--ink-orange)" step={1 / stopsPerStep} constrain={constrainY} label="y" />
      {/if}
      <MovablePoint
        bind:x
        y={0}
        color="var(--ink-orange)"
        step={1 / stopsPerStep}
        constrain={constrainX}
        label={walking ? 'Where the walk starts' : other === undefined ? 'Your number' : 'x'}
      />
    </Mafs>
  </div>

  {#if walking}
    <p class="says sum" aria-live="polite">
      <span class="orange"><Tex math={String(x)} /></span>
      {#each taken as move, i (i)}
        <span class={length(move) > 0 ? 'sea' : 'red'}><Tex math={label(move)} /></span>
      {/each}
      {#if taken.length > 0}<strong><Tex math="=\,{landed}" /></strong>{/if}
    </p>
    <div class="buttons">
      {#each moves as move (move.join())}
        <button type="button" class="button plain" aria-label={sayMove(move)} disabled={isFull || leaves(move)} onclick={() => take(move)}>
          <Tex math={label(move)} />
        </button>
      {/each}
    </div>
    <div class="undo">
      <button type="button" class="button quiet" disabled={taken.length === 0} onclick={() => taken.pop()}>Undo</button>
      <button type="button" class="button quiet" disabled={taken.length === 0 && x === start} onclick={startOver}>Start over</button>
      <span class="note" role="status">
        {#if taken.length > 0 && landed === x}You're back where you started.{/if}
        {#if isFull}
          That's all the steps this picture has room for.
        {:else if moves.some(leaves)}
          The line goes on forever, but this picture stops at {landed < 0 ? `−${-lo}` : hi}.
        {/if}
      </span>
    </div>
  {:else if other !== undefined}
    <div class="says" aria-live="polite">
      {#each [['x - y', x, y], ['y - x', y, x]] as const as [names, a, b] (names)}
        <p class="sum">
          <Tex math={bars(names)} />
          <Tex math="=\,{bars(`${a} - ${inBrackets(b)}`)}" />
          <Tex math="=\,{bars(a - b)}" />
          <strong><Tex math="=\,{Math.abs(a - b)}" /></strong>
        </p>
      {/each}
    </div>
  {:else}
    <p class="says" aria-live="polite">
      {#if x === 0}
        This is zero. Every other number is measured from here.
      {:else}
        <Tex math={String(x)} /> is <strong>{Math.abs(x)} {steps(x)}</strong> to the <strong>{x < 0 ? 'left' : 'right'}</strong> of zero.
      {/if}
    </p>
  {/if}
</div>

<style>
  .widget {
    display: grid;
    gap: 0.75rem;
    padding: clamp(1rem, 3vw, 1.5rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
  }
  .widget p {
    margin: 0;
  }
  .stage {
    min-width: 0;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global([data-mafs-root]) {
    width: 100%;
    height: var(--height);
  }
  .says {
    min-height: 1.7em;
    font-size: 1.125rem;
    font-variant-numeric: tabular-nums;
  }
  .sum {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.3rem;
  }
  .orange { color: var(--ink-orange-text); }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }
  .buttons,
  .undo {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem;
  }
  .buttons .button {
    min-width: 52px;
    padding-inline: 0.8rem;
  }
  .undo { gap: 0 1.25rem; }
  .note {
    font-size: 0.9rem;
    color: var(--site-fg-muted);
  }
</style>
