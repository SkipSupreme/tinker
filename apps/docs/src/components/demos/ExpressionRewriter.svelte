<script lang="ts">
  /**
   * Algebra line by line, the way it goes on paper. Every line has its value
   * next to it. A legal move leaves that column alone, and a wrong one shows up
   * in it straight away, so wrong moves are on offer too.
   *   examples  three expressions to work down
   *   minus     the first of them again, with only the minus bracket left to open
   */
  import { Tex } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { plain } from './algebra';
  import { keepFocus } from './keep-focus';
  import { factorOut, merge, isLike, openings, say, sayLine, value, whatNext, write, writeLine, type Line, type Piece } from './rewriting';

  const { mode = 'examples' }: { mode?: 'examples' | 'minus' } = $props();

  const EXAMPLES: { letter: string; start: Line }[] = [
    { letter: 'x', start: [{ k: 3, inside: [{ k: 2, letter: 'x' }, { k: 5 }] }, { k: -1, inside: [{ k: 1, letter: 'x' }, { k: -4 }] }] },
    { letter: 'x', start: [{ k: 2, inside: [{ k: 3, letter: 'x' }, { k: -1 }] }, { k: -4 }] },
    { letter: 'a', start: [{ k: 7, letter: 'a' }, { k: -3 }, { k: -5, letter: 'a' }, { k: 9 }] },
  ];

  let widget: HTMLDivElement;
  let paper: HTMLDivElement;
  let example = $state(0);
  const letter = $derived(EXAMPLES[example].letter);
  /** The lines that are there before anybody has tapped anything. */
  const given = $derived.by((): Line[] => {
    const { start } = EXAMPLES[example];
    return mode === 'minus' ? [start, [{ k: 6, letter }, { k: 15 }, start[1]]] : [start];
  });
  let written = $state.raw<Line[]>([]);
  const lines = $derived([...given, ...written]);
  let at = $state(2);
  /** Which piece of the last line they tapped, a bracket to open or the first of a pair. */
  let held = $state<number | null>(null);
  let unlike = $state(false);
  /** The bracket they opened the wrong way. */
  let slip = $state.raw<Piece | null>(null);
  const finished = new Set<number>();

  const live = $derived(lines[lines.length - 1]);
  const truth = $derived(value(lines[0], at));
  const values = $derived(lines.map((line) => value(line, at)));
  const holding = $derived(held === null ? null : live[held]);
  const move = $derived(whatNext(live, held));
  const isDone = $derived(move === 'done');
  /** The last line with its shared number out front, unless that's on the paper already. */
  const factored = $derived.by(() => {
    const line = factorOut(live);
    return line && !lines.some((old) => writeLine(old) === writeLine(line)) ? line : null;
  });
  const ways = $derived(new Set(lines.map(writeLine)).size);

  function letGo() {
    held = null;
    unlike = false;
    slip = null;
  }

  function setWritten(next: Line[]) {
    void keepFocus(widget, '.piece', '.say button', 'input');
    written = next;
    letGo();
  }

  function choose(i: number) {
    example = i;
    setWritten([]);
  }

  function writeNext(line: Line) {
    setWritten([...written, line]);
    if (whatNext(line, null) !== 'done' || value(line, at) !== truth || finished.has(example)) return;
    finished.add(example);
    celebrateCorrect(paper);
  }

  function tap(i: number) {
    const first = held;
    unlike = false;
    held = first === i ? null : i;
    if (first === null || first === i || live[i].inside || live[first].inside) return;
    if (isLike(live[first], live[i])) writeNext(merge(live, first, i));
    else unlike = true;
  }

  function open(pieces: Line) {
    const i = held!;
    const bracket = live[i];
    const line = [...live.slice(0, i), ...pieces, ...live.slice(i + 1)];
    writeNext(line);
    if (value(line, at) !== truth) slip = bracket;
  }
</script>

<div class="widget" bind:this={widget}>
  <p class="try">
    {#if mode === 'minus'}
      Get one wrong on purpose. Open the last bracket as <span class="one-piece"><Tex math="-x - 4" />.</span>
    {:else}
      Tap the pieces and work your way down to something shorter.
    {/if}
  </p>

  {#if mode === 'examples'}
    <div class="examples" role="group" aria-label="Expression">
      {#each EXAMPLES as { start }, i}
        <button type="button" class="pill" aria-label={sayLine(start)} aria-pressed={example === i} onclick={() => choose(i)}><Tex math={writeLine(start)} /></button>
      {/each}
    </div>
  {/if}

  <div class="stage" bind:this={paper}>
    <div class="paper">
      <label>
        <input type="range" min="-5" max="5" step="1" bind:value={at} aria-label={`Value of ${letter}`} />
        <span>at <Tex math={`${letter} = ${at}`} /></span>
      </label>
      <ol>
        {#each lines as line, n}
          <li>
            {#if n < lines.length - 1 || slip || isDone}
              <span class="line"><Tex math={writeLine(line)} /></span>
            {:else}
              <span class="line live">
                {#each line as piece, i}
                  <button
                    type="button"
                    class="piece"
                    aria-label={`${piece.inside ? 'Open' : 'Pick'} ${say(piece)}`}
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

  <div class="foot">
    <div class="say">
      <p role="status">
        {#if slip}
          {plain(value(live, at))} isn't {plain(truth)}, so this is a different expression.
          The {slip.k > 0 ? `${slip.k} multiplies` : 'minus flips'} both terms, and the <Tex math={write(slip.inside![1])} /> got skipped.
        {:else if holding && move === 'opening'}
          What does <Tex math={write(holding)} /> open into?
        {:else if unlike}
          One of those counts <span class="one-piece"><Tex math={letter} />'s</span> and the other is a plain number, so they stay apart.
        {:else if move === 'partner'}
          Now tap the other {#if holding?.letter}term with <Tex math={letter} />{:else}plain number{/if}.
        {:else if move === 'inside'}
          Nothing out here matches that one yet. There's something for it inside the bracket.
        {:else if move === 'alone' && holding?.letter}
          Nothing else here counts <span class="one-piece"><Tex math={letter} />'s,</span> so that one stays as it is. Tap the two plain numbers.
        {:else if move === 'alone'}
          There's no other plain number, so that one stays as it is. Tap the two terms with <span class="one-piece"><Tex math={letter} />.</span>
        {:else if move === 'either'}
          Tap a bracket to multiply it out, or two terms that match to add them.
        {:else if move === 'factored'}
          That was the same move backwards. Tap the bracket and it opens again.
        {:else if move === 'bracket'}
          Tap a bracket to multiply it out.
        {:else if move === 'pair'}
          Tap two terms that match to add them.
        {:else}
          As short as it gets. The same number, {ways} ways. Try another <span class="one-piece"><Tex math={letter} />.</span>
        {/if}
      </p>
      {#if slip}
        <button type="button" class="button plain" onclick={() => setWritten(written.slice(0, -1))}>Take it back</button>
      {:else if holding && move === 'opening'}
        {#each openings(holding, lines.length) as pieces}
          <button type="button" class="button plain" aria-label={sayLine(pieces)} onclick={() => open(pieces)}><Tex math={writeLine(pieces)} /></button>
        {/each}
      {:else if isDone && factored}
        <button type="button" class="button plain" onclick={() => writeNext(factored)}>Take out the {factored[0].k}</button>
      {/if}
    </div>
    <div class="tools">
      <button type="button" class="button quiet" onclick={() => setWritten(written.slice(0, -1))} disabled={written.length === 0}>Undo</button>
      <button type="button" class="button quiet" onclick={() => setWritten([])} disabled={written.length === 0}>Start over</button>
    </div>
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
  p {
    margin: 0;
  }
  .try {
    font-weight: 600;
    line-height: 1.5;
  }

  .examples {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .stage {
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
    padding: 0.75rem clamp(0.6rem, 3vw, 1.5rem) 1rem;
  }
  .paper {
    container-type: inline-size;
    max-width: 32rem;
    /* Room for the longest worked example, so the page holds still. */
    min-height: 17rem;
    margin: 0 auto;
  }
  label {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 0.75rem;
    min-height: 2.6rem;
  }
  label input {
    flex: 1 1 8rem;
    min-width: 0;
  }
  label span {
    min-width: 4.4rem;
    text-align: right;
    white-space: nowrap;
    font-size: 0.95rem;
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
    font-size: min(1.1rem, 9cqw);
  }
  .live {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    padding: 0.35rem 0;
  }
  .piece {
    padding: 0.2rem 0.55rem;
    border: 1.5px solid color-mix(in srgb, var(--ink-orange) 55%, transparent);
    border-radius: var(--radius-md);
    background: transparent;
    color: var(--site-fg);
    font-size: inherit;
    cursor: pointer;
  }
  .piece:hover {
    border-color: var(--ink-orange);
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

  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    align-content: flex-start;
    gap: 0.25rem 1.5rem;
    /* Room for the longest message and its button, so the page holds still. */
    min-height: 6.8rem;
  }
  .say {
    flex: 1 1 20rem;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    align-content: flex-start;
    gap: 0.6rem 0.75rem;
  }
  /* The button stands next to it. */
  .say p {
    max-width: calc(100% - 10.5rem);
  }
  .tools {
    display: flex;
    gap: 1.25rem;
  }
  @media (max-width: 640px) {
    .foot {
      min-height: 12.1rem;
    }
    .say p {
      max-width: none;
    }
    /* These two stay where the thumb left them. */
    .tools {
      flex-basis: 100%;
      order: -1;
    }
  }
  /* The message takes a line more here. */
  @media (max-width: 350px) {
    .foot {
      min-height: 13.9rem;
    }
  }
</style>
