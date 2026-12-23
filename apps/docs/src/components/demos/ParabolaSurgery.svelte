<script lang="ts">
  /**
   * One parabola, y = a(x - h)² + k, held three ways.
   *   forms         drag the turning point and the steepness, read three equations for one curve
   *   roots         drag the two crossings, and find their sum and product in the equation
   *   discriminant  lift the curve off the axis and watch b² - 4ac change sign
   */
  import { clamp, Coordinates, Line, Mafs, MovablePoint, Plot, Point, Tex, type Constraint, type Vec2 } from 'svelte-mafs';
  import { untrack } from 'svelte';
  import { plain, sum, term, tidy, wholeGrid } from './algebra';

  type Mode = 'forms' | 'roots' | 'discriminant';
  const { mode = 'forms' }: { mode?: Mode } = $props();

  const view: { x: Vec2; y: Vec2 } = $derived({ x: [-6, 6], y: mode === 'roots' ? [-7, 3] : [-5, 5] });

  // --- forms and discriminant
  let turn = $state<Vec2>(untrack(() => (mode === 'discriminant' ? [3, -4] : [1, -2])));
  let steepness = $state(0.5);
  const a = $derived(mode === 'forms' ? steepness : 1);
  const [h, k] = $derived(turn);
  const b = $derived(-2 * a * h);
  const c = $derived(a * h * h + k);
  /** What is under the root in the quadratic formula. */
  const under = $derived(b * b - 4 * a * c);
  /** How far each crossing is from the middle. */
  const reach = $derived(under < 0 ? NaN : Math.sqrt(under) / Math.abs(2 * a));
  const crossings = $derived(under < 0 ? [] : under === 0 ? [h] : [h - reach, h + reach]);
  const exact = $derived(crossings.every((r) => Number(tidy(r)) === r));

  /** Stops where the steepness handle, one step to the right, would leave the chart. */
  const onGrid: Constraint = ([x, y]) => [
    clamp(Math.round(x), -4, 4),
    clamp(Math.round(y * 2) / 2, -4 - Math.min(a, 0), 4 - Math.max(a, 0)),
  ];
  const steepen: Constraint = ([, y]) => {
    const wanted = clamp(y, -4.5, 4.5) - k;
    const next = Math.round(wanted * 4) / 4;
    // Never 0, which would be a flat line. An arrow key lands on 0 exactly, and
    // then the next stop is on the other side.
    const side = Math.sign(wanted) || -Math.sign(a);
    return [h + 1, k + (next === 0 ? side / 4 : clamp(next, -3, 3))];
  };

  const factor = (r: number) => (r === 0 ? 'x' : `(${sum('x', tidy(-r))})`);
  /** One factor for each crossing. An x on its own goes in front. If the line has to break, it breaks between the two and not inside a bracket. */
  const factors = (rs: number[]) => rs.map(factor).sort((p, q) => Number(q === 'x') - Number(p === 'x')).map((f) => `{${f}}`).join('\\allowbreak ');
  const square = $derived(term(tidy(a), `${factor(h)}^2`));
  const factored = $derived(crossings.length === 1 ? square : term(tidy(a), factors(crossings)));
  const standard = $derived(sum(term(tidy(a), 'x^2'), term(tidy(b), 'x'), tidy(c)));

  // --- roots
  let left = $state(1);
  let right = $state(3);
  const onAxis: Constraint = ([x]) => [clamp(Math.round(x), -5, 5), 0];
  const total = $derived(left + right);
  const product = $derived(left * right);
  /** A piece from the middle of a sum. A 0 stays in, because here you're looking for it. */
  const later = (n: number, letter = '') => `{} ${n < 0 ? '-' : '+'} ${letter && Math.abs(n) === 1 ? '' : Math.abs(n)}${letter}`;
  const inBrackets = (n: number) => (n < 0 ? `(${n})` : String(n));

  /** What the equations say, for someone who listens. */
  const heard = $derived.by(() => {
    if (mode === 'roots') return `The sum is ${plain(total)} and the product is ${plain(product)}.`;
    const where = crossings.length === 0 ? "It doesn't cross the x axis" : crossings.length === 1 ? `It touches the x axis at ${plain(h)}` : `It crosses the x axis at ${crossings.map(plain).join(' and ')}`;
    return `The curve is ${a > 0 ? 'lowest' : 'highest'} at ${plain(h)}, ${plain(k)}. ${where}, and the y axis at ${plain(c)}.`;
  });
</script>

<div class="widget">
  <p class="try">
    {#if mode === 'forms'}
      Drag the turning point, then the point beside it. What moves in each equation?
    {:else if mode === 'roots'}
      Drag the two crossings. Where do their sum and their product show up?
    {:else}
      Lift the curve until it lets go of the <Tex math="x" /> axis. Watch <span class="one-piece"><Tex math="b^2 - 4ac" />.</span>
    {/if}
  </p>

  <div class="body">
    <div class="stage">
      <Mafs width={312} height={260} viewBox={view} label="Chart of a parabola">
        {#each wholeGrid(view) as line}
          <Line.Segment {...line} color="var(--mafs-grid-color)" weight={1} />
        {/each}
        {#if mode === 'roots'}
          <Plot.OfX y={(x) => (x - left) * (x - right)} color="var(--ink-sea)" weight={2.5} />
          <Coordinates.Cartesian grid={false} />
          <MovablePoint bind:x={left} y={0} color="var(--ink-orange)" step={1} constrain={onAxis} label="First crossing" says={plain(left)} />
          <MovablePoint bind:x={right} y={0} color="var(--ink-orange)" step={1} constrain={onAxis} label="Second crossing" says={plain(right)} />
        {:else}
          <Plot.OfX y={(x) => a * (x - h) ** 2 + k} color="var(--ink-sea)" weight={2.5} />
          <Coordinates.Cartesian grid={false} />
          {#if mode === 'forms'}
            <Line.Segment point1={[h, k]} point2={[h + 1, k]} color="var(--site-fg-muted)" weight={1.5} />
            <Line.Segment point1={[h + 1, k]} point2={[h + 1, k + a]} color="var(--site-fg-muted)" weight={1.5} />
            <Point x={0} y={c} color="var(--ink-red)" />
          {:else}
            <Line.Segment point1={[h, view.y[0]]} point2={[h, view.y[1]]} color="var(--site-fg-muted)" weight={1.5} svg={{ 'stroke-dasharray': '5 5' }} />
            {#if crossings.length === 2}
              <Line.Segment point1={[crossings[0], 0]} point2={[crossings[1], 0]} color="var(--ink-teal)" weight={4} />
            {/if}
          {/if}
          {#each crossings as r}
            <Point x={r} y={0} color="var(--ink-teal)" />
          {/each}
          <!-- With a step of 0.6, every arrow key gets to the next spot on both grids. -->
          <MovablePoint bind:x={turn[0]} bind:y={turn[1]} color="var(--ink-orange)" step={0.6} constrain={onGrid} label="Turning point" />
          {#if mode === 'forms'}
            <MovablePoint
              x={h + 1}
              bind:y={() => k + a, (y) => (steepness = y - k)}
              color="var(--ink-orange)"
              step={0.25}
              constrain={steepen}
              label="Steepness"
              says={plain(a)}
            />
          {/if}
        {/if}
      </Mafs>
    </div>

    <div class="side">
      {#if mode !== 'discriminant'}<p class="sr-only" role="status">{heard}</p>{/if}
      {#if mode === 'forms'}
        <div class="form orange">
          <Tex math={`y = ${sum(square, tidy(k))}`} />
          <span>
            {a > 0 ? 'lowest' : 'highest'} at ({plain(h)}, {plain(k)}), and one step right of that it's {tidy(Math.abs(a))} {a > 0 ? 'higher' : 'lower'}
          </span>
        </div>
        <div class="form teal">
          {#if crossings.length}
            <Tex math={`y ${exact ? '=' : '\\approx'} ${factored}`} />
            <span>
              {#if crossings.length === 1}touches the <Tex math="x" /> axis at {plain(h)}{:else}crosses the <Tex math="x" /> axis {exact ? 'at' : 'near'} {plain(crossings[0])} and {plain(crossings[1])}{/if}
            </span>
          {:else}
            <b>no factors</b>
            <span>it never crosses the <Tex math="x" /> axis</span>
          {/if}
        </div>
        <div class="form red">
          <Tex math={`y = ${standard}`} />
          <span>meets the <Tex math="y" /> axis at {plain(c)}</span>
        </div>
      {:else if mode === 'roots'}
        <p><Tex math={`y = ${left === right ? `${factor(left)}^2` : factors([left, right])}`} /></p>
        <p>
          <Tex math="y = x^2" />
          <span class="total"><Tex math={later(-total, 'x')} /></span>
          <span class="product"><Tex math={later(product)} /></span>
        </p>
        <dl>
          <dt>sum</dt>
          <dd class="total"><Tex math={`${left} + ${inBrackets(right)} = ${total}`} /></dd>
          <dt>product</dt>
          <dd class="product"><Tex math={`${left} \\times ${inBrackets(right)} = ${product}`} /></dd>
        </dl>
      {:else}
        <p><Tex math={`y = ${standard}`} /></p>
        <dl>
          <dt><Tex math="b^2 - 4ac" /></dt>
          <dd>
            <Tex math={`${b < 0 ? `(${tidy(b)})` : tidy(b)}^2 - 4(1)(${tidy(c)})`} />
            <span class={['result', { none: under < 0 }]}><Tex math={`= ${tidy(under)}`} /></span>
          </dd>
        </dl>
        <p class="verdict" role="status">
          {#if under > 0}
            More than 0, so there are two crossings, each <Tex math={`\\tfrac{\\sqrt{${tidy(under)}}}{2} ${Number(tidy(reach)) === reach ? '=' : '\\approx'} ${tidy(reach)}`} /> from the middle.
          {:else if under === 0}
            Exactly 0, so both crossings are at the middle. The curve touches the axis once.
          {:else}
            Less than 0. Nothing squares to {plain(under)}, so there's no crossing to find.
          {/if}
        </p>
      {/if}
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
  .widget p {
    margin: 0;
  }
  .try {
    font-weight: 600;
    line-height: 1.5;
  }
  .body {
    display: grid;
    align-items: center;
    gap: 1rem 1.25rem;
  }
  @media (min-width: 720px) {
    .body {
      grid-template-columns: minmax(0, 1fr) 18rem;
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
  .side {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
    font-size: 1.1rem;
  }

  /* Each equation gets the color of the point it tells you about. */
  .form {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    min-height: 3.4rem;
    padding-left: min(0.85rem, 5.5cqw);
    border-left: 4px solid var(--ink);
  }
  /* Never two lines, or the equations under it jump while you drag. */
  .form > :global(.mafs-tex) {
    font-size: min(1.1rem, 6.6cqw);
  }
  /* But that's too small for someone who has made their text a lot bigger. */
  @container (max-width: 12rem) {
    .form > :global(.mafs-tex) {
      font-size: 9.5cqw;
    }
  }
  .form span {
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--words);
  }
  /* The crossings take one line or two, and what's under them stays where it is. */
  .teal span {
    min-height: 3.4em;
  }
  .orange {
    --ink: var(--ink-orange);
    --words: var(--ink-orange-text);
  }
  .teal {
    --ink: var(--ink-teal);
    --words: var(--ink-teal-text);
  }
  .red {
    --ink: var(--ink-red);
    --words: var(--ink-red-text);
  }

  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    align-items: baseline;
    gap: 0.4rem 1rem;
    margin: 0;
  }
  /* Only when someone has made their text a lot bigger. */
  @container (max-width: 15rem) {
    dl {
      grid-template-columns: 1fr;
    }
  }
  dt {
    font-size: 0.95rem;
    color: var(--site-fg-muted);
  }
  dd {
    margin: 0;
  }
  .total {
    color: var(--ink-red-text);
  }
  .product {
    color: var(--ink-teal-text);
  }
  .result {
    display: block;
    margin-top: 0.4rem;
    color: var(--ink-teal-text);
  }
  .result.none {
    color: var(--ink-red-text);
  }
  .verdict {
    min-height: 5.1em;
    font-size: 1rem;
  }
</style>
