<script lang="ts">
  /**
   * P is what happens and Q is what you expected. Each block is as wide as P says and as tall as Q makes it surprising.
   *   duel  P stays put, and you drag Q until the extra surprise is gone
   *   swap  Q rules out something that happens, and a button trades the two places
   */
  import { Line, Mafs, MovablePoint, Polygon, Tex, Text, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { tidy } from './algebra';
  import { roundSum } from './angles';
  import { clamp } from './row-vectors';
  import { crossEntropy, cutsFor, entropy, FINEST, moveCut, pieces, spread, surprise } from './surprise';

  type Show = 'duel' | 'swap';
  const { show = 'duel' }: { show?: Show } = $props();

  const WEATHER = ['sun', 'cloud', 'rain', 'snow'];
  const HERE = cutsFor([1 / 2, 1 / 4, 1 / 8, 1 / 8]);
  const START = { duel: cutsFor([0.1, 0.15, 0.25, 0.5]), swap: cutsFor([0.5, 0.3, 0.2, 0]) };

  let truth = $state.raw(HERE);
  // svelte-ignore state_referenced_locally
  let model = $state.raw(START[show]);
  const P = $derived(pieces(truth));
  const Q = $derived(pieces(model));
  const total = $derived(crossEntropy(P, Q));
  const least = $derived(entropy(P));
  const isPerfect = $derived(model.every((cut, i) => cut === truth[i]));
  const isMoved = $derived(truth !== HERE || model !== START[show]);
  /** Something happens that Q gave no chance at all. */
  const ruledOut = $derived(total === Infinity);
  /** Rounded so that the sum on screen adds up. */
  const said = $derived(ruledOut ? [least.toFixed(2), '∞', '∞'] : roundSum(least, total - least).map((n) => n.toFixed(2)));
  const blame = $derived(isPerfect ? 'because Q is perfect' : ruledOut ? 'for saying never' : 'for getting Q wrong');

  // Across, the chart runs from 0 to 1. Up, it measures pixels.
  const LEFT = 32;
  const RIGHT = 54;
  const BIT = 36;
  /** Where the middle of each strip is, and what the blocks stand on. */
  const [ROW_Q, ROW_P, FLOOR] = [50, 120, 130];
  const TALL = FLOOR + 6.4 * BIT;
  let stageWidth = $state(640);
  const width = $derived(stageWidth || 640);
  const across = $derived(width - LEFT - RIGHT);
  const up = (bits: number): number => Math.min(TALL + 2, FLOOR + bits * BIT);
  /** Where to write a block's height: on top of it, or higher if one of the two lines would run through. */
  function above(bits: number): number {
    let y = up(bits) + 12;
    for (const line of [up(least), up(total)]) if (Math.abs(line - y) < 11) y = line + 12;
    return y;
  }

  /** How many pixels a number takes. A block thinner than its number goes without. */
  const wide = (text: string, size: number): number => 0.54 * size * text.length;
  const box = (from: number, to: number, low: number, high: number): Vec2[] => [[from, low], [to, low], [to, high], [from, high]];
  const startOf = (cuts: readonly number[], i: number): number => (cuts[i - 1] ?? 0) / FINEST;
  /** Where the names go: under the middle of each piece, unless that's too close to the next one. */
  const names = (chances: number[], cuts: readonly number[]): number[] =>
    spread(chances.map((p, i) => startOf(cuts, i) + p / 2), 44 / across, 8 / across, 1 - 8 / across);
  const bar = $derived([1 + 18 / across, 1 + 46 / across]);

  let stage: HTMLDivElement;
  const GOALS = [
    { says: 'no red', met: () => isPerfect },
    { says: 'endless red', met: () => ruledOut },
  ];
  let done = $state([false, false]);
  $effect(() => {
    const at = GOALS.findIndex((goal, i) => !done[i] && goal.met());
    if (show !== 'duel' || at === -1) return;
    done[at] = true;
    celebrateCorrect(stage);
  });

  function swap(): void {
    [truth, model] = [model, truth];
  }
</script>

{#snippet amount(ink: string, bits: string, name: string)}
  <span class="amount"><strong style:color="var(--{ink})">{bits} bits</strong><small>{name}</small></span>
{/snippet}

<div class="widget">
  <p class="try">
    {#if show === 'duel'}
      <Tex math="P" /> is the weather you get. <Tex math="Q" /> is your forecast, and you can drag it. Get rid of the red.
    {:else}
      Swap which one is right. Does the same mismatch cost the same?
    {/if}
  </p>

  <div class="stage" bind:this={stage} bind:clientWidth={stageWidth} style:--tall="{TALL}px">
    <Mafs
      {width}
      height={TALL}
      viewBox={{ x: [-LEFT / across, 1 + RIGHT / across] as Vec2, y: [0, TALL] }}
      preserveAspectRatio={false}
      label="Four blocks, as wide as the weather is common and as tall as the forecast makes it surprising. Next to them, their average height."
    >
      {#each [1, 2, 3, 4, 5] as n (n)}
        <Text x={-16 / across} y={up(n)} latex={String(n)} color="var(--site-fg-muted)" />
      {/each}

      {#each P as p, i (WEATHER[i])}
        {@const from = startOf(truth, i)}
        {@const never = Q[i] === 0}
        {@const height = tidy(surprise(Q[i]))}
        {@const room = p * across - 2}
        {#if p > 0}
          <Polygon points={box(from, from + p, FLOOR, up(surprise(Q[i])))} color="var(--demo-stage)" weight={1.5} fillColor={never ? 'var(--ink-red-text)' : 'var(--ink-sea)'} fillOpacity={never ? 1 : 0.85} />
          {#if never && room > 18}
            <Text x={from + p / 2} y={TALL - 16} latex={'\\infty'} size={16} color="var(--on-ink)" />
          {:else if !never && room > wide(height, 11.5)}
            <Text x={from + p / 2} y={above(surprise(Q[i]))} latex={height} size={room > wide(height, 14) ? 14 : 11.5} color="var(--ink-sea-text)" />
          {/if}
        {/if}
        <Polygon points={box(from, from + p, ROW_P - 7, ROW_P + 7)} color="var(--demo-stage)" weight={1.5} fillColor="var(--ink-teal)" fillOpacity={1} />
        <Polygon points={box(startOf(model, i), startOf(model, i) + Q[i], ROW_Q - 7, ROW_Q + 7)} color="var(--demo-stage)" weight={1.5} fillColor="var(--ink-sea)" fillOpacity={1} />
      {/each}

      <!-- All four melted down to one height. -->
      <Polygon points={box(bar[0], bar[1], FLOOR, up(least))} weight={0} fillColor="var(--ink-teal)" fillOpacity={1} />
      <Polygon points={box(bar[0], bar[1], up(least), up(total))} weight={0} fillColor={ruledOut ? 'var(--ink-red-text)' : 'var(--ink-red)'} fillOpacity={1} />
      {#if ruledOut}<Text x={(bar[0] + bar[1]) / 2} y={TALL - 16} latex={'\\infty'} size={16} color="var(--on-ink)" />{/if}
      <Line.Segment point1={[0, up(least)]} point2={[bar[1], up(least)]} color="var(--ink-teal)" weight={2} />
      {#if !ruledOut}<Line.Segment point1={[0, up(total)]} point2={[bar[1], up(total)]} color="var(--mafs-fg)" weight={1.5} svg={{ 'stroke-dasharray': '5 4' }} />{/if}

      <Text x={-16 / across} y={ROW_P} latex="P" size={16} color="var(--ink-teal-text)" />
      <Text x={-16 / across} y={ROW_Q} latex="Q" size={16} color="var(--ink-sea-text)" />
      {#each model as cut, i (i)}
        <MovablePoint
          bind:x={() => cut / FINEST, (to) => (model = moveCut(model, i, to))}
          y={ROW_Q}
          color="var(--ink-sea)"
          step={1 / FINEST}
          constrain={([to]) => [clamp(Math.round(to * FINEST) / FINEST, 0, 1), ROW_Q]}
          label="In Q, where {WEATHER[i]} ends and {WEATHER[i + 1]} begins"
        />
      {/each}
    </Mafs>
    <div aria-hidden="true">
      <span class="axis">bits</span>
      {#each [{ chances: P, cuts: truth, y: ROW_P }, { chances: Q, cuts: model, y: ROW_Q }] as row (row.y)}
        {@const at = names(row.chances, row.cuts)}
        {#each WEATHER as name, i (name)}
          <span class="name" style:left="{LEFT + at[i] * across}px" style:top="{TALL - row.y + 11}px">{name}<small>{tidy(row.chances[i], 3)}</small></span>
        {/each}
      {/each}
    </div>
  </div>

  <div class="sum" role="status">
    {@render amount('site-fg', said[2], 'your average surprise')}
    <span>=</span>
    {@render amount('ink-teal-text', said[0], 'the least possible')}
    <span>+</span>
    {@render amount('ink-red-text', said[1], blame)}
  </div>

  <div class="bottom">
    {#if show === 'duel'}
      <ul class="goals">
        {#each GOALS as goal, i (goal.says)}
          <li class={{ met: done[i] }}><span class="tick" aria-hidden="true">{done[i] ? '✓' : ''}</span>{goal.says}<span class="sr-only">{done[i] ? ', done' : ', not yet'}</span></li>
        {/each}
      </ul>
    {:else}
      <button type="button" class="button plain" onclick={swap}>Swap P and Q</button>
    {/if}
    <button type="button" class="button quiet" disabled={!isMoved} onclick={() => ([truth, model] = [HERE, START[show]])}>Start over</button>
  </div>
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
  .widget > * { min-width: 0; }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .stage { position: relative; overflow: hidden; border-radius: var(--radius-lg); background: var(--demo-stage); }
  .stage :global(svg) { width: 100%; height: var(--tall); }
  .axis { position: absolute; top: 0; left: 0.35rem; font-size: 0.8125rem; color: var(--site-fg-muted); }
  .name {
    position: absolute;
    display: grid;
    justify-items: center;
    font-size: 0.8125rem;
    line-height: 1.2;
    transform: translateX(-50%);
  }
  .name small { font-size: 0.75rem; color: var(--site-fg-muted); font-variant-numeric: tabular-nums; }

  .sum { display: flex; justify-content: center; gap: 0.5rem clamp(0.4rem, 2.5vw, 1.5rem); }
  .amount { display: grid; flex: 0 1 9.5rem; align-content: start; justify-items: center; text-align: center; font-variant-numeric: tabular-nums; }
  .amount small { font-size: 0.8125rem; line-height: 1.3; }

  .bottom { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1.5rem; }
  .goals { display: flex; flex-wrap: wrap; gap: 0.4rem 1.5rem; margin: 0; padding: 0; list-style: none; }
  .goals li { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  .tick {
    display: grid;
    place-items: center;
    width: 1.35rem;
    height: 1.35rem;
    border: 1.5px solid var(--input-border);
    border-radius: 50%;
    font-size: 0.85rem;
    font-weight: 700;
  }
  .met { color: var(--ok-text); font-weight: 600; }
  .met .tick { border-color: var(--ok-text); }
</style>
