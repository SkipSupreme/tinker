<script lang="ts">
  /**
   * RoPE on one pair of numbers. Every position turns the query or key that
   * stands there by another 30°, so the score depends on how far apart the two
   * are and on nothing else.
   */
  import { Circle, Mafs, Tex, Text, Vector, type Vec2 } from 'svelte-mafs';
  import { onCircle } from './angles';
  import { apply, clamp, fmt, rotation } from './row-vectors';

  const POSITIONS = 12;
  const DEGREES = 30;
  const radians = (degrees: number): number => (degrees * Math.PI) / 180;
  // Set up so that the score is highest two positions back.
  const Q = onCircle(radians(10), 2);
  const K = onCircle(radians(70), 1.5);

  let back = $state(1);
  let at = $state(2);
  const keyAt = $derived(at - back);

  const q = $derived(apply(Q, rotation(radians(DEGREES * at))));
  const k = $derived(apply(K, rotation(radians(DEGREES * keyAt))));
  const score = $derived(q[0] * k[0] + q[1] * k[1]);

  /** Beyond the tip of the arrow. */
  const beyond = (p: Vec2, gap = 0.32): Vec2 => {
    const size = Math.hypot(...p);
    return [(p[0] * (size + gap)) / size, (p[1] * (size + gap)) / size];
  };

  const corner = $derived.by((): string => {
    const [from, to] = [Math.atan2(k[1], k[0]), Math.atan2(q[1], q[0])];
    const between = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    if (Math.abs(between) < 0.01) return '';
    const [a, b] = [onCircle(from, 0.6), onCircle(to, 0.6)];
    return `M${a[0]} ${a[1]}A0.6 0.6 0 0 ${between > 0 ? 1 : 0} ${b[0]} ${b[1]}`;
  });

  /** The query has to stay where there is still a character that far back. */
  const keepBoth = (): void => {
    at = Math.max(at, back);
  };
  const share = $derived(50 * clamp(score / 3, -1, 1));
</script>

<div class="widget">
  <p class="try">Slide both along the text. Does the score move? Then find the distance that scores highest.</p>

  <div class="strip" aria-hidden="true">
    {#each { length: POSITIONS } as _, i (i)}
      <span class={['cell', { q: i === at }]}>{#if i === at}<Tex math="q" />{/if}</span>
      <span class={['cell', { k: i === keyAt }]}>{#if i === keyAt}<Tex math="k" />{/if}</span>
      <span class="number">{i}</span>
    {/each}
  </div>

  <div class="both">
    <div class="stage">
      <Mafs width={340} height={340} viewBox={{ x: [-2.5, 2.5], y: [-2.5, 2.5] }} label="The query and the key as arrows, each turned by its position">
        <Circle center={[0, 0]} radius={2} color="var(--ink-sea)" opacity={0.25} weight={1} />
        <Circle center={[0, 0]} radius={1.5} color="var(--ink-red)" opacity={0.25} weight={1} />
        <path d={corner} class="corner" />
        <Vector tail={[0, 0]} tip={k} color="var(--ink-red)" weight={3} />
        <Vector tail={[0, 0]} tip={q} color="var(--ink-sea)" weight={3} />
        <Text x={beyond(q)[0]} y={beyond(q)[1]} latex="q" color="var(--ink-sea-text)" size={18} />
        <Text x={beyond(k)[0]} y={beyond(k)[1]} latex="k" color="var(--ink-red-text)" size={18} />
      </Mafs>
    </div>

    <div class="side">
      <label>
        <span>Slide both along</span>
        <input type="range" min={back} max={POSITIONS - 1} bind:value={at} aria-valuetext="query at position {at}, key at position {keyAt}" />
      </label>
      <label>
        <span>How far back the key is <b>{back}</b></span>
        <input type="range" min="0" max="5" bind:value={back} oninput={keepBoth} />
      </label>
      <ul>
        <li class="sea"><Tex math="q" /> turned {at} × {DEGREES}° = <b>{at * DEGREES}°</b></li>
        <li class="red"><Tex math="k" /> turned {keyAt} × {DEGREES}° = <b>{keyAt * DEGREES}°</b></li>
      </ul>
      <p class="score" role="status">Score <strong>{fmt(score, 2)}</strong></p>
      <div class="meter" aria-hidden="true"><i style:left="{50 + Math.min(0, share)}%" style:width="{Math.abs(share)}%"></i></div>
    </div>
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

  .strip { display: grid; grid-template-rows: 2rem 2rem auto; grid-template-columns: repeat(12, minmax(0, 1fr)); grid-auto-flow: column; gap: 3px; }
  .cell { display: grid; place-items: center; border-radius: var(--radius-sm); background: var(--site-surface); }
  .cell.q { background: var(--ink-sea-text); color: var(--on-ink); }
  .cell.k { background: var(--ink-red-text); color: var(--on-ink); }
  .number { color: var(--site-fg-muted); font-size: 0.8125rem; text-align: center; font-variant-numeric: tabular-nums; }

  .both { display: grid; gap: 0.9rem 1.5rem; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { display: block; width: 100%; max-width: 21rem; height: auto; margin: 0 auto; }
  .corner { fill: none; stroke: var(--site-fg); stroke-width: 2; vector-effect: non-scaling-stroke; }

  .side { display: grid; align-content: center; gap: 0.75rem; }
  label { display: grid; gap: 0.25rem; font-weight: 600; }
  label b { margin-left: 0.4rem; }
  b, strong { font-variant-numeric: tabular-nums; }
  input { width: 100%; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { margin: 0; line-height: 1.7; }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }
  .score { display: flex; align-items: baseline; gap: 0.6rem; font-weight: 600; }
  strong { color: var(--ink-teal-text); font-size: 1.6rem; line-height: 1.2; }
  .meter { position: relative; height: 12px; border-radius: var(--radius-pill); background: color-mix(in srgb, var(--site-fg) 10%, transparent); }
  /* Where zero is. */
  .meter::after { content: ''; position: absolute; inset: -4px auto -4px calc(50% - 1px); width: 2px; background: var(--site-fg-muted); }
  .meter i { position: absolute; inset-block: 0; background: var(--ink-teal); }

  @media (min-width: 640px) {
    .both { grid-template-columns: 21rem minmax(0, 1fr); }
  }
</style>
