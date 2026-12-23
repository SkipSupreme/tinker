<script lang="ts">
  /**
   * An equation as a set of scales: a·x + b on the left, plain weights on the
   * right. Take weight off one side alone and it tips.
   */
  import { cubicOut } from 'svelte/easing';
  import { prefersReducedMotion, Tween } from 'svelte/motion';
  import { Tex } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { keepFocus } from './keep-focus';

  interface Props {
    /** How many boxes. */
    a?: number;
    /** What each box really weighs. The learner is here to find out. */
    x?: number;
    /** Loose weights beside the boxes. */
    b?: number;
  }
  let { a = 3, x = 4, b = 7 }: Props = $props();

  let offLeft = $state(0);
  let offRight = $state(0);
  let shared = $state(false);
  let widget: HTMLDivElement;
  let stage: HTMLDivElement;

  const boxes = $derived(shared ? 1 : a);
  const left = $derived(shared ? 0 : b - offLeft);
  const right = $derived(shared ? x : a * x + b - offRight);
  /** How much heavier the left side is. */
  const heavier = $derived(boxes * x + left - right);
  const alone = $derived(left === 0 && heavier === 0 && !shared);

  // The beam leans up to 9 degrees.
  const lean = new Tween(0, { duration: 420, easing: cubicOut });
  $effect(() => {
    lean.set(Math.max(-9, Math.min(9, -3 * heavier)), prefersReducedMotion.current ? { duration: 0 } : {});
  });

  function share() {
    void keepFocus(widget, '.button');
    shared = true;
    celebrateCorrect(stage);
  }
  function startOver() {
    offLeft = offRight = 0;
    shared = false;
  }

  const boxesTex = $derived(boxes === 1 ? 'x' : `${boxes}x`);
  const equation = $derived(
    `${boxesTex}${left > 0 ? ` + ${left}` : ''} ${heavier === 0 ? '=' : heavier > 0 ? '>' : '<'} ${right}`,
  );
  const weights = (n: number) => (n === 1 ? '1 weight' : `${n} weights`);
  const described = $derived(
    `Scales with ${boxes === 1 ? '1 box' : `${boxes} boxes`} and ${weights(left)} on the left, ${weights(right)} on the right`,
  );

  // Drawing, in the svg's own units.
  const W = 340;
  const BEAM_Y = 26;
  const ARM = 88;
  const PAN_DROP = 104;
  const PAN = 146;
  const BOX = 27;
  const UNIT = 12;
  const GAP = 2;
  const drop = $derived(ARM * Math.sin((lean.current * Math.PI) / 180));
  const sides = $derived([
    { at: W / 2 - ARM, y: BEAM_Y - drop, boxes, units: left },
    { at: W / 2 + ARM, y: BEAM_Y + drop, boxes: 0, units: right },
  ]);

  /** Boxes in a row, then the loose weights stacked beside them. */
  function pile(side: { boxes: number; units: number }) {
    const boxesWide = side.boxes * (BOX + GAP);
    const perRow = Math.min(side.units, side.boxes > 0 ? 4 : 9);
    const wide = boxesWide + perRow * (UNIT + GAP) - GAP;
    const from = -wide / 2;
    return {
      boxes: Array.from({ length: side.boxes }, (_, i) => from + i * (BOX + GAP)),
      units: Array.from({ length: side.units }, (_, i) => ({
        x: from + boxesWide + (i % perRow) * (UNIT + GAP),
        y: -(Math.floor(i / perRow) + 1) * (UNIT + GAP),
      })),
    };
  }
</script>

<div class="widget" bind:this={widget}>
  <p class="try">Take weights off until you can see what one <Tex math="x" /> box weighs.</p>

  <div class="stage" bind:this={stage}>
    <svg viewBox="0 0 {W} 206" role="img" aria-label={described}>
      <path class="stand" d="M{W / 2} {BEAM_Y} V188 M{W / 2 - 34} 190 H{W / 2 + 34}" />
      {#each sides as side, i (i)}
        {@const things = pile(side)}
        <g transform="translate({side.at} {side.y})">
          <path class="string" d="M0 0 L{-PAN / 2 + 4} {PAN_DROP} M0 0 L{PAN / 2 - 4} {PAN_DROP}" />
          <g transform="translate(0 {PAN_DROP})">
            {#each things.boxes as at, j (j)}
              <rect class="box" x={at} y={-BOX - GAP} width={BOX} height={BOX} rx="5" />
              <text x={at + BOX / 2} y={-BOX / 2 + 3}>x</text>
            {/each}
            {#each things.units as unit, j (j)}
              <rect class="unit" x={unit.x} y={unit.y} width={UNIT} height={UNIT} rx="2.5" />
            {/each}
            <rect class="pan" x={-PAN / 2} y="0" width={PAN} height="7" rx="3.5" />
          </g>
        </g>
      {/each}
      <path class="beam" d="M{sides[0].at} {sides[0].y} L{sides[1].at} {sides[1].y}" />
      <circle class="pivot" cx={W / 2} cy={BEAM_Y} r="7" />
    </svg>
    <p class="equation" aria-live="polite"><Tex math={equation} /></p>
  </div>

  {#if !shared}
    <label>
      <span>Taken off the left <strong aria-hidden="true">{offLeft}</strong></span>
      <input type="range" min="0" max={b} bind:value={offLeft} />
    </label>
    <label>
      <span>Taken off the right <strong aria-hidden="true">{offRight}</strong></span>
      <input type="range" min="0" max={b} bind:value={offRight} />
    </label>
  {/if}
  <p class="says" aria-live="polite">
    {#if shared}
      Each box weighs <strong>{x}</strong>.
    {:else if alone}
      Level, with nothing but boxes on the left.
    {:else if heavier === 0 && offLeft === 0}
      It's level, so the two sides weigh the same.
    {:else if heavier === 0}
      Level again, because you took the same off both sides.
    {:else}
      The {heavier > 0 ? 'left' : 'right'} is heavier now, so the two sides aren't equal.
    {/if}
  </p>
  <div class="buttons">
    {#if alone}
      <button type="button" class="button plain" onclick={share}>Split each side into {a} equal piles and keep one</button>
    {/if}
    <button type="button" class="button quiet" aria-disabled={!shared && offLeft === 0 && offRight === 0} onclick={startOver}>Start over</button>
  </div>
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
  .try { font-weight: 600; line-height: 1.5; }
  .stage {
    display: grid;
    justify-items: center;
    gap: 0.25rem;
    min-width: 0;
    padding: 1rem 0.5rem;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  svg {
    display: block;
    width: 100%;
    max-width: 460px;
    height: auto;
  }
  .stand,
  .beam {
    fill: none;
    stroke: var(--site-fg-muted);
    stroke-width: 5;
    stroke-linecap: round;
  }
  .string {
    fill: none;
    stroke: var(--site-fg-muted);
    stroke-width: 1;
  }
  .pan,
  .pivot { fill: var(--site-fg-muted); }
  .box { fill: var(--ink-sun); }
  .unit { fill: var(--ink-sea); }
  /* The x that formulas use. */
  text {
    fill: var(--mascot-ink);
    font: italic 20px KaTeX_Math, serif;
    text-anchor: middle;
  }
  .equation {
    font-size: 1.5rem;
    text-align: center;
  }
  label {
    display: grid;
    grid-template-columns: 13rem 1fr;
    align-items: center;
    gap: 0 1rem;
  }
  label strong { font-variant-numeric: tabular-nums; }
  .says { font-size: 1.125rem; }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem 1.25rem;
  }
  @media (max-width: 560px) {
    label { grid-template-columns: 1fr; }
  }
</style>
