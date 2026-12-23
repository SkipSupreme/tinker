<script lang="ts">
  /**
   * Ten shapes, and five things to look for in them. The learner taps every
   * shape that fits, and only then finds out what the thing is called.
   */
  import { Line, Mafs, Plot, Point, Tex, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect, shake } from '../../lib/celebrate';

  type Key = 'line' | 'square' | 'cube' | 'abs' | 'root' | 'over' | 'power' | 'log' | 'sin' | 'cos';
  interface Shape {
    math: string;
    /** How it is said out loud. */
    name: string;
    f: (x: number) => number;
  }
  const SHAPES: Record<Key, Shape> = {
    line: { math: 'x', name: 'x', f: (x) => x },
    square: { math: 'x^2', name: 'x squared', f: (x) => x * x },
    cube: { math: 'x^3', name: 'x cubed', f: (x) => x ** 3 },
    abs: { math: '\\lvert x \\rvert', name: 'absolute value of x', f: Math.abs },
    root: { math: '\\sqrt{x}', name: 'square root of x', f: Math.sqrt },
    over: { math: '\\frac{1}{x}', name: '1 over x', f: (x) => 1 / x },
    power: { math: '2^x', name: '2 to the x', f: (x) => 2 ** x },
    log: { math: '\\log_2 x', name: 'log base 2 of x', f: Math.log2 },
    sin: { math: '\\sin x', name: 'sine of x', f: Math.sin },
    cos: { math: '\\cos x', name: 'cosine of x', f: Math.cos },
  };
  const KEYS = Object.keys(SHAPES) as Key[];
  const wave = (key: Key) => key === 'sin' || key === 'cos';
  const halfLine = (key: Key) => key === 'root' || key === 'log';

  const plain = (n: number) => String(Number(n.toFixed(2))).replace('-', '−');

  interface Question {
    ask: string;
    fits: Key[];
    /** Why a shape that was tapped does not fit. */
    no: (key: Key) => string;
    /** Said once they are all found. */
    done: string;
    word: string;
    after: string;
  }
  const QUESTIONS: Question[] = [
    {
      ask: 'Tap every curve whose two ends both point up.',
      fits: ['square', 'abs'],
      no: (key) => {
        if (halfLine(key)) return "There's nothing left of 0. Only its right end points up.";
        if (wave(key)) return 'It has no ends to speak of. It goes up and down forever.';
        if (key === 'over') return 'Both of its ends flatten out.';
        return key === 'power' ? 'Its right end points up, but the left one flattens out.' : 'Its left end points down.';
      },
      done: "That's both. What a curve does far out to the left and right is called its",
      word: 'end behavior',
      after: '.',
    },
    {
      ask: 'Tap every curve that is its own mirror image, left to right.',
      fits: ['square', 'abs', 'cos'],
      no: (key) =>
        halfLine(key)
          ? "There's nothing left of 0 to match the right side."
          : `At 1 it is ${plain(SHAPES[key].f(1))} high, and at −1 it is ${plain(SHAPES[key].f(-1))}. In a mirror those would be the same.`,
      done: "That's all three. A curve like this is called",
      word: 'even',
      after: '.',
    },
    {
      ask: 'Turn the page upside down. Tap every curve that would look the same.',
      fits: ['line', 'cube', 'over', 'sin'],
      no: (key) => {
        if (halfLine(key) || key === 'power') return 'Upside down, it would run off to the left, below the axis.';
        return key === 'cos' ? "At 0 it's at the top of a hill. Upside down, that's the bottom of a valley." : 'Upside down, it would open downward.';
      },
      done: "That's all four. A curve like this is called",
      word: 'odd',
      after: '.',
    },
    {
      ask: 'Tap every curve that closes in on a straight line as it runs off.',
      fits: ['over', 'power', 'log'],
      no: (key) => {
        if (key === 'root') return 'It gets flatter, but it never stops climbing. Pick any height and it gets past it.';
        if (wave(key)) return 'It keeps crossing the line through its middle. It never settles down next to it.';
        return key === 'line' ? "It is a straight line, but it isn't closing in on another one." : 'It runs off without settling down next to anything.';
      },
      done: "That's all three. The line they close in on is called an",
      word: 'asymptote',
      after: '.',
    },
    {
      ask: 'Tap every curve that repeats forever.',
      fits: ['sin', 'cos'],
      no: () => 'It never comes back to do the same thing again.',
      done: "That's both. They are",
      word: 'periodic',
      after: ', and the width of one round is the period.',
    },
  ];

  let at = $state(0);
  let found = $state<Key[][]>(QUESTIONS.map(() => []));
  /** The last card tapped, if it doesn't fit. */
  let wrong = $state<Key | null>(null);
  const question = $derived(QUESTIONS[at]);
  const got = $derived(found[at]);
  const cards = $derived(KEYS.map((key) => ({ key, ...SHAPES[key], mine: got.includes(key) })));
  const left = $derived(question.fits.length - got.length);

  let deck: HTMLDivElement;

  function tap(key: Key, card: HTMLElement) {
    if (got.includes(key)) return;
    wrong = question.fits.includes(key) ? null : key;
    if (wrong) {
      shake(card);
      return;
    }
    got.push(key);
    if (left === 0) celebrateCorrect(deck);
  }

  function next() {
    at = (at + 1) % QUESTIONS.length;
    wrong = null;
  }
</script>

{#snippet dashes(from: Vec2, to: Vec2)}
  <Line.Segment point1={from} point2={to} color="var(--ink-teal)" weight={2.5} svg={{ 'stroke-dasharray': '6 5' }} />
{/snippet}

<!-- What to look at, drawn on a shape once it has been found. -->
{#snippet proof(key: Key, f: Shape['f'])}
  {#if at === 0}
    <Plot.OfX y={f} domain={[-3.2, -0.7]} color="var(--ink-teal)" weight={5} />
    <Plot.OfX y={f} domain={[0.7, 3.2]} color="var(--ink-teal)" weight={5} />
  {:else if at === 1}
    {@render dashes([0, -2.4], [0, 2.4])}
  {:else if at === 2}
    <Point x={0} y={0} color="var(--ink-teal)" />
  {:else if at === 3}
    {#if key !== 'log'}{@render dashes([-3.2, 0], [3.2, 0])}{/if}
    {#if key !== 'power'}{@render dashes([0, -2.4], [0, 2.4])}{/if}
  {:else}
    <Plot.OfX y={f} domain={[0, 2 * Math.PI]} color="var(--ink-teal)" weight={5} />
  {/if}
{/snippet}

<div class="widget">
  <p class="try" aria-live="polite">{question.ask}</p>

  <div class="deck" bind:this={deck}>
    {#each cards as { key, math, name, f, mine } (key)}
      <button type="button" class={['card', { wrong: key === wrong }]} aria-pressed={mine} aria-label={name} onclick={(e) => tap(key, e.currentTarget)}>
        <span class="chart">
          <Mafs width={140} height={105} viewBox={{ x: wave(key) ? [-7, 7] : [-3, 3], y: [-2.25, 2.25] }} preserveAspectRatio={false}>
            <Line.Segment point1={[-7.5, 0]} point2={[7.5, 0]} color="var(--mafs-line-color)" weight={1} />
            <Line.Segment point1={[0, -2.4]} point2={[0, 2.4]} color="var(--mafs-line-color)" weight={1} />
            <Plot.OfX y={f} color="var(--ink-sea)" weight={2.5} />
            {#if mine}{@render proof(key, f)}{/if}
          </Mafs>
        </span>
        <span class="name"><Tex {math} /></span>
      </button>
    {/each}
  </div>

  <div class="foot">
    <p class="said" role="status">
      {#if wrong}
        {question.no(wrong)}
      {:else if left === 0}
        {question.done} <strong>{question.word}</strong>{question.after}
      {:else if got.length}
        Yes. {left} more.
      {/if}
    </p>
    <button type="button" class="next" onclick={next}>Next question</button>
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
  /* Room for the longest question, so the shapes stay put between questions. */
  .try { min-height: 3em; font-weight: 600; }

  .deck {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
    border-radius: var(--radius-lg);
  }
  .card {
    display: grid;
    /* On the narrowest phones the shape gives way, and its name doesn't. */
    grid-template-columns: minmax(0, 5.2rem) minmax(max-content, 1fr);
    align-items: center;
    padding: 0.25rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
    color: var(--site-fg);
    cursor: pointer;
  }
  .card:hover { border-color: var(--river); }
  .card[aria-pressed='true'] { border-color: var(--ok); }
  .card.wrong { border-color: var(--ink-red); }
  .chart { overflow: hidden; }
  .chart :global(svg) { width: 100%; height: auto; }
  .name { font-size: 1rem; text-align: center; }

  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1.25rem;
  }
  .said { flex: 1 1 16rem; min-height: 3em; align-content: center; }
  .next {
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    cursor: pointer;
  }
  .next:hover { border-color: var(--river); }

  @media (min-width: 640px) {
    .try { min-height: 0; }
    .deck { grid-template-columns: repeat(5, 1fr); }
    .card { grid-template-columns: 1fr; gap: 0.25rem; padding: 0.35rem 0.35rem 0.5rem; }
    .name { min-height: 2rem; align-content: center; font-size: 1.125rem; }
  }
</style>
