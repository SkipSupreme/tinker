<script lang="ts">
  /**
   * XOR with a layer in the middle. The first chart has the four inputs and two neurons
   * to drag. The second shows where those neurons put the inputs, and the straight
   * line that splits them as soon as there is one.
   */
  import { Line, Mafs, MovablePoint, Polygon, Text, Vector, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { CORNERS, GATES, PLANE, PLANE_CORNERS, carry, clip, hundredths, nameSpot, turn, type Neuron } from './neurons';

  // Every dot starts on the live side of both lines, so at first the second chart is only the first one, leaning a little.
  // The second arrow points up and to the right, so one good cut with the first line is enough.
  const START: [Neuron, Neuron] = [{ tail: [-0.6, 1.3], w: [1.2, 0.2] }, { tail: [1.2, -0.6], w: [0.3, 1] }];
  /** h1 = ReLU(x1 + x2) and h2 = ReLU(x1 + x2 - 1). The lesson works through these two. */
  const ANSWER: [Neuron, Neuron] = [{ tail: [-0.6, 0.6], w: [1, 1] }, { tail: [1.5, -0.5], w: [1, 1] }];
  const LOOKS = [{ name: 'h_1', ink: 'orange' }, { name: 'h_2', ink: 'teal' }] as const;

  let neurons = $state.raw(START);
  const drawn = $derived(neurons.map((n, i) => ({ ...n, tip: tipOf(n), nameAt: nameSpot(n), ...LOOKS[i] })));
  const change = (i: number, part: Partial<Neuron>) => (neurons = neurons.map((n, k) => (k === i ? { ...n, ...part } : n)) as [Neuron, Neuron]);
  const tipOf = ({ tail, w }: Neuron): Vec2 => [tail[0] + w[0], tail[1] + w[1]];
  const tenth = (v: number) => Math.round(v * 10) / 10;
  const besideTip = [0, 1].map((i) => carry(() => neurons[i].w));
  const besideTail = [0, 1].map((i) => turn(() => neurons[i]));

  const z = (i: number) => ([x, y]: Vec2) => neurons[i].w[0] * (x - neurons[i].tail[0]) + neurons[i].w[1] * (y - neurons[i].tail[1]);
  const hidden = (p: Vec2): Vec2 => [Math.max(0, z(0)(p)), Math.max(0, z(1)(p))];

  /** The hidden layer is flat on each of these, and bends where they meet. */
  function pieces(shape: readonly Vec2[]): Vec2[][] {
    return [1, -1].flatMap((s) => [1, -1].map((t) => clip(clip(shape, (p) => s * z(0)(p)), (p) => t * z(1)(p)))).filter((piece) => piece.length > 2);
  }

  const landed = $derived(CORNERS.map((at, i) => ({ wants: GATES.XOR[i], h: hidden(at).map(hundredths) as unknown as Vec2 })));

  // The best line for the job runs halfway between the two 0s and the two 1s, as far from both as it can get.
  type Pair = [Vec2, Vec2];
  const minus = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
  const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
  const side = ([a, b]: Pair, p: Vec2) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  function nearestOn([a, b]: Pair, p: Vec2): Vec2 {
    const along = minus(b, a);
    const size = dot(along, along);
    const t = size === 0 ? 0 : Math.min(1, Math.max(0, dot(minus(p, a), along) / size));
    return [a[0] + t * along[0], a[1] + t * along[1]];
  }
  const cut = $derived.by(() => {
    const zeros: Pair = [landed[0].h, landed[3].h];
    const ones: Pair = [landed[1].h, landed[2].h];
    const crossed = side(zeros, ones[0]) * side(zeros, ones[1]) < 0 && side(ones, zeros[0]) * side(ones, zeros[1]) < 0;
    if (crossed) return null;
    const links: Pair[] = [...ones.map((p): Pair => [nearestOn(zeros, p), p]), ...zeros.map((p): Pair => [p, nearestOn(ones, p)])];
    const gap = ([p, q]: Pair) => Math.hypot(...minus(q, p));
    const [from, to] = links.reduce((a, b) => (gap(b) < gap(a) ? b : a));
    if (gap([from, to]) < 0.02) return null;
    return { from, to, gap: gap([from, to]), middle: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2] as Vec2 };
  });
  /** Above 0 on the side of the 1s. */
  const output = (h: Vec2) => (cut ? dot(minus(cut.to, cut.from), minus(h, cut.middle)) : 0);
  const roomy = $derived(cut !== null && cut.gap >= 0.12);

  let solved = $state(false);
  let stage: HTMLDivElement;
  $effect(() => {
    if (!roomy || solved) return;
    solved = true;
    celebrateCorrect(stage);
  });

  // The square between the dots, ruled every quarter, to watch it bend.
  const PATCH: Vec2[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const RULED: Pair[] = [0, 0.25, 0.5, 0.75, 1].flatMap((v): Pair[] => [[[v, 0], [v, 1]], [[0, v], [1, v]]]);
  const pathOf = (points: Vec2[]) => `M${points.map((p) => p.join(' ')).join('L')}`;
  /** The same line after the hidden layer: straight, with a corner wherever it crossed a neuron's line. */
  function bent([p, q]: Pair): Vec2[] {
    const stops = [0, 1]
      .map((i) => { const [a, b] = [z(i)(p), z(i)(q)]; return a * b < 0 ? a / (a - b) : 0; })
      .filter((t) => t > 0)
      .sort((a, b) => a - b);
    return [0, ...stops, 1].map((t) => hidden([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]));
  }

  /** Zooms out when an arrow gets long enough to push a dot off the second chart. */
  const zoom = $derived(Math.max(1, ...landed.map(({ h }) => Math.max(h[0] / 2.6, h[1] / 1.56))));
  const box = $derived({ x: [-0.5 * zoom, 2.85 * zoom] as Vec2, y: [-0.42 * zoom, 1.786 * zoom] as Vec2 });
  const boxCorners = $derived<Vec2[]>([[box.x[0], box.y[0]], [box.x[1], box.y[0]], [box.x[1], box.y[1]], [box.x[0], box.y[1]]]);

  /** Dots that land on one spot are drawn once and counted. A 0 and a 1 there stand side by side. */
  const spots = $derived.by(() => {
    const seen = new Map<string, { h: Vec2; wants: number; count: number; shift: number }>();
    for (const { h, wants } of landed) {
      const at = seen.get(`${h} ${wants}`);
      if (at) at.count += 1;
      else seen.set(`${h} ${wants}`, { h, wants, count: 1, shift: 0 });
    }
    for (const spot of seen.values()) {
      if (seen.has(`${spot.h} ${1 - spot.wants}`)) spot.shift = spot.wants ? 0.11 : -0.11;
    }
    return [...seen.values()];
  });
</script>

{#snippet dotAt(x: number, y: number, r: number, wants: number)}
  <circle cx={x} cy={y} {r} fill={wants ? 'var(--ink-sea-text)' : 'var(--ink-red-text)'} />
  <Text {x} {y} latex={String(wants)} size={16} color="var(--on-ink)" />
{/snippet}

{#snippet axes({ x, y }: { x: Vec2; y: Vec2 })}
  <Line.Segment point1={[x[0], 0]} point2={[x[1], 0]} color="var(--site-fg-muted)" weight={1} />
  <Line.Segment point1={[0, y[0]]} point2={[0, y[1]]} color="var(--site-fg-muted)" weight={1} />
{/snippet}

<div class="widget">
  <p class="try">Each neuron says 0 for everything behind its line. Drag the arrows until a single straight line can split the dots in the second picture.</p>

  <div class="panels" bind:this={stage}>
    <figure>
      <figcaption>the four inputs</figcaption>
      <div class="stage">
        <Mafs width={410} height={270} viewBox={PLANE} label="The four inputs, and a line for each of the two neurons">
          {#if cut}
            {#each pieces(PLANE_CORNERS) as piece, i (i)}
              <Polygon points={clip(piece, (p) => output(hidden(p)))} color="none" fillColor="var(--ink-sea)" fillOpacity={0.16} />
              <Polygon points={clip(piece, (p) => -output(hidden(p)))} color="none" fillColor="var(--ink-red)" fillOpacity={0.1} />
            {/each}
          {/if}
          <Polygon points={PATCH} color="none" fillColor="var(--ink-sun)" fillOpacity={0.22} />
          {#each RULED as rule, i (i)}<path d={pathOf(rule)} class="rule" />{/each}
          {@render axes(PLANE)}
          <Text x={2.62} y={-0.24} latex="x_1" size={16} />
          <Text x={-0.3} y={1.68} latex="x_2" size={16} />
          {#each CORNERS as at, i (i)}{@render dotAt(at[0], at[1], 0.125, GATES.XOR[i])}{/each}
          {#each drawn as { tail, w, tip, name, nameAt, ink }, i (i)}
            <Line.ThroughPoints point1={tail} point2={[tail[0] - w[1], tail[1] + w[0]]} color="var(--ink-{ink})" weight={3} />
            <Vector {tail} {tip} color="var(--ink-{ink})" weight={3} />
            <Text x={nameAt[0]} y={nameAt[1]} latex={name} color="var(--ink-{ink}-text)" size={17} />
            <MovablePoint
              bind:x={() => tail[0], (x) => change(i, { tail: [x, neurons[i].tail[1]] })}
              bind:y={() => tail[1], (y) => change(i, { tail: [neurons[i].tail[0], y] })}
              constrain={besideTip[i]}
              color="var(--ink-{ink})"
              label="The line of neuron {i + 1}"
            />
            <MovablePoint
              bind:x={() => tip[0], (x) => change(i, { w: [tenth(x - neurons[i].tail[0]), neurons[i].w[1]] })}
              bind:y={() => tip[1], (y) => change(i, { w: [neurons[i].w[0], tenth(y - neurons[i].tail[1])] })}
              constrain={besideTail[i]}
              color="var(--ink-{ink})"
              label="Tip of neuron {i + 1}'s arrow"
            />
          {/each}
        </Mafs>
      </div>
    </figure>

    <figure>
      <figcaption>where the two neurons put them</figcaption>
      <div class="stage">
        <Mafs width={410} height={270} viewBox={box} label="The same four dots, placed by what the two neurons say">
          {#if cut}
            <Polygon points={clip(boxCorners, output)} color="none" fillColor="var(--ink-sea)" fillOpacity={0.16} />
            <Polygon points={clip(boxCorners, (h) => -output(h))} color="none" fillColor="var(--ink-red)" fillOpacity={0.1} />
          {/if}
          {#each pieces(PATCH) as piece, i (i)}
            <Polygon points={piece.map(hidden)} color="none" fillColor="var(--ink-sun)" fillOpacity={0.22} />
          {/each}
          {@render axes(box)}
          {#each RULED as rule, i (i)}<path d={pathOf(bent(rule))} class="rule" />{/each}
          {#if cut}
            <Line.ThroughPoints
              point1={cut.middle}
              point2={[cut.middle[0] - (cut.to[1] - cut.from[1]), cut.middle[1] + (cut.to[0] - cut.from[0])]}
              color="var(--site-fg)"
              weight={2.5}
            />
          {/if}
          <Text x={2.64 * zoom} y={-0.24 * zoom} latex="h_1" size={17} color="var(--ink-orange-text)" />
          <Text x={-0.28 * zoom} y={1.58 * zoom} latex="h_2" size={17} color="var(--ink-teal-text)" />
          <Text x={1} y={-0.26 * zoom} latex="1" size={14} />
          <Text x={2} y={-0.26 * zoom} latex="2" size={14} />
          <Text x={-0.26 * zoom} y={1} latex="1" size={14} />
          {#each spots as s (`${s.h} ${s.wants}`)}
            {@render dotAt(s.h[0] + s.shift * zoom, s.h[1], 0.105 * zoom, s.wants)}
            {#if s.count > 1}<Text x={s.h[0] + (s.shift + (s.shift < 0 ? -0.27 : 0.27)) * zoom} y={s.h[1] - 0.13 * zoom} latex="\times 2" size={15} />{/if}
          {/each}
        </Mafs>
      </div>
    </figure>
  </div>

  <p class="status" role="status">
    {#if roomy}
      <span class="ok">One straight line does it.</span> The first picture shows it unfolded.
    {:else if cut}
      A line fits, but only just. Can you give it more room?
    {:else}
      No straight line works yet. Try to cut one 0 off from the rest.
    {/if}
  </p>
  <div class="chips">
    <button type="button" onclick={() => (neurons = ANSWER)}>Show our answer</button>
    <button type="button" onclick={() => (neurons = START)}>Start over</button>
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
  p, figure { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .panels { display: grid; gap: 0.75rem; }
  @media (min-width: 640px) {
    .panels { grid-template-columns: 1fr 1fr; }
  }
  figcaption { margin-bottom: 0.3rem; color: var(--site-fg-muted); }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  .rule {
    fill: none;
    stroke: color-mix(in srgb, var(--site-fg) 26%, transparent);
    stroke-width: 1;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }

  /* Room for the longest message, so the buttons hold still. */
  /* Two lines on a phone, for the longest message, so the buttons stay where they are. */
  @media (max-width: 640px) {
    .status { min-height: 3.5em; }
  }
  .ok { color: var(--ok-text); font-weight: 700; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  button {
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  button:hover { border-color: var(--river); }
</style>
