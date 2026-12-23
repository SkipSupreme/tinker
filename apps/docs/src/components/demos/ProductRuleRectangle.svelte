<script lang="ts">
  /**
   * A rectangle that grows for a moment. It gains two strips and a corner, and
   * the shorter the moment, the less the corner counts. That is the product
   * rule. With `square` both sides are x, and what comes out is 2x.
   */
  import { untrack } from 'svelte';
  import { Mafs, MovablePoint, Polygon, Tex, Text, type Vec2 } from 'svelte-mafs';

  interface Props {
    square?: boolean;
  }
  const { square = false }: Props = $props();

  /** How fast the sides grow. A square's sides grow by exactly the small step. */
  const U_RATE = $derived(square ? 1 : 3);
  const V_RATE = $derived(square ? 1 : 2);
  const names = $derived(
    square
      ? { d: 'dx', u: 'x', v: 'x', du: 'dx', dv: 'dx', corner: 'dx^2' }
      : { d: 'dt', u: 'u', v: 'v', du: 'du', dv: 'dv', corner: 'du\\,dv' },
  );

  let u = $state(untrack(() => (square ? 3 : 5)));
  let height = $state(4);
  const v = $derived(square ? u : height);

  /** The small step, from most down to 0.01. */
  const most = $derived(square ? 1 : 0.5);
  let d = $state(untrack(() => most));
  const du = $derived(U_RATE * d);
  const dv = $derived(V_RATE * d);

  const pieces = $derived([
    { name: 'right strip', math: `${names.v}\\,${names.du}`, ink: 'sea', area: v * du },
    { name: 'top strip', math: `${names.u}\\,${names.dv}`, ink: 'red', area: u * dv },
    { name: 'corner', math: names.corner, ink: 'sun', area: du * dv },
  ]);
  const total = $derived(pieces.reduce((sum, piece) => sum + piece.area, 0));

  const box = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  /** Quarter steps, so the numbers in the table stay easy to check by hand. */
  const quarter = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n * 4) / 4));
  const followU = ([x]: Vec2): Vec2 => [quarter(x, 2, square ? 4 : 6), 0];
  const followV = ([, y]: Vec2): Vec2 => [0, quarter(y, 1.5, 4.5)];
</script>

<div class="widget">
  <p class="try">
    {#if square}
      Make <Tex math="dx" /> smaller and watch the corner.
    {:else}
      Make <Tex math="dt" /> smaller and watch the corner. Then stretch one side.
    {/if}
  </p>

  <div class="stage">
    <Mafs
      width={square ? 400 : 465}
      height={square ? 400 : 360}
      viewBox={square ? { x: [-0.9, 5.9], y: [-0.9, 5.9] } : { x: [-0.9, 8.4], y: [-0.9, 6.3] }}
      label={square ? 'A square with a strip added on the right, on top, and in the corner' : 'A rectangle with a strip added on the right, on top, and in the corner'}
    >
      <Polygon points={box(0, 0, u, v)} color="var(--site-fg-muted)" weight={1.5} fillColor="var(--site-fg-muted)" fillOpacity={0.12} />
      <Polygon points={box(u, 0, u + du, v)} color="var(--ink-sea)" weight={1.5} fillColor="var(--ink-sea)" fillOpacity={0.4} />
      <Polygon points={box(0, v, u, v + dv)} color="var(--ink-red)" weight={1.5} fillColor="var(--ink-red)" fillOpacity={0.4} />
      <Polygon points={box(u, v, u + du, v + dv)} color="var(--ink-sun)" weight={1.5} fillColor="var(--ink-sun)" fillOpacity={1} />

      <Text x={u / 2} y={-0.45} latex={names.u} size={17} />
      <Text x={-0.45} y={v / 2} latex={names.v} size={17} />
      <Text x={u + du / 2} y={v + dv + 0.45} latex={names.du} size={17} />
      <Text x={u + du + 0.5} y={v + dv / 2} latex={names.dv} size={17} />

      <MovablePoint bind:x={u} y={0} constrain={followU} step={0.25} color="var(--ink-orange)" label={square ? 'Side of the square' : 'Width u'} />
      {#if !square}
        <MovablePoint x={0} bind:y={height} constrain={followV} step={0.25} color="var(--ink-orange)" label="Height v" />
      {/if}
    </Mafs>
  </div>

  <div class="numbers">
    <label>
      <Tex math={`${names.d} = ${d.toFixed(2)}`} />
      <input type="range" min="0.01" max={most} step="0.01" bind:value={d} aria-label="Value of {names.d}" />
    </label>
    <table>
      <thead>
        <tr><th scope="col">gained</th><th scope="col">area</th><th scope="col">area ÷ <Tex math={names.d} /></th></tr>
      </thead>
      <tbody>
        {#each pieces as { name, math, ink, area } (name)}
          <tr>
            <th scope="row"><i style:background="var(--ink-{ink})"></i>{name}, <Tex {math} /></th>
            <td>{area.toFixed(3)}</td>
            <td>{(area / d).toFixed(2)}</td>
          </tr>
        {/each}
        <tr class="total"><th scope="row">total</th><td>{total.toFixed(3)}</td><td>{(total / d).toFixed(2)}</td></tr>
      </tbody>
    </table>
    {#if !square}
      <p class="note"><Tex math="u" /> grows by {U_RATE} a second and <Tex math="v" /> by {V_RATE} a second.</p>
    {/if}
  </div>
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
  .stage {
    overflow: hidden;
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
    user-select: none;
    -webkit-user-select: none;
  }
  .stage :global(svg) { width: 100%; height: auto; }

  .numbers { display: grid; gap: 0.75rem; font-variant-numeric: tabular-nums; }
  label { display: grid; gap: 0.25rem; }
  input { width: 100%; }

  table { display: table; width: 100%; margin: 0; border-collapse: collapse; }
  th, td { padding: 0.35rem 0; border: 0; text-align: right; font-weight: 400; }
  th:first-child { text-align: left; }
  thead th { font-size: 0.875rem; color: var(--site-fg-muted); }
  tbody tr { border-top: 1px solid var(--site-border); }
  td:last-child { font-weight: 700; }
  .total > * { font-weight: 700; }
  i {
    display: inline-block;
    width: 0.8em;
    height: 0.8em;
    margin-right: 0.5em;
    border-radius: 3px;
  }
  .note { font-size: 0.875rem; color: var(--site-fg-muted); }

  @media (min-width: 700px) {
    .widget { grid-template-columns: 1.15fr 1fr; grid-template-rows: auto 1fr; gap: 0.9rem 1.5rem; }
    .stage { grid-row: 1 / 3; order: -1; }
  }
</style>
