<script lang="ts">
  /**
   * The point at angle α, turned by β. The path to it is cos α across and sin α up.
   * After the turn each half of the path goes partly across and partly up, and the
   * box around it shows those four pieces.
   */
  import { clamp, Line, Mafs, MovablePoint, Plot, Tex, Text, type Constraint, type Vec2 } from 'svelte-mafs';
  import { onCircle, roundSum } from './angles';
  import { fmt } from './row-vectors';

  /** Between these, and with α + β at most a quarter turn, every number has room beside its piece. */
  const [LOW, HIGH] = [0.32, 1.05];
  const QUARTER = Math.PI / 2;
  let alpha = $state(0.65);
  let beta = $state(0.45);
  const [cosA, sinA] = $derived(onCircle(alpha));
  const [cosB, sinB] = $derived(onCircle(beta));

  const bend = $derived(onCircle(beta, cosA));
  const [x, y] = $derived(onCircle(alpha + beta));
  const across = $derived(roundSum(cosA * cosB, -sinA * sinB));
  const up = $derived(roundSum(cosA * sinB, sinA * cosB));

  const angleOf = ([px, py]: Vec2) => Math.atan2(py, px);
  const turnBoth: Constraint = (p) => {
    beta = clamp(angleOf(p), LOW, Math.min(HIGH, QUARTER - alpha));
    return onCircle(beta);
  };
  const turnEnd: Constraint = (p) => {
    alpha = clamp(angleOf(p) - beta, LOW, Math.min(HIGH, QUARTER - beta));
    return onCircle(alpha + beta);
  };
</script>

<div class="widget">
  <p class="try">Drag the two points. Which numbers add up to the height of the top one?</p>

  <div class="body">
    <div class="stage">
      <Mafs width={400} height={376} viewBox={{ x: [-0.24, 1.2], y: [-0.18, 1.174] }} label="A path of a blue and a red piece, turned, with a box around it">
        <!-- A bit of the unit circle at each point. All of it would run through the numbers. -->
        {#each [beta, alpha + beta] as angle}
          <Plot.Parametric xy={(t) => onCircle(t)} t={[angle - 0.08, angle + 0.08]} color="var(--site-fg-muted)" weight={1.5} />
        {/each}
        <Plot.Parametric xy={(t) => onCircle(t, 0.24)} t={[0, beta]} color="var(--ink-orange)" weight={2.5} />
        <Plot.Parametric xy={(t) => onCircle(t, 0.3)} t={[beta, alpha + beta]} color="var(--ink-orange)" weight={2.5} />
        <Text x={0.33 * Math.cos(beta / 2)} y={0.33 * Math.sin(beta / 2)} latex="\beta" size={16} color="var(--ink-orange-text)" />
        <Text x={0.38 * Math.cos(beta + alpha / 2)} y={0.38 * Math.sin(beta + alpha / 2)} latex="\alpha" size={16} color="var(--ink-orange-text)" />

        <Line.Segment point1={bend} point2={onCircle(beta)} color="var(--site-fg-muted)" weight={1.5} svg={{ 'stroke-dasharray': '4 5' }} />
        <Line.Segment point1={[0, 0]} point2={[x, y]} color="var(--site-fg)" weight={2} />
        <Line.Segment point1={[0, 0]} point2={bend} color="var(--ink-sea)" weight={5} />
        <Line.Segment point1={bend} point2={[x, y]} color="var(--ink-red)" weight={5} />

        <Line.Segment point1={[0, 0]} point2={[bend[0], 0]} color="var(--ink-sea)" weight={2} />
        <Line.Segment point1={[bend[0], 0]} point2={bend} color="var(--ink-sea)" weight={2} />
        <Line.Segment point1={bend} point2={[bend[0], y]} color="var(--ink-red)" weight={2} />
        <Line.Segment point1={[bend[0], y]} point2={[x, y]} color="var(--ink-red)" weight={2} />
        <Line.Segment point1={[x, y]} point2={[0, y]} color="var(--ink-teal)" weight={2} />
        <Line.Segment point1={[0, y]} point2={[0, 0]} color="var(--ink-teal)" weight={2} />

        <Text x={bend[0] / 2} y={-0.08} latex={fmt(across[0], 2)} size={16} color="var(--ink-sea-text)" />
        <Text x={bend[0] + 0.1} y={bend[1] / 2} latex={fmt(up[0], 2)} size={16} color="var(--ink-sea-text)" />
        <Text x={bend[0] + 0.1} y={(bend[1] + y) / 2} latex={fmt(up[1], 2)} size={16} color="var(--ink-red-text)" />
        <Text x={(bend[0] + x) / 2} y={y + 0.08} latex={fmt(-across[1], 2)} size={16} color="var(--ink-red-text)" />
        <Text x={x / 2} y={y + 0.08} latex={fmt(across[2], 2)} size={16} color="var(--ink-teal-text)" />
        <Text x={-0.12} y={y / 2} latex={fmt(up[2], 2)} size={16} color="var(--ink-teal-text)" />

        <MovablePoint x={cosB} y={sinB} constrain={turnBoth} color="var(--ink-orange)" label="Point at angle β, turns the whole path" />
        <MovablePoint {x} {y} constrain={turnEnd} color="var(--ink-orange)" label="Point at angle α + β, changes α" />
      </Mafs>
    </div>

    <dl>
      <dt><Tex math="\sin(\alpha + \beta)" /></dt>
      <dd><b class="teal">{fmt(up[2], 2)}</b> = <b class="sea">{fmt(up[0], 2)}</b> + <b class="red">{fmt(up[1], 2)}</b></dd>
      <dt><Tex math="\cos(\alpha + \beta)" /></dt>
      <dd><b class="teal">{fmt(across[2], 2)}</b> = <b class="sea">{fmt(across[0], 2)}</b> − <b class="red">{fmt(-across[1], 2)}</b></dd>
    </dl>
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
  p, dl, dd { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .body { display: grid; gap: 0.9rem 1.75rem; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }

  dl { display: grid; gap: 0.2rem; }
  dd { font-size: 1.25rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
  dd + dt { margin-top: 0.75rem; }
  b { font-weight: 600; }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }
  .teal { color: var(--ink-teal-text); }

  @media (min-width: 640px) {
    .body { grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); align-items: center; }
  }
</style>
