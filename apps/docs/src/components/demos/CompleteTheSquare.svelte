<script lang="ts">
  /**
   * x² + 8x is a square with a strip beside it. Cut the strip in half, put one
   * half on top, and all that's missing is a corner. The learner finds out how
   * big it has to be, and that number is what "completing the square" adds.
   */
  import { Mafs, MovablePoint, Polygon, Tex, Text, type Constraint, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { keepFocus } from './keep-focus';

  /** How long x is drawn. The picture works for any x, so it's never put into words. */
  const X = 6;
  /** Half of the 8 in x² + 8x. */
  const HALF = 4;
  /** The corner tile starts out too small, and it can get too big. */
  const [LEAST, MOST] = [2, 5];

  let widget: HTMLDivElement;
  let stage: HTMLDivElement;
  let step = $state<'strip' | 'cut' | 'moved'>('strip');
  /** The side of the corner tile. */
  let n = $state(LEAST);
  const isFull = $derived(step === 'moved' && n === HALF);

  const box = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  /** Along the diagonal, so the corner stays a square. */
  const diagonal: Constraint = ([x, y]) => {
    const side = Math.min(MOST, Math.max(LEAST, Math.round((x + y) / 2 - X)));
    return [X + side, X + side];
  };

  let celebrated = false;
  $effect(() => {
    if (!isFull || celebrated) return;
    celebrated = true;
    celebrateCorrect(stage);
  });

  function goOn() {
    void keepFocus(widget, '[role="slider"]');
    step = step === 'strip' ? 'cut' : 'moved';
  }
  function startOver() {
    void keepFocus(widget, '.button');
    step = 'strip';
    n = LEAST;
  }
</script>

<div class="widget" bind:this={widget}>
  <p class="try">Cut the strip in half, put one half on each side, and fill the corner.</p>

  <div class="body">
    <div class="stage" bind:this={stage}>
      <Mafs width={320} height={270} viewBox={{ x: [-1.2, 14.8], y: [-1.3, 12.2] }} label="A square with side x and a strip beside it">
        <Polygon points={box(0, 0, X, X)} color="var(--site-fg-muted)" weight={1.5} fillColor="var(--site-fg-muted)" fillOpacity={0.12} />
        <Text x={X / 2} y={X / 2} latex="x^2" size={18} />
        <Text x={X / 2} y={-0.65} latex="x" size={16} />
        <Text x={-0.6} y={X / 2} latex="x" size={16} />

        {#if step === 'strip'}
          <Polygon points={box(X, 0, X + 2 * HALF, X)} color="var(--ink-sea)" weight={1.5} fillColor="var(--ink-sea)" fillOpacity={0.4} />
          <Text x={X + HALF} y={X / 2} latex="8x" size={18} />
          <Text x={X + HALF} y={-0.65} latex="8" size={16} />
        {:else}
          <Polygon points={box(X, 0, X + HALF, X)} color="var(--ink-sea)" weight={1.5} fillColor="var(--ink-sea)" fillOpacity={0.4} />
          <Text x={X + HALF / 2} y={X / 2} latex="4x" size={18} />
          <Text x={X + HALF / 2} y={-0.65} latex="4" size={16} />
          <g class={['half', { moved: step === 'moved' }]} style:--left="{-X / 2 - 1.5 * HALF}px" style:--up="{X / 2 + HALF / 2}px">
            <Polygon points={box(X + HALF, 0, X + 2 * HALF, X)} color="var(--ink-red)" weight={1.5} fillColor="var(--ink-red)" fillOpacity={0.4} />
          </g>
          {#if step === 'cut'}
            <Text x={X + 1.5 * HALF} y={X / 2} latex="4x" size={18} />
            <Text x={X + 1.5 * HALF} y={-0.65} latex="4" size={16} />
          {:else}
            <Text x={X / 2} y={X + HALF / 2} latex="4x" size={18} />
            <Text x={-0.6} y={X + HALF / 2} latex="4" size={16} />
            <Polygon points={box(X, X, X + n, X + n)} color="var(--ink-sun)" weight={1.5} fillColor="var(--ink-sun)" fillOpacity={0.4} />
            <Text x={X + n / 2} y={X + n / 2} latex={String(n * n)} size={16} />
            <!-- With a step of 1.2, every arrow key gets to the next whole number. -->
            <MovablePoint bind:x={() => X + n, (x) => (n = x - X)} y={X + n} color="var(--ink-orange)" step={1.2} constrain={diagonal} label="Side of the corner" says={`${n} by ${n}`} />
          {/if}
        {/if}
      </Mafs>
    </div>

    <div class="numbers">
      <p class="equation">
        <Tex math={step === 'strip' ? 'x^2 + 8x' : step === 'cut' ? 'x^2 + 4x + 4x' : `x^2 + 8x + ${n * n}`} />
        {#if isFull}<Tex math="= (x + 4)^2" />{/if}
      </p>
      <p role="status">
        {#if step === 'strip'}
          A square, and a strip that's 8 wide and <Tex math="x" /> tall.
        {:else if step === 'cut'}
          Two strips now, each 4 wide. Nothing was added and nothing went away.
        {:else if n < HALF}
          Only the corner is missing. {n} by {n} is too small, so drag it bigger.
        {:else if isFull}
          4 by 4 fits. Add 16, and the whole thing is a square with side <span class="one-piece"><Tex math="x + 4" />.</span>
        {:else}
          {n} by {n} sticks out. That's too much.
        {/if}
      </p>
      <div class="buttons">
        {#if step !== 'moved'}
          <button type="button" class="button plain" onclick={goOn}>{step === 'strip' ? 'Cut the strip in half' : 'Put one half on top'}</button>
        {/if}
        {#if step !== 'strip'}
          <button type="button" class="button quiet" onclick={startOver}>Start over</button>
        {/if}
      </div>
    </div>
  </div>
</div>

<style>
  .widget {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    container-type: inline-size;
    background: var(--demo-card);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    padding: clamp(0.9rem, 2vw, 1.25rem);
    box-shadow: var(--shadow-card);
  }
  p {
    margin: 0;
  }
  .try {
    font-weight: 600;
    line-height: 1.5;
  }
  .body {
    display: grid;
    align-items: center;
    gap: 0.85rem 1.25rem;
  }
  @media (min-width: 720px) {
    .body {
      grid-template-columns: minmax(0, 1fr) 16.5rem;
    }
  }
  .stage {
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
    overflow: hidden;
    user-select: none;
    -webkit-user-select: none;
  }
  .stage :global(svg) {
    display: block;
    width: 100%;
    height: auto;
  }
  /* A quarter turn around its own middle, and over to the top of the square. */
  .half {
    transform-box: fill-box;
    transform-origin: center;
    transition: transform var(--motion-slow) var(--ease-out);
  }
  .half.moved {
    transform: translate(var(--left), var(--up)) rotate(90deg);
  }
  @media (prefers-reduced-motion: reduce) {
    .half {
      transition: none;
    }
  }

  .numbers {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .equation {
    font-size: 1.15rem;
  }
  /* Room for the longest message. */
  p[role='status'] {
    min-height: 5.1em;
  }
  @container (min-width: 18rem) and (max-width: 30rem) {
    p[role='status'] {
      min-height: 3.4em;
    }
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1.25rem;
    min-height: 3.25rem;
  }
  /* The two of them don't fit next to each other here. */
  @container (max-width: 17rem) {
    .buttons {
      align-content: flex-start;
      min-height: 6.3rem;
    }
  }
</style>
