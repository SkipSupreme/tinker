<script lang="ts">
  import { Circle, Coordinates, Line, Mafs, MovablePoint, Plot, Tex, Text, Vector, type Constraint, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { CHART, apply, eigenlines, fmt, labelSpot, lineThrough, matrixTex, outline, rotation, type Matrix, type Segment } from './row-vectors';

  // No two share a line, so switching never hands over one that was not looked for.
  const CHOICES: { name: string; m: Matrix }[] = [
    { name: 'stretch', m: [[1.5, 0.5], [1, 1]] },
    { name: 'mirror', m: [[-0.6, 0.8], [0.8, 0.6]] },
    { name: 'quarter turn', m: [[0, 1], [-1, 0]] },
  ];
  let choice = $state(0);
  const A = $derived(CHOICES[choice].m);
  const answers = $derived(eigenlines(A));

  // Only the direction of v matters, so it rides on a circle.
  const RADIUS = 1.5;
  const onCircle = (angle: number): Vec2 => [RADIUS * Math.cos(angle), RADIUS * Math.sin(angle)];
  const START = onCircle((100 * Math.PI) / 180);
  let x = $state(START[0]);
  let y = $state(START[1]);
  const v = $derived<Vec2>([x, y]);
  const image = $derived(apply(v, A));

  /** How far off a line still catches. Small enough that the arrow keys, at 0.2 a press, can get v off again. */
  const CATCH = (3.5 * Math.PI) / 180;
  const ride: Constraint = (p) => {
    const free = onCircle(Math.atan2(p[1], p[0]));
    for (const { along } of answers) {
      const forward = free[0] * along[0] + free[1] * along[1];
      if (Math.abs(forward) > RADIUS * Math.cos(CATCH)) {
        const way = Math.sign(forward) * RADIUS;
        return [way * along[0], way * along[1]];
      }
    }
    return free;
  };

  /** Which line v is on, or -1. */
  const on = $derived(answers.findIndex(({ along }) => Math.abs(v[0] * along[1] - v[1] * along[0]) < 1e-9));
  const turned = $derived((Math.atan2(Math.abs(v[0] * image[1] - v[1] * image[0]), v[0] * image[0] + v[1] * image[1]) * 180) / Math.PI);

  let found = $state<boolean[][]>(CHOICES.map(() => []));
  let stage: HTMLDivElement;
  $effect(() => {
    if (on === -1 || found[choice][on]) return;
    found[choice][on] = true;
    celebrateCorrect(stage);
  });
  const count = $derived(found[choice].filter(Boolean).length);

  /** Which tenths of the circle v has been in, for each matrix. Both ends of a line count, so half a turn is enough. */
  let been = $state<boolean[][]>(CHOICES.map(() => []));
  $effect(() => {
    const tenth = Math.floor(((Math.atan2(v[1], v[0]) / Math.PI + 1) % 1) * 10);
    if (!been[choice][tenth]) been[choice][tenth] = true;
  });
  const hasNone = $derived(answers.length === 0 && been[choice].filter(Boolean).length === 10);

  const lines = $derived<Segment[]>([
    [[0, 0], v],
    [[0, 0], image],
    ...outline(rotation(0), RADIUS),
    ...outline(A, RADIUS),
    ...answers.filter((_, i) => found[choice][i]).map(({ along }) => lineThrough(along)),
  ]);
  const vName = $derived(labelSpot(v, lines));
  const imageName = $derived(labelSpot(image, [...lines, [vName, vName]], { half: 0.15 }));
</script>

<div class="widget">
  <p class="try">Drag <Tex math={'\\mathbf{v}'} /> around the circle. Where do <Tex math={'\\mathbf{v}'} /> and <Tex math={'\\mathbf{v}A'} /> share a line?</p>

  <div class="stage" bind:this={stage}>
    <Mafs {...CHART} label="An arrow on a circle, and where the matrix sends it">
      <Coordinates.Cartesian />
      <Circle center={[0, 0]} radius={RADIUS} color="var(--site-fg-muted)" weight={1.5} opacity={0.6} />
      <Plot.Parametric xy={(t) => apply(onCircle(t), A)} t={[0, 2 * Math.PI]} color="var(--ink-sea)" weight={1.5} opacity={0.45} />
      {#each answers as { along }, i (i)}
        {#if found[choice][i]}
          <Line.ThroughPoints point1={[0, 0]} point2={along} color="var(--ink-teal)" weight={2} svg={{ 'stroke-dasharray': '7 5' }} />
        {/if}
      {/each}
      <Vector tail={[0, 0]} tip={v} color="var(--ink-orange)" weight={3} />
      <Vector tail={[0, 0]} tip={image} color="var(--ink-sea)" weight={3.5} />
      <MovablePoint bind:x bind:y constrain={ride} step={0.2} color="var(--ink-orange)" label="Tip of v" />
      <Text x={vName[0]} y={vName[1]} latex={'\\mathbf{v}'} color="var(--ink-orange-text)" size={18} />
      <Text x={imageName[0]} y={imageName[1]} latex={'\\mathbf{v}A'} color="var(--ink-sea-text)" size={18} />
    </Mafs>
  </div>

  <div class="row">
    <Tex math={`A=${matrixTex(A)}`} />
    <span class="chips">
      {#each CHOICES as { name }, i (name)}
        <button type="button" aria-pressed={choice === i} onclick={() => (choice = i)}>{name}</button>
      {/each}
    </span>
  </div>

  <p class="answer" role="status">
    {#if on === -1}
      <Tex math="A" /> turns this <Tex math={'\\mathbf{v}'} /> by <strong>{fmt(turned)}°</strong>
    {:else}
      Same line. <strong><Tex math={`\\mathbf{v}A=${Number(answers[on].stretch.toFixed(2))}\\,\\mathbf{v}`} /></strong>
    {/if}
    <span class="count">{hasNone ? 'You have tried them all, and there are none' : count === 0 ? 'No lines found yet' : count === 1 ? '1 line found' : `${count} lines found`}</span>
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
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }

  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.5rem; }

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
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .answer {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.2rem 0.4rem;
    min-height: 2.2rem;
    font-variant-numeric: tabular-nums;
  }
  .answer strong { font-size: 1.25rem; }
  .count { margin-left: auto; color: var(--site-fg-muted); }
  /* Both never fit side by side here, so they always stack and nothing below jumps. */
  @media (max-width: 30rem) {
    .count { flex-basis: 100%; }
  }
</style>
