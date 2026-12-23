<script lang="ts">
  /**
   * Algebra line by line, the way it goes on paper. Every line has its value
   * next to it. A legal move leaves that column alone, and a wrong one shows up
   * in it straight away, so wrong moves are on offer too.
   */
  import { Tex } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { gcd, plain, sum, term } from './algebra';

  /** One signed piece of a sum: 6x, -4, or a bracket such as 3(2x + 5). */
  interface Piece {
    k: number;
    letter?: string;
    inside?: [Piece, Piece];
  }
  type Line = Piece[];

  const EXAMPLES: { letter: string; start: Line }[] = [
    { letter: 'x', start: [{ k: 3, inside: [{ k: 2, letter: 'x' }, { k: 5 }] }, { k: -1, inside: [{ k: 1, letter: 'x' }, { k: -4 }] }] },
    { letter: 'x', start: [{ k: 2, inside: [{ k: 3, letter: 'x' }, { k: -1 }] }, { k: -4 }] },
    { letter: 'a', start: [{ k: 7, letter: 'a' }, { k: -3 }, { k: -5, letter: 'a' }, { k: 9 }] },
  ];
  const MOST_LINES = 8;

  const value = (line: Line, at: number): number =>
    line.reduce((total, p) => total + p.k * (p.inside ? value(p.inside, at) : p.letter ? at : 1), 0);
  const write = (p: Piece): string =>
    p.inside ? term(String(p.k), `(${writeLine(p.inside)})`) : p.letter ? term(String(p.k), p.letter) : String(p.k);
  const writeLine = (line: Line): string => sum(...line.map(write));

  const times = (k: number, p: Piece): Piece => ({ ...p, k: k * p.k });
  const match = (a: Piece, b: Piece): boolean => !a.inside && !b.inside && a.letter === b.letter;
  const hasPair = (line: Line): boolean => line.some((p, i) => line.some((q, j) => j > i && match(p, q)));

  /** The right way to open a bracket next to the way people get it wrong. */
  function openings({ k, inside }: Piece): Line[] {
    const [first, second] = inside!;
    const right = [times(k, first), times(k, second)];
    // Skips the second term. With a minus in front, forgets to flip it.
    const wrong = [times(k, first), times(k > 0 ? 1 : -k, second)];
    // Not always in the same order, or people would learn where to tap.
    return k % 2 === 1 ? [wrong, right] : [right, wrong];
  }

  let paper: HTMLDivElement;
  let example = $state(0);
  let lines = $state.raw<Line[]>([EXAMPLES[0].start]);
  let at = $state(2);
  /** Where in the last line they tapped: a bracket to open, or the first of a pair. */
  let held = $state<number | null>(null);
  let unlike = $state(false);
  /** The bracket they opened the wrong way. */
  let slip = $state.raw<Piece | null>(null);
  const finished = new Set<number>();

  const letter = $derived(EXAMPLES[example].letter);
  const live = $derived(lines[lines.length - 1]);
  const truth = $derived(value(lines[0], at));
  const values = $derived(lines.map((line) => value(line, at)));
  const holding = $derived(held === null ? null : live[held]);
  const brackets = $derived(live.some((p) => p.inside));
  const pairs = $derived(hasPair(live));
  /** Taking a factor out and putting it back is not another way to write it. */
  const ways = $derived(new Set(lines.map(writeLine)).size);
  const shared = $derived(live.length > 1 ? live.reduce((g, p) => gcd(g, p.k), 0) : 1);

  function choose(i: number) {
    example = i;
    lines = [EXAMPLES[i].start];
    letGo();
  }

  function letGo() {
    held = null;
    unlike = false;
    slip = null;
  }

  function writeNext(line: Line) {
    lines = [lines[0], ...lines.slice(1).slice(2 - MOST_LINES), line];
    letGo();
    if (line.some((p) => p.inside) || hasPair(line) || value(line, at) !== truth || finished.has(example)) return;
    finished.add(example);
    celebrateCorrect(paper);
  }

  function tap(i: number) {
    const piece = live[i];
    const first = held;
    unlike = false;
    held = first === i ? null : i;
    if (first === null || first === i || piece.inside || live[first].inside) return;
    if (!match(live[first], piece)) {
      unlike = true;
      return;
    }
    const [keep, drop] = [Math.min(first, i), Math.max(first, i)];
    writeNext(live.map((p, j) => (j === keep ? { ...p, k: live[keep].k + live[drop].k } : p)).filter((_, j) => j !== drop));
  }

  function open(pieces: Line) {
    const i = held!;
    const bracket = live[i];
    writeNext([...live.slice(0, i), ...pieces, ...live.slice(i + 1)]);
    if (value(lines[lines.length - 1], at) !== truth) slip = bracket;
  }

  function takeOut() {
    const [first, second] = live.map((p) => ({ ...p, k: p.k / shared }));
    writeNext([{ k: shared, inside: [first, second] }]);
  }

  function undo() {
    lines = lines.slice(0, -1);
    letGo();
  }
</script>

<div class="widget">
  <div class="examples" role="group" aria-label="Expression">
    {#each EXAMPLES as { start }, i}
      <button type="button" class="example" aria-pressed={example === i} onclick={() => choose(i)}><Tex math={writeLine(start)} /></button>
    {/each}
  </div>

  <div class="stage" bind:this={paper}>
    <div class="paper">
      <p class="column">at <Tex math={`${letter} = ${at}`} /></p>
      <ol>
        {#each lines as line, n}
          <li>
            {#if n < lines.length - 1 || slip || !(brackets || pairs)}
              <span class="line"><Tex math={writeLine(line)} /></span>
            {:else}
              <span class="line live">
                {#each line as piece, i}
                  <button
                    type="button"
                    class="piece"
                    aria-label={`${piece.inside ? 'Open' : 'Pick'} ${write(piece)}`}
                    aria-pressed={held === i}
                    onclick={() => tap(i)}
                  ><Tex math={i === 0 ? write(piece) : `${piece.k < 0 ? '-' : '+'}\\;${write({ ...piece, k: Math.abs(piece.k) })}`} /></button>
                {/each}
              </span>
            {/if}
            <span class={['value', { wrong: values[n] !== truth }]}>
              {#if values[n] !== truth}<span aria-hidden="true">✗&nbsp;</span>{/if}{plain(values[n])}
            </span>
          </li>
        {/each}
      </ol>
    </div>
  </div>

  <div class="say" role="status">
    {#if slip}
      <p>
        This line gives {plain(value(live, at))} and the one above it gives {plain(truth)}, so they are different expressions.
        {#if slip.k > 0}
          The <Tex math={String(slip.k)} /> multiplies both terms, and the <Tex math={write(slip.inside![1])} /> got skipped.
        {:else}
          The minus flips both terms, and the <Tex math={write(slip.inside![1])} /> got skipped.
        {/if}
      </p>
      <button type="button" class="go" onclick={undo}>Take it back</button>
    {:else if holding?.inside}
      <p>What does <Tex math={write(holding)} /> open into?</p>
      {#each openings(holding) as pieces}
        <button type="button" class="go" onclick={() => open(pieces)}><Tex math={writeLine(pieces)} /></button>
      {/each}
    {:else if unlike}
      <p>One of those counts <Tex math={letter} />'s and the other is a plain number, so they stay apart.</p>
    {:else if holding && !live.some((p) => p !== holding && match(p, holding))}
      <p>Nothing out here matches that one yet. There is something for it inside the bracket.</p>
    {:else if holding}
      <p>Now tap the other {#if holding.letter}term with <Tex math={letter} />{:else}plain number{/if}.</p>
    {:else if brackets && pairs}
      <p>Tap a bracket to multiply it out, or two terms that match to add them.</p>
    {:else if brackets && live.length === 1}
      <p>That was the same move backwards. Tap the bracket and it opens again.</p>
    {:else if brackets}
      <p>Tap a bracket to multiply it out.</p>
    {:else if pairs}
      <p>No brackets left. Tap two terms that match to add them.</p>
    {:else}
      <p>As short as it gets. The same number, {ways} ways. Try another <Tex math={letter} />.</p>
      {#if shared > 1}
        <button type="button" class="go" onclick={takeOut}>Take out the <Tex math={String(shared)} /></button>
      {/if}
    {/if}
  </div>

  <div class="controls">
    <label class="slider">
      <span class="name"><Tex math={`${letter} = ${at}`} /></span>
      <input type="range" min="-5" max="5" step="1" bind:value={at} aria-label={`Value of ${letter}`} />
    </label>
    <button type="button" class="quiet" onclick={undo} disabled={lines.length === 1}>Undo</button>
    <button type="button" class="quiet" onclick={() => choose(example)}>Start over</button>
  </div>
</div>

<style>
  .widget {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    background: var(--demo-card);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    padding: clamp(0.9rem, 2vw, 1.25rem);
    box-shadow: var(--shadow-card);
  }
  button {
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: transparent;
    color: var(--site-fg);
    padding: 0.35rem 0.7rem;
    font-size: 0.95rem;
    cursor: pointer;
  }
  button:hover:not(:disabled) {
    border-color: var(--ink-orange);
  }
  button:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .examples {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .example {
    border-radius: var(--radius-pill);
  }
  .example[aria-pressed='true'] {
    border-color: transparent;
    background: var(--ink-sea-text);
    color: var(--on-ink);
  }

  .stage {
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
    padding: 0.75rem clamp(0.6rem, 3vw, 1.5rem) 1rem;
  }
  .paper {
    max-width: 32rem;
    /* Room for the longest worked example, so the page holds still. */
    min-height: 16.5rem;
    margin: 0 auto;
  }
  .column {
    margin: 0 0 0.25rem;
    text-align: right;
    font-size: 0.9rem;
    color: var(--site-fg-muted);
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    min-height: 2.6rem;
    margin: 0;
    border-top: 1px solid var(--site-border);
    font-size: 1.1rem;
  }
  .live {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    padding: 0.35rem 0;
  }
  .piece {
    padding: 0.2rem 0.55rem;
    border-color: color-mix(in srgb, var(--ink-orange) 55%, transparent);
    font-size: 1.1rem;
  }
  .piece[aria-pressed='true'] {
    border-color: transparent;
    background: var(--ink-orange-text);
    color: var(--on-ink);
  }
  .value {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    color: var(--ink-teal-text);
    white-space: nowrap;
  }
  .value.wrong {
    color: var(--ink-red-text);
  }

  .say {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.75rem;
    min-height: 3rem;
  }
  .say p {
    margin: 0;
  }
  .go {
    border-color: var(--ink-orange);
    color: var(--ink-orange-text);
    font-weight: 600;
  }
  .go:hover {
    background: color-mix(in srgb, var(--ink-orange) 10%, transparent);
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.75rem;
  }
  .slider {
    flex: 1 1 16rem;
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .slider input {
    flex: 1;
  }
  .name {
    min-width: 3.6rem;
    white-space: nowrap;
  }
</style>
