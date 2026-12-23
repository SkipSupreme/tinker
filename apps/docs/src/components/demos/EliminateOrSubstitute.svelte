<script lang="ts">
  /**
   * Two equations, two lines.
   *   point     find the spot where both come true
   *   rail      the same hunt with the point stuck to the red line, which is substitution
   *   mix       add a multiple of red to blue: the new line swings around the crossing
   *   outcomes  the same slider on two pairs of lines that have no single crossing
   */
  import { clamp, Coordinates, Line, Mafs, MovablePoint, Point, Polygon, Tex, Text, type Constraint, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { plain, sum, term, tidy, wholeGrid } from './algebra';

  type Mode = 'point' | 'rail' | 'mix' | 'outcomes';
  const { mode = 'mix' }: { mode?: Mode } = $props();

  /** ax + by = c */
  type Equation = [a: number, b: number, c: number];
  const VIEW: { x: Vec2; y: Vec2 } = { x: [-2, 8], y: [-2, 5] };
  const CORNERS: Vec2[] = [[-2, -2], [8, -2], [8, 5], [-2, 5]];

  const blue: Equation = $derived(mode === 'outcomes' ? [2, 4, 16] : [1, 2, 8]);
  const reds: Equation[] = $derived(mode === 'outcomes' ? [[1, 2, 3], [1, 2, 8]] : [[1, -1, 2]]);
  let pick = $state(0);
  const red = $derived(reds[pick]);

  const write = ([a, b, c]: Equation) => `${sum(term(tidy(a), 'x'), term(tidy(b), 'y'))} = ${tidy(c)}`;
  /** The same in words, because a screen reader gets no name out of a formula. */
  const say = (e: Equation) => write(e).replace('+', 'plus').replace('-', 'minus').replace('=', 'equals');
  /** Two points on the line, starting from the one nearest the origin. */
  function through([a, b, c]: Equation): { point1: Vec2; point2: Vec2 } {
    const near = c / (a * a + b * b);
    return { point1: [a * near, b * near], point2: [a * near - b, b * near + a] };
  }

  // --- point and rail
  let stage: HTMLDivElement;
  let celebrated = false;
  let at = $state<Vec2>([1, 3]);
  let railX = $state(1);
  const spot: Vec2 = $derived(mode === 'rail' ? [railX, railX - 2] : [at[0], at[1]]);
  const left = ([a, b]: Equation) => a * spot[0] + b * spot[1];
  const fits = (e: Equation) => left(e) === e[2];
  const both = $derived(fits(blue) && fits(red));
  /** The left side of x + by = c with the point's numbers put in. */
  function filledIn(e: Equation): string {
    const y = tidy(spot[1]);
    const times = Math.abs(e[1]);
    return `${tidy(spot[0])} ${e[1] < 0 ? '-' : '+'} ${times === 1 && spot[1] >= 0 ? y : term(tidy(times), `(${y})`)} = ${tidy(left(e))}`;
  }

  const halves = (v: number) => Math.round(v * 2) / 2;
  const onGrid: Constraint = ([x, y]) => [clamp(halves(x), -1.5, 7.5), clamp(halves(y), -1.5, 4.5)];
  const onRed: Constraint = ([x, y]) => {
    const nearest = clamp(halves((x + y + 2) / 2), 0.5, 6.5);
    return [nearest, nearest - 2];
  };

  $effect(() => {
    if (!both || celebrated || mode === 'mix' || mode === 'outcomes') return;
    celebrated = true;
    celebrateCorrect(stage);
  });

  // --- mix and outcomes
  let amount = $state(1);
  const scaled = $derived(red.map((n) => n * amount) as Equation);
  const mix = $derived(blue.map((n, i) => n + scaled[i]) as Equation);
  const noX = $derived(mix[0] === 0);
  const noY = $derived(mix[1] === 0);
  /** Every corner of the chart is on the same side of the orange line. */
  const offChart = $derived(new Set(CORNERS.map(([x, y]) => Math.sign(mix[0] * x + mix[1] * y - mix[2]))).size === 1);
  /** One line of the sum, split so the x's, the y's and the numbers sit in columns. */
  function columns([a, b, c]: Equation, crossOut: boolean): [string, string, string] {
    const strike = (t: string, gone: boolean) => (gone && crossOut && t ? `\\cancel{${t}}` : t);
    const x = a !== 0 ? term(tidy(a), 'x') : b === 0 ? '0' : '';
    const y = b === 0 ? '' : a === 0 ? term(tidy(b), 'y') : `${b < 0 ? '-' : '+'}\\;${term(tidy(Math.abs(b)), 'y')}`;
    return [strike(x, noX), strike(y, noY), tidy(c)];
  }
  const rows = $derived([
    { name: 'blue', times: '', color: 'blue', cells: columns(blue, amount !== 0) },
    { name: 'red', times: `× ${plain(amount)}`, color: 'red', cells: columns(scaled, amount !== 0) },
    { name: 'added up', times: '', color: 'orange', cells: columns(mix, false) },
  ]);
</script>

{#snippet check(e: Equation, color: string)}
  <div class="check">
    <span class="swatch {color}"></span>
    <Tex math={write(e)} />
    <span class="filled"><Tex math={filledIn(e)} /></span>
    <span class={['verdict', { fits: fits(e) }]}>{fits(e) ? '✓ true' : `✗ needs ${e[2]}`}</span>
  </div>
{/snippet}

<div class="widget">
  <p class="try">
    {#if mode === 'point'}
      Drag the point. Is there a spot where both equations are true?
    {:else if mode === 'rail'}
      Now the point is stuck to the red line. Slide it until blue is true too.
    {:else if mode === 'mix'}
      Add some red to blue. How much makes a letter disappear?
    {:else}
      Try both red equations, and make the letters disappear.
    {/if}
  </p>

  {#if mode === 'outcomes'}
    <div class="picks" role="group" aria-label="Red equation">
      {#each reds as e, i}
        <button type="button" class="pill" aria-label={say(e)} aria-pressed={pick === i} onclick={() => (pick = i)}><Tex math={write(e)} /></button>
      {/each}
    </div>
  {/if}

  <div class="body">
    <div class="stage" bind:this={stage}>
      <Mafs width={310} height={217} viewBox={VIEW} label="Chart of two lines">
        {#each wholeGrid(VIEW) as line}
          <Line.Segment {...line} color="var(--mafs-grid-color)" weight={1} />
        {/each}
        {#if mode === 'mix' || mode === 'outcomes'}
          {#if noX && noY && mix[2] === 0}
            <Polygon points={CORNERS} color="none" fillColor="var(--ink-orange)" fillOpacity={0.2} />
          {:else if !(noX && noY)}
            <Line.ThroughPoints {...through(mix)} color="var(--ink-orange)" weight={8} />
          {/if}
        {/if}
        <Line.ThroughPoints {...through(blue)} color="var(--ink-sea)" weight={2.5} />
        <Line.ThroughPoints {...through(red)} color="var(--ink-red)" weight={2.5} svg={{ 'stroke-dasharray': '9 7' }} />
        <Coordinates.Cartesian grid={false} yAxis={false} />
        <!-- Its numbers are written by hand, without the 4 that blue goes straight through. KaTeX makes 11.6 as big as the 14 of the other axis. -->
        <Line.Segment point1={[0, VIEW.y[0]]} point2={[0, VIEW.y[1]]} color="var(--mafs-fg)" weight={1} />
        <Text x={-0.27} y={2} latex="2" size={11.6} />
        {#if mode === 'mix'}
          <Point x={4} y={2} color="var(--ink-teal)" />
        {:else if mode === 'point'}
          <MovablePoint bind:x={at[0]} bind:y={at[1]} color="var(--ink-orange)" step={0.5} constrain={onGrid} label="Point to test" />
        {:else if mode === 'rail'}
          <!-- With a step of 0.6, every arrow key gets to the next half along the line. -->
          <MovablePoint bind:x={railX} y={railX - 2} color="var(--ink-orange)" step={0.6} constrain={onRed} label="Point on the red line" />
        {/if}
      </Mafs>
    </div>

    <div class="side">
      {#if mode === 'point'}
        {@render check(blue, 'blue')}
        {@render check(red, 'red')}
        <p role="status">
          {#if both}
            <Tex math={`(${tidy(spot[0])}, ${tidy(spot[1])})`} /> makes both true, and it's the only spot that does.
          {:else if fits(blue) || fits(red)}
            One down. The point is on the {fits(blue) ? 'blue' : 'red'} line and off the other.
          {:else}
            Neither one is true at <span class="one-piece"><Tex math={`(${tidy(spot[0])}, ${tidy(spot[1])})`} />.</span>
          {/if}
        </p>
      {:else if mode === 'rail'}
        <div class="check">
          <span class="swatch red"></span>
          <Tex math="y = x - 2" />
          <span class="filled"><Tex math={`y = ${tidy(spot[1])}`} /></span>
          <span class="verdict fits">✓ always true here</span>
        </div>
        <div class="check">
          <span class="swatch blue"></span>
          <Tex math="x + 2(x - 2) = 8" />
          <span class="filled"><Tex math={filledIn(blue)} /></span>
          <span class={['verdict', { fits: both }]}>{both ? '✓ true' : '✗ needs 8'}</span>
        </div>
        <p role="status">
          {#if both}
            Same crossing, and this time <Tex math="x" /> was the only thing to find.
          {:else}
            <Tex math="x" /> is the only letter left to choose. Right now it's {plain(railX)}.
          {/if}
        </p>
      {:else}
        <div class="sum">
          <table>
            <tbody>
              {#each rows as { name, times, color, cells: [x, y, c] }}
                <tr class={color}>
                  <th scope="row"><span class="swatch {color}"></span><span class="name">{name} {#if times}<span>{times}</span>{/if}</span></th>
                  <td>{#if x}<Tex math={x} />{/if}</td>
                  <td>{#if y}<Tex math={y} />{/if}</td>
                  <td><Tex math={`= ${c}`} /></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <label>
          How much red
          <input type="range" min={mode === 'mix' ? -2 : -3} max={mode === 'mix' ? 3 : 2} step="0.25" bind:value={amount} />
        </label>
        <p role="status" class={{ long: mode === 'outcomes' }}>
          {#if noX && noY && mix[2] === 0}
            True for every <Tex math="x" /> and <span class="one-piece"><Tex math="y" />,</span> so the whole chart is orange. Red was blue cut in half, and it told you nothing new.
          {:else if noX && noY}
            Both letters are gone and what's left is false. Nothing you pick for <Tex math="x" /> and <Tex math="y" /> can fix that, so orange has no points at all.
          {:else if noY}
            No <Tex math="y" /> left. <span class="one-piece"><Tex math={write(mix)} />,</span> so <span class="one-piece"><Tex math={`x = ${tidy(mix[2] / mix[0])}`} />.</span>
          {:else if noX}
            No <Tex math="x" /> left. <span class="one-piece"><Tex math={write(mix)} />,</span> so <span class="one-piece"><Tex math={`y = ${tidy(mix[2] / mix[1])}`} />.</span>
          {:else if amount === 0}
            No red added yet, so orange is the blue line.
          {:else if mode === 'mix'}
            Orange goes through the crossing too.
          {:else if pick === 0 && offChart}
            Orange ran off the chart. It's still parallel to the other two.
          {:else if pick === 0}
            Three parallel lines. None of them meet.
          {:else}
            Orange is the same line again.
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

  .picks {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  /* They choose which red line there is. */
  .pill[aria-pressed='true'] {
    border-color: transparent;
    background: var(--ink-red-text);
    color: var(--on-ink);
  }

  .body {
    display: grid;
    align-items: center;
    gap: 1rem 1.25rem;
  }
  @media (min-width: 720px) {
    .body {
      grid-template-columns: minmax(0, 1fr) 20rem;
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
    gap: 0.85rem;
    container-type: inline-size;
  }
  /* Room for the longest message, so nothing moves while the slider does. */
  .side p {
    min-height: 3.4em;
  }
  .side .long {
    min-height: 6.8em;
  }

  /* The swatches copy how each line is drawn, so color is not the only clue. */
  .swatch {
    display: inline-block;
    width: 22px;
    height: 3px;
    border-radius: 2px;
    vertical-align: middle;
  }
  .swatch.blue {
    background: var(--ink-sea);
  }
  .swatch.red {
    background: repeating-linear-gradient(90deg, var(--ink-red) 0 6px, transparent 6px 10px);
  }
  .swatch.orange {
    height: 8px;
    background: var(--ink-orange);
  }

  .check {
    display: grid;
    grid-template-columns: 22px 1fr;
    align-items: center;
    gap: 0.15rem 0.6rem;
    font-size: 1.05rem;
  }
  .filled,
  .verdict {
    grid-column: 2;
  }
  .verdict {
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--ink-red-text);
  }
  .verdict.fits {
    color: var(--ink-teal-text);
  }

  .sum {
    overflow-x: auto;
  }
  .widget table {
    display: table;
    width: 100%;
    margin: 0;
    font-size: 1rem;
  }
  .widget :is(th, td) {
    padding: 0.3em 0 0.3em 0.4em;
    border: 0;
    text-align: right;
    white-space: nowrap;
  }
  .widget th {
    padding-left: 0;
    text-align: left;
    font-size: 0.9em;
    font-weight: 600;
  }
  th .swatch {
    margin-right: 0.5em;
  }
  .name {
    display: inline-block;
    vertical-align: middle;
    line-height: 1.3;
  }
  /* On the narrowest phones the quarter steps only fit if "red × −1.75" takes two lines and everything is a bit smaller. */
  @container (max-width: 17rem) {
    .name span {
      display: block;
    }
    .widget table {
      font-size: max(5.5cqw, 0.55rem);
    }
    .side .long {
      min-height: 8.5em;
    }
  }
  tr.blue th {
    color: var(--ink-sea-text);
  }
  tr.red th {
    color: var(--ink-red-text);
  }
  tr.orange th {
    color: var(--ink-orange-text);
  }
  .widget tr.orange :is(th, td) {
    border-top: 1.5px solid var(--site-fg);
  }
  label {
    font-size: 0.95rem;
  }
  input {
    display: block;
    width: 100%;
    margin-top: 0.4rem;
  }
</style>
