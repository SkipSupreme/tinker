<script lang="ts">
  /**
   * One amount of surprise, held against more than one ruler.
   *   units  bits and nats
   *   loss   nats, bits and equally likely choices, with the places worth knowing marked
   */
  import { Line, Mafs, MovablePoint, Point, Text, type Constraint, type Vec2 } from 'svelte-mafs';
  import { tidy } from './algebra';
  import { catchOn } from './angles';
  import { clamp } from './row-vectors';
  import { BITS_PER_NAT, NATS_PER_BIT, spread } from './surprise';

  type Show = 'units' | 'loss';
  const { show = 'units' }: { show?: Show } = $props();

  // Everything is placed in nats across and in pixels up.
  const GUESSING = Math.log(65);
  const OURS = 1.79;
  /** Shannon in 1951: from 0.6 to 1.3 bits a character. */
  const ENGLISH = [0.6 * NATS_PER_BIT, 1.3 * NATS_PER_BIT];

  const upTo = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => i);
  const NATS = { name: 'nats', at: (n: number) => n, numbers: upTo(4), between: [0.5, 1.5, 2.5, 3.5, 4.5] };
  const BITS = { name: 'bits', at: (n: number) => n * NATS_PER_BIT, numbers: upTo(7), between: [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5] };
  const CHOICES = { name: 'choices', at: Math.log, numbers: [1, 2, 3, 5, 10, 20, 30, 65], between: [4, 6, 7, 8, 9, 40, 50, 60] };

  /** From the bottom up. */
  const rulers = $derived(show === 'units' ? [NATS, BITS] : [CHOICES, BITS, NATS]);
  const most = $derived(show === 'units' ? 7 * NATS_PER_BIT : GUESSING + 0.03);
  const APART = 58;
  const rowOf = (i: number): number => 36 + APART * i;
  const bar = $derived(rowOf(rulers.length) - 6);
  const tall = $derived(bar + (show === 'units' ? 32 : 70));

  let stageWidth = $state(640);
  const LEFT = 68;
  const RIGHT = 28;
  /** How many nats one pixel is. The stage has no width while its lesson step is hidden. */
  const pixel = $derived(most / ((stageWidth || 640) - LEFT - RIGHT));

  const leftOf = (n: number): number => LEFT + n / pixel;
  /** Each name goes over its mark, unless there's no room on a phone. */
  const places = $derived(spread([(ENGLISH[0] + ENGLISH[1]) / 2, OURS, GUESSING].map(leftOf), 78, 0, leftOf(GUESSING) - 8));

  // The lesson that uses each one starts it somewhere worth starting from.
  // svelte-ignore state_referenced_locally
  let nats = $state(show === 'units' ? 2 * NATS_PER_BIT : GUESSING);
  const bits = $derived(nats * BITS_PER_NAT);
  const stops = $derived(show === 'units' ? [...upTo(7).map(BITS.at), ...upTo(4)] : [0, ...ENGLISH, OURS, GUESSING]);

  const along: Constraint = ([x]) => [clamp(catchOn(Math.round(x * 100) / 100, stops, 0.035), 0, most), bar];
  const measure = (n: number, digits: number, unit: string): string => {
    const said = tidy(n, digits);
    return `${said} ${unit}${said === '1' ? '' : 's'}`;
  };
</script>

<div class="widget">
  <p class="try">
    {#if show === 'units'}
      One length, two rulers. Drag the end of the bar to 1 nat. How many bits is that?
    {:else}
      Drag the loss down from guessing to our model, and then to English.
    {/if}
  </p>

  <div class="stage" bind:clientWidth={stageWidth} style:--tall="{tall}px">
    <Mafs
      width={stageWidth || 640}
      height={tall}
      viewBox={{ x: [-LEFT * pixel, most + RIGHT * pixel] as Vec2, y: [0, tall] }}
      preserveAspectRatio={false}
      label="A bar above {rulers.length} rulers: {rulers.map((r) => r.name).toReversed().join(', ')}"
    >
      {#if show === 'loss'}
        <Line.Segment point1={[ENGLISH[0], bar + 26]} point2={[ENGLISH[1], bar + 26]} color="var(--ink-teal)" weight={8} />
        {#each [OURS, GUESSING] as at (at)}
          <Line.Segment point1={[at, bar + 20]} point2={[at, bar + 32]} color="var(--mafs-fg)" weight={2} />
        {/each}
      {/if}

      {#each rulers as ruler, i (ruler.name)}
        {@const y = rowOf(i)}
        <Line.Segment point1={[0, y]} point2={[most, y]} color="var(--mafs-fg)" weight={1.5} />
        {#each [...ruler.between, ...ruler.numbers] as n (n)}
          {#if ruler.at(n) <= most}
            <Line.Segment point1={[ruler.at(n), y]} point2={[ruler.at(n), y + (ruler.numbers.includes(n) ? 10 : 6)]} color="var(--mafs-fg)" weight={1} />
          {/if}
        {/each}
        {#each ruler.numbers as n (n)}
          {#if ruler.at(n) <= most}<Text x={ruler.at(n)} y={y - 14} latex={String(n)} size={14} />{/if}
        {/each}
      {/each}

      <Line.Segment point1={[0, bar]} point2={[nats, bar]} color="var(--ink-sea)" weight={8} />
      <!-- It stops at the first ruler, so it doesn't run through the numbers. -->
      <Line.Segment point1={[nats, rowOf(rulers.length - 1)]} point2={[nats, bar]} color="var(--ink-sea)" weight={1.5} />
      {#each rulers as ruler, i (ruler.name)}<Point x={nats} y={rowOf(i)} color="var(--ink-sea)" />{/each}
      <MovablePoint bind:x={nats} y={bar} color="var(--ink-sea)" step={0.05} constrain={along} label={show === 'units' ? 'End of the bar' : 'The loss'} />
    </Mafs>
    <div aria-hidden="true">
      {#each rulers as ruler, i (ruler.name)}<span class="ruler" style:bottom="{rowOf(i)}px">{ruler.name}</span>{/each}
      {#if show === 'loss'}
        {#each ['English', 'our model', 'guessing'] as name, i (name)}<span class={['place', { english: i === 0 }]} style:left="{places[i]}px">{name}</span>{/each}
      {/if}
    </div>
  </div>

  <p class="says" role="status">
    {#if show === 'units'}
      The bar is {measure(bits, 2, 'bit')} long. That's about {measure(nats, 1, 'nat')}.
    {:else}
      {measure(nats, 2, 'nat')}, {measure(bits, 2, 'bit')} or {measure(Math.exp(nats), 1, 'equally likely choice')}.
    {/if}
  </p>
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
  .stage span { position: absolute; font-size: 0.875rem; line-height: 1.25rem; white-space: nowrap; }
  .ruler { left: 0.4rem; color: var(--site-fg-muted); transform: translateY(50%); }
  .place { top: 0.35rem; transform: translateX(-50%); }
  .english { color: var(--ink-teal-text); }
  .says { font-variant-numeric: tabular-nums; }
  @media (max-width: 560px) {
    .says { min-height: 3.2em; }
  }
</style>
