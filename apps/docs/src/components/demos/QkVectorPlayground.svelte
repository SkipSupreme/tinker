<script lang="ts">
  /**
   * One query, two keys, and a number behind each key.
   *   hard  the key that scores higher wins, and the answer jumps
   *   soft  every key gets a share, and the answer slides
   */
  import { Coordinates, Mafs, MovablePoint, Polygon, Tex, Text, Vector, type Constraint, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { clamp, fmt, fmtRow, labelSpot, tenths, type Segment } from './row-vectors';
  import { softmax } from './surprise';

  const { show = 'soft' }: { show?: 'hard' | 'soft' } = $props();
  const uid = $props.id();

  const KEYS: Vec2[] = [[1, 0.5], [-0.5, 1]];
  const VALUES = [10, 20];
  const INKS = ['sea', 'red'];

  /** The chart, from its middle to its edges. */
  const [WIDE, HIGH] = [3.7, 1.9];
  /** The edges and what lies past them, which are no place for a name. */
  const FRAME = [WIDE, WIDE + 0.25, -WIDE, -WIDE - 0.25].map((x): Segment => [[x, -9], [x, 9]])
    .concat([HIGH, HIGH + 0.25, -HIGH, -HIGH - 0.25].map((y): Segment => [[-9, y], [9, y]]));

  let width = $state(680);
  let qx = $state(1.5);
  let qy = $state(1);
  const inside: Constraint = ([x, y]) => [clamp(tenths(x), -3.5, 3.5), clamp(tenths(y), -1.6, 1.6)];

  const q = $derived<Vec2>([qx, qy]);
  /** In tenths, so rounding only takes off floating-point dust and a tie is a tie. */
  const scores = $derived(KEYS.map((k) => Number((q[0] * k[0] + q[1] * k[1]).toFixed(2))));
  const isTie = $derived(scores[0] === scores[1]);
  /** Python's max takes the first of two that are equal, so this does too. */
  const winner = $derived(scores[1] > scores[0] ? 1 : 0);
  const shares = $derived(show === 'hard' ? KEYS.map((_, i) => (i === winner ? 1 : 0)) : softmax(scores));
  const answer = $derived(shares[0] * VALUES[0] + shares[1] * VALUES[1]);

  const lines = $derived<Segment[]>([[[0, 0], q], ...KEYS.map((k): Segment => [[0, 0], k])]);
  /** 26 px from the handle on a phone, where a chart unit is small, and a bit more where there's room. */
  const qName = $derived(labelSpot(q, [...lines, ...FRAME], { reach: Math.max(0.42, (26 * 2 * WIDE) / width) }));
  const keyNames = $derived(KEYS.map((k) => labelSpot(k, [...lines, [qName, qName], [q, q]], { reach: 0.35 })));

  // The keys are equally long and at a right angle, so the edge between them runs along their sum.
  const GAP = Math.hypot(KEYS[1][0] - KEYS[0][0], KEYS[1][1] - KEYS[0][1]);
  const ACROSS: Vec2 = [(KEYS[1][0] - KEYS[0][0]) / GAP, (KEYS[1][1] - KEYS[0][1]) / GAP];
  const EDGE: Vec2 = [ACROSS[1], -ACROSS[0]];
  const spot = (along: number, across: number): Vec2 => [along * EDGE[0] + across * ACROSS[0], along * EDGE[1] + across * ACROSS[1]];
  const half = (side: 1 | -1): Vec2[] => [spot(-9, 0), spot(9, 0), spot(9, 9 * side), spot(-9, 9 * side)];

  const TINT = 0.2;
  const REACH = 3;
  /** How far one side is ahead, all the way across. Nobody is at the edge, so there is no color there. */
  const STOPS = Array.from({ length: 25 }, (_, i) => {
    const across = REACH * (i / 12 - 1);
    const lead = Math.abs(Math.tanh((GAP * across) / 2));
    return { at: i / 24, ink: across < 0 ? 'sea' : 'red', opacity: TINT * lead };
  });

  const GOALS = [
    { says: 'exactly 15', met: () => isTie },
    { says: '19.5 or more', met: () => answer >= 19.5 },
  ];
  let done = $state([false, false]);
  let stage: HTMLDivElement;
  $effect(() => {
    if (show !== 'soft') return;
    const at = GOALS.findIndex((goal, i) => !done[i] && goal.met());
    if (at === -1) return;
    done[at] = true;
    celebrateCorrect(stage);
  });
</script>

<div class="widget">
  <p class="try">
    {#if show === 'hard'}
      Swing the orange query around and watch the answer. Can you get 15?
    {:else}
      Swing the query again. Make the answer exactly 15, then push it past 19.5.
    {/if}
  </p>

  <div class="stage" bind:this={stage} bind:clientWidth={width}>
    <Mafs width={740} height={380} viewBox={{ x: [-WIDE, WIDE], y: [-HIGH, HIGH] }} label="A query and two keys, as arrows from the same point">
      {#if show === 'hard'}
        <Polygon points={half(-1)} color="none" fillColor="var(--ink-sea)" fillOpacity={0.12} svg={{ 'pointer-events': 'none' }} />
        <Polygon points={half(1)} color="none" fillColor="var(--ink-red)" fillOpacity={0.12} svg={{ 'pointer-events': 'none' }} />
      {:else}
        <defs>
          <linearGradient id="{uid}-tint" gradientUnits="userSpaceOnUse" x1={-REACH * ACROSS[0]} y1={-REACH * ACROSS[1]} x2={REACH * ACROSS[0]} y2={REACH * ACROSS[1]}>
            {#each STOPS as { at, ink, opacity } (at)}<stop offset={at} stop-color="var(--ink-{ink})" stop-opacity={opacity} />{/each}
          </linearGradient>
        </defs>
        <rect x={-WIDE} y={-HIGH} width={2 * WIDE} height={2 * HIGH} fill="url(#{uid}-tint)" pointer-events="none" />
      {/if}
      <Coordinates.Cartesian />
      {#each KEYS as key, i (i)}
        <Vector tail={[0, 0]} tip={key} color="var(--ink-{INKS[i]})" weight={3} />
        <Text x={keyNames[i][0]} y={keyNames[i][1]} latex={`k_${i + 1}`} color="var(--ink-{INKS[i]}-text)" size={18} />
      {/each}
      <Vector tail={[0, 0]} tip={q} color="var(--ink-orange)" weight={3} />
      <MovablePoint bind:x={qx} bind:y={qy} constrain={inside} color="var(--ink-orange)" label="Tip of the query" />
      <Text x={qName[0]} y={qName[1]} latex="q" color="var(--ink-orange-text)" size={18} />
    </Mafs>
  </div>

  <div class="line" aria-hidden="true">
    <span class="sea">{VALUES[0]}</span>
    <div class="track">
      {#if show === 'soft'}<i class="tick" style:left="50%"></i><i class="tick" style:left="95%"></i>{/if}
      <i class="dot" style:left="{100 * shares[1]}%"><b>{fmt(answer, show === 'soft' ? 2 : 0)}</b></i>
    </div>
    <span class="red">{VALUES[1]}</span>
  </div>

  <table class={show}>
    <thead>
      <tr>
        <th scope="col"><span class="orange"><Tex math="q" /></span> <span class="numbers">{fmtRow(q)}</span></th>
        <th scope="col">score</th>
        {#if show === 'soft'}<th scope="col"><Tex math={'e^{\\text{score}}'} /></th><th scope="col">share</th>{/if}
        <th scope="col">value</th>
      </tr>
    </thead>
    <tbody>
      {#each KEYS as key, i (i)}
        <tr class={{ wins: show === 'hard' && i === winner }}>
          <th scope="row"><span class={INKS[i]}><Tex math={`k_${i + 1}`} /></span> <span class="numbers">{fmtRow(key)}</span></th>
          <td>{fmt(scores[i], 2)}</td>
          {#if show === 'soft'}<td>{Math.exp(scores[i]).toFixed(2)}</td><td>{shares[i].toFixed(3)}</td>{/if}
          <td>{VALUES[i]}</td>
        </tr>
      {/each}
    </tbody>
  </table>

  <p class="answer" role="status">
    {#if show === 'hard'}
      {#if isTie}A tie, and the first key takes it.{:else}<span class={INKS[winner]}><Tex math={`k_${winner + 1}`} /></span> scores higher.{/if}
      The answer is <strong>{answer}</strong>
    {:else}
      <span>{shares[0].toFixed(3)} × {VALUES[0]} + {shares[1].toFixed(3)} × {VALUES[1]} =</span> <strong>{answer.toFixed(2)}</strong>
    {/if}
  </p>

  {#if show === 'soft'}
    <ul class="goals">
      {#each GOALS as goal, i (goal.says)}
        <li class={{ met: done[i] }}><span class="check" aria-hidden="true">{done[i] ? '✓' : ''}</span>{goal.says}<span class="sr-only">{done[i] ? ', done' : ', not yet'}</span></li>
      {/each}
    </ul>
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
  }
  .widget > * { min-width: 0; }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }

  .line {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: end;
    gap: 1rem;
    font-weight: 600;
    line-height: 1.5;
    font-variant-numeric: tabular-nums;
  }
  .track {
    position: relative;
    height: 4px;
    margin: 2.1rem 0 calc(0.75em - 2px);
    border-radius: 2px;
    background: color-mix(in srgb, var(--site-fg) 16%, transparent);
  }
  .tick {
    position: absolute;
    top: -5px;
    width: 2px;
    height: 14px;
    margin-left: -1px;
    background: var(--site-fg-muted);
  }
  .dot {
    position: absolute;
    top: -7px;
    width: 18px;
    height: 18px;
    margin-left: -9px;
    border: 2px solid var(--demo-card);
    border-radius: 50%;
    background: var(--ink-teal);
  }
  .dot b {
    position: absolute;
    bottom: 100%;
    left: 50%;
    translate: -50%;
    color: var(--ink-teal-text);
    font-style: normal;
    font-weight: 700;
    line-height: 1.5;
  }

  table { display: table; width: 100%; margin: 0; border-collapse: collapse; }
  th, td { padding: 0.3rem 0.5rem; border: 0; text-align: right; font-weight: 400; font-variant-numeric: tabular-nums; }
  thead th { color: var(--site-fg-muted); }
  th { white-space: nowrap; }
  /* Where there's no room beside the name, the numbers go under it. */
  th:first-child { padding-left: 0; text-align: left; white-space: normal; }
  th > span:first-child { margin-right: 0.35rem; }
  td:last-child, th:last-child { padding-right: 0; }
  .numbers { color: var(--site-fg); font-family: var(--font-mono); font-size: 0.9375rem; white-space: nowrap; }
  tbody tr { border-top: 1px solid var(--demo-card-border); }
  .wins td { font-weight: 700; }
  .orange { color: var(--ink-orange-text); }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }

  .answer { text-align: right; }
  .answer span { white-space: nowrap; font-variant-numeric: tabular-nums; }
  strong { color: var(--ink-teal-text); font-size: 1.5rem; line-height: 1.2; font-variant-numeric: tabular-nums; }

  .goals {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .goals li { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  .check {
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
  .met .check { border-color: var(--ok-text); }

  @media (max-width: 480px) {
    /* Five columns don't fit on a phone, so a key has its list on one line and its four numbers below. */
    .soft, .soft thead, .soft tbody { display: block; }
    .soft tr { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); padding: 0.4rem 0; }
    .soft th, .soft td { padding: 0; }
    .soft th:first-child { grid-column: 1 / -1; }
  }
</style>
