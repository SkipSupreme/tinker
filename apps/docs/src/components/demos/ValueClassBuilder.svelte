<script lang="ts" module>
  import * as work from '../../lib/work';
  import { OPS, type Op } from './value-class';

  /** The five functions as they stand. Every copy of this widget shares them, here and two lessons on. */
  const mine = $state<Record<Op, string>>({ add: '', mul: '', pow: '', tanh: '', exp: '' });
  /** Whether Python has been downloaded on this page. */
  const python = $state({ here: false });

  const place = (op: Op) => `build-the-value-class/${op}`;
  function restore() {
    for (const op of OPS) mine[op] = work.read('code', place(op))?.data ?? '';
  }
</script>

<script lang="ts">
  /**
   * The learner's own Value class, running in their browser.
   *   add to exp  write one _backward, and hear what its numbers say about it
   *   walk        all of them at once, on the graphs from the lesson before
   *   train       a training loop with one line missing
   *   try         any program they like
   */
  import { onMount } from 'svelte';
  import { Mafs, Tex, Text } from 'svelte-mafs';
  import { celebrateCorrect, prefersStillness } from '../../lib/celebrate';
  import { runPython, type Ran } from '../../lib/python';
  import { plain } from './algebra';
  import { graph, words } from './GraphForgeBackprop.svelte';
  import { forward, sendBack, wiresOf, type Numbers } from './graphs';
  import { BELOW, build, classText, explain, holdsABox, METHODS, near, readsOf, readTraining, TRAINING, TRAINING_ASKS, WALKS, whatWentWrong, type Trouble } from './value-class';

  interface Props {
    task?: Op | 'walk' | 'train' | 'try';
    /** What `try` starts with. */
    program?: string;
  }
  const { task = 'add', program = 'a = Value(2.0)\nb = Value(-3.0)\nc = Value(10.0)\ne = a + b\nf = e * c\nprint(f)\nprint(f._prev)' }: Props = $props();

  const ASKS = {
    add: 'Write the two lines that send `out.grad` back through a +.',
    mul: 'Now the ×. What does each side get?',
    pow: 'One line this time. What is the slope of $x^n$?',
    tanh: 'One line. The slope comes from what came out of the tanh.',
    exp: 'One line, and the shortest of the five.',
    walk: 'Press Run, and watch your own functions do the walk you did by hand.',
    train: '`w` should come to rest at 0.5, and it never does. Run it, then add the line that is missing.',
    try: 'Run it. Then change anything you like and run it again.',
  };
  const TWO = ['self.data', 'self.grad', 'other.data', 'other.grad', 'out.data', 'out.grad'];
  const ONE = ['self.data', 'self.grad', 'out.data', 'out.grad'];
  const SIGNS = ['+=', '=', '*', '**', '-', '1', '2', '(', ')'];
  /** For a phone, where these take four taps each. */
  const PIECES = {
    add: [...TWO, '+=', '=', '*'],
    mul: [...TWO, '+=', '=', '*'],
    pow: [...ONE, 'n', ...SIGNS],
    tanh: [...ONE, ...SIGNS],
    exp: [...ONE, ...SIGNS],
    train: ['w.data', 'w.grad', '=', '0'],
    try: [],
    walk: [],
  };

  const id = $props.id();
  let widget: HTMLDivElement;
  let editor = $state<HTMLTextAreaElement>();
  const op = $derived(OPS.find((o) => o === task) ?? null);
  const starter = $derived(op ? '' : task === 'train' ? TRAINING : program);
  let draft = $derived(starter);
  const text = $derived(op ? mine[op] : draft);

  function write(next: string) {
    if (op) {
      mine[op] = next;
      work.write('code', place(op), next);
    } else draft = next;
  }
  onMount(() => {
    restore();
    return work.watch('code', restore);
  });

  // The box is as tall as what's in it.
  let width = $state(0);
  $effect(() => {
    if (!editor || !width) return;
    void text;
    editor.style.height = 'auto';
    editor.style.height = `${editor.scrollHeight + editor.offsetHeight - editor.clientHeight}px`;
  });

  // --- typing
  function put(piece: string, from = editor!.selectionStart) {
    const box = editor!;
    // This way undo keeps working, but it needs the cursor to be in there. Putting it there would call up a phone's keyboard.
    if (document.activeElement === box) {
      box.setSelectionRange(from, box.selectionEnd);
      document.execCommand(piece ? 'insertText' : 'delete', false, piece);
    } else {
      box.setRangeText(piece, from, box.selectionEnd, 'end');
      write(box.value);
    }
  }
  const upToCursor = () => editor!.value.slice(0, editor!.selectionStart);
  const lineStart = () => upToCursor().lastIndexOf('\n') + 1;

  function type(piece: string) {
    put(/(^|[\s(])$/.test(upToCursor()) || piece === ')' ? piece : ` ${piece}`);
  }
  /** Takes away one name, one sign or one line break. */
  function erase() {
    const [last] = /\s*([\w.]+|[^\w\s]+)?$/.exec(upToCursor())!;
    put('', editor!.selectionStart < editor!.selectionEnd ? undefined : editor!.selectionStart - last.length);
  }
  function newLine() {
    const line = upToCursor().slice(lineStart());
    put(`\n${' '.repeat(line.length - line.trimStart().length)}${line.trimEnd().endsWith(':') ? '    ' : ''}`);
  }
  function indent(back: boolean) {
    const box = editor!;
    if (!back && box.selectionStart === box.selectionEnd) return put('    ');
    const from = lineStart();
    const moved = box.value.slice(from, box.selectionEnd).split('\n').map((line) => (back ? line.replace(/^ {1,4}/, '') : `    ${line}`)).join('\n');
    put(moved, from);
    box.setSelectionRange(from, from + moved.length);
  }
  /** After Escape, Tab goes on to the next thing on the page. */
  let letGo = false;
  function press(e: KeyboardEvent) {
    if (e.isComposing || e.key === 'Shift') return;
    const command = e.metaKey || e.ctrlKey;
    if (e.key === 'Enter' && command) run();
    else if (e.key === 'Enter' && !e.shiftKey) newLine();
    else if (e.key === 'Tab' && !letGo && !command && !e.altKey) indent(e.shiftKey);
    else {
      letGo = e.key === 'Escape';
      return;
    }
    e.preventDefault();
  }

  // --- running
  interface Outcome {
    of: string;
    ran: Ran;
    trouble: Trouble | null;
    right: boolean;
    says: string;
    /** Whose functions these were, when it took several. */
    whose: string;
  }
  let outcome = $state<Outcome | null>(null);
  let running = $state(false);
  let offline = $state(false);
  let misses = $state(0);

  const isWritten = (o: Op) => mine[o].trim() !== '';
  const answers = Object.fromEntries(OPS.map((o) => [o, METHODS[o].answer])) as Record<Op, string>;
  /** Theirs where there is one. */
  const lines = $derived(Object.fromEntries(OPS.map((o) => [o, isWritten(o) ? mine[o] : answers[o]])) as Record<Op, string>);

  async function run() {
    if (running) return;
    running = true;
    offline = false;
    try {
      const next = await attempt();
      before = path;
      shown = 0;
      outcome = next;
      misses = next.right ? 0 : misses + 1;
      if (next.right && task !== 'walk') celebrateCorrect(widget);
    } catch {
      offline = true;
    } finally {
      running = false;
    }
  }

  async function attempt(): Promise<Outcome> {
    const of = text;
    const program = op ? check(op, text) : build(lines, task === 'walk' ? walk.python : text, task !== 'walk');
    const asks = op ? readsOf(op).map((read) => read.ask) : task === 'walk' ? names.map((name) => `${name}.grad`) : task === 'train' ? TRAINING_ASKS : [];
    const ran = await runPython(program.source, asks);
    python.here = true;
    if (ran.error) return { of, ran, trouble: explain(ran.error, program), right: false, says: '', whose: '' };
    return { of, ran, trouble: null, ...judge(ran), whose: await credit() };
  }
  /** One function of theirs and four of ours, so that a slip in another one doesn't get in the way. */
  const check = (o: Op, theirs: string) => build({ ...answers, [o]: theirs }, METHODS[o].python);

  function judge(ran: Ran): { says: string; right: boolean } {
    if (op) {
      const wrong = whatWentWrong(op, ran.values);
      return { says: wrong ?? METHODS[op].praise, right: wrong === null };
    }
    if (task === 'train') {
      const { settled, says } = readTraining(ran.values);
      return { says, right: settled };
    }
    if (task === 'walk') {
      const lost = names.find((_, i) => ran.values[i] === null);
      if (lost) return { says: holdsABox(`${lost}.grad`), right: false };
      const right = names.every((name, i) => near(ran.values[i]!, byHand[name]));
      return { says: `${walk.hand} Python ${right ? 'agrees' : 'found something else'}.`, right };
    }
    return { says: ran.printed ? '' : 'It ran, and it printed nothing.', right: false };
  }

  const list = (items: string[]) => items.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const named = (ops: Op[]) => list(ops.map((o) => `\`${METHODS[o].name}\``));

  /** A wrong function can still get the right number out of one graph, so each of theirs is checked by itself as well. */
  async function credit(): Promise<string> {
    const used = task === 'walk' ? OPS.filter((o) => walk.uses[o]) : task === 'train' ? (['add', 'mul', 'pow'] as const) : [];
    const theirs = used.filter(isWritten);
    const off: Op[] = [];
    for (const o of theirs) {
      const { error, values } = await runPython(check(o, mine[o]).source, readsOf(o).map((read) => read.ask));
      if (error || whatWentWrong(o, values)) off.push(o);
    }
    if (off.length > 0) return `Your ${named(off)} ${off.length === 1 ? "isn't right yet. It doesn't pass its" : "aren't right yet. They don't pass their"} own check, a few steps back.`;
    const ours = used.filter((o) => !isWritten(o));
    if (ours.length > 0) return `You haven't written ${named(ours)} yet, so for now ${ours.length === 1 ? 'that one is' : 'those are'} ours.`;
    if (task !== 'walk') return '';
    return `All of that was your own code: ${list(used.map((o) => `\`${METHODS[o].name}\` ${walk.uses[o] === 1 ? 'once' : `${walk.uses[o]} times`}`))}.`;
  }

  function startOver() {
    write(starter);
    outcome = null;
    before = [];
    misses = 0;
  }

  // --- walk
  let walk = $state.raw(WALKS[0]);
  const boxes = $derived(walk.graph.boxes);
  const data = $derived(forward(boxes, walk.graph.inputs));
  /** In the order the walk back reaches them. */
  const names = $derived(boxes.toReversed().map((box) => box.name));
  const byHand = $derived.by(() => {
    const wires = wiresOf(boxes, data);
    return names.reduce<Numbers>((grad, name) => sendBack(name, wires, grad), { [names[0]]: 1 });
  });
  /** How many boxes have shown the number Python found for them. */
  let shown = $state(0);
  const arrived = $derived<Numbers>(Object.fromEntries(names.slice(0, outcome?.trouble ? 0 : shown).flatMap((name, i) => (outcome?.ran.values[i] == null ? [] : [[name, outcome.ran.values[i]]]))));
  const home = $derived(outcome !== null && shown === names.length);
  $effect(() => {
    if (task !== 'walk' || !outcome || outcome.trouble || home) return;
    const next = () => {
      shown++;
      if (home && outcome?.right) celebrateCorrect(widget);
    };
    const timer = setInterval(next, prefersStillness() ? 0 : 600);
    return () => clearInterval(timer);
  });
  function choose(next: (typeof WALKS)[number]) {
    walk = next;
    outcome = null;
    shown = 0;
  }

  // --- train
  const path = $derived(task === 'train' && outcome ? readTraining(outcome.ran.values).path : []);
  /** The run before this one, to compare with. */
  let before = $state.raw<number[]>([]);
  const steps = $derived(Math.max(20, path.length - 1));
  const tall = $derived(width < 480 ? 1.6 : 1);
  const gutter = $derived((-34 * steps) / Math.max(200, width - 34));
  /** Room for half of the last label. */
  const end = $derived(steps + (14 * steps) / Math.max(200, width - 48));
  const draw = (run: number[]) => `M${run.map((w, i) => `${i} ${Math.min(9, Math.max(-9, w))}`).join('L')}`;

  // --- the whole class
  const whole = $derived(classText(lines));
  let listing = $state<HTMLPreElement>();
  let copied = $state('');
  let refused = $state(false);
  async function copy() {
    copied = whole;
    try {
      await navigator.clipboard.writeText(whole);
      refused = false;
    } catch {
      // A browser can say no. With the text selected, one key press or one tap does the rest.
      refused = true;
      getSelection()?.selectAllChildren(listing!);
    }
  }
</script>

<!-- A line that doesn't fit a phone breaks at a space or after a bracket, and goes on a little further in. -->
{#snippet fixed(code: string)}
  <pre class="fixed">{#each code.split('\n') as line, i (i)}<span style:--in={line.length - line.trimStart().length}>{#each line.split('(') as part, j (j)}{#if j}(<wbr />{/if}{part}{/each}</span>{/each}</pre>
{/snippet}

<div class="widget" bind:this={widget} bind:clientWidth={width}>
  <p class="try">{@render words(ASKS[task])}</p>

  {#if task === 'walk'}
    <div class="chips" role="group" aria-label="Which graph">
      {#each WALKS as w (w.name)}
        <button type="button" class="chip" aria-pressed={w === walk} disabled={running} onclick={() => choose(w)}>{w.name}</button>
      {/each}
    </div>
    <div class="pair">
      {@render graph({ boxes, data, grad: arrived, sent: home ? undefined : names[shown - 1] })}
      <pre class="program">{walk.python}</pre>
    </div>
  {:else}
    {#if task === 'train'}
      <div>
        <p class="caption"><span>up and down: <code>w</code></span><span>across: steps</span></p>
        <div class="stage">
          <Mafs width={740} height={210 * tall} viewBox={{ x: [gutter, end], y: [-0.28, 1.18] }} preserveAspectRatio={false} label="w after every step, and 0.5, where it should end up">
            <path d="M0 0H{steps}M0 -0.1V1.12" class="axis" />
            <path d="M0 0.5H{steps}" class="target" />
            {#each [0.25, 0.5, 0.75, 1] as part (part)}<Text x={part * steps} y={-0.14} latex={plain(part * steps)} size={14} />{/each}
            {#each [0, 0.5, 1] as y (y)}<Text x={gutter / 2} {y} latex={String(y)} size={14} />{/each}
            {#if before.length > 1}<path d={draw(before)} class="before" />{/if}
            {#if path.length > 1}<path d={draw(path)} class="path" />{/if}
          </Mafs>
        </div>
      </div>
    {/if}
    <div class={['code', { alone: !op }]}>
      {#if op}{@render fixed(METHODS[op].above)}{/if}
      <textarea
        bind:this={editor}
        bind:value={() => text, write}
        onkeydown={press}
        rows={op === 'add' || op === 'mul' ? 2 : starter.split('\n').length}
        aria-label={op ? `Your lines for ${METHODS[op].name}` : 'Your program'}
        aria-describedby="{id}-keys"
        placeholder={op === 'add' || op === 'mul' ? 'Your two lines' : 'Your line'}
        spellcheck="false"
        autocomplete="off"
        autocapitalize="off"
        autocorrect="off"
      ></textarea>
      {#if op}{@render fixed(BELOW)}{/if}
    </div>
    <!-- Without the prevented default, a tap would take the cursor out of the box. -->
    <div class="chips" role="group" aria-label="Type for me">
      {#each PIECES[task] as piece (piece)}
        <button type="button" class="chip mono" onmousedown={(e) => e.preventDefault()} onclick={() => type(piece)}>{piece}</button>
      {/each}
      {#if PIECES[task].length > 0}
        <button type="button" class="chip" onmousedown={(e) => e.preventDefault()} onclick={newLine}>New line</button>
        <button type="button" class="chip" disabled={!text} onmousedown={(e) => e.preventDefault()} onclick={erase}>Delete</button>
      {/if}
    </div>
    <p class="note keys" id="{id}-keys">Tab indents. To leave the box, press Esc and then Tab. Ctrl and Enter runs it.</p>
  {/if}

  <div class="row">
    <button type="button" class="button plain" onclick={run}>{running ? (python.here ? 'Running' : 'Getting Python') : 'Run'}</button>
    {#if task !== 'walk'}<button type="button" class="button quiet" disabled={text === starter} onclick={startOver}>Start over</button>{/if}
    {#if op && misses >= 2}<button type="button" class="button quiet" onclick={() => write(METHODS[op].answer)}>Show me one that works</button>{/if}
    {#if !python.here}<p class="note">{running ? 'This takes a moment, and only the first time.' : 'The first run downloads Python, about 13\u00a0MB.'}</p>{/if}
  </div>

  {#if op && outcome && !outcome.trouble}
    <div class="checks">
      {#each METHODS[op].checks as { at, reads } (at)}
        <p>10 arrives at {@render words(at)}.</p>
        {#each reads as { name, right, sum } (name)}
          {@const got = outcome.ran.values[readsOf(op).findIndex((read) => read.name === name)]}
          {@const isRight = got !== null && near(got, right)}
          <p class="read">
            <code>{name}</code>
            <span class={['mark', { ok: isRight }]}>{got === null ? 'not a number' : plain(got)} {isRight ? '✓' : '✗'}</span>
            {#if !isRight}<span>should be <Tex math={`${sum} = ${Number(right.toFixed(2))}`} /></span>{/if}
          </p>
        {/each}
      {/each}
    </div>
  {/if}

  <div class="says" role="status">
    {#if offline}
      <p>Python didn't download. Check your connection, then press Run again.</p>
    {:else if outcome?.trouble}
      {@const { at, python: quote, help } = outcome.trouble}
      <p>
        {at ? `Python stopped at line ${at.number}${at.method && !op ? ' of your ' : at.method ? '' : ' of your program'}` : 'Python stopped'}{#if at?.method && !op}<code>{at.method}</code>{/if}.
      </p>
      {#if at}<pre class="culprit">{at.text}</pre>{/if}
      {#if quote}<p>It says: <span class="mark quote">{quote}</span></p>{/if}
      {#if help}<p>{@render words(help)}</p>{/if}
    {:else if outcome && outcome.of !== text}
      <p>You changed it after that run. Run it again to see what it does now.</p>
    {:else if outcome && (task !== 'walk' || home)}
      {#if outcome.says}<p>{#if outcome.right && task !== 'walk'}<b class="ok">Right.</b>{/if} {@render words(outcome.says)}</p>{/if}
      {#if outcome.whose}<p>{@render words(outcome.whose)}</p>{/if}
      {#if task === 'try' && outcome.ran.printed}<pre class="program">{outcome.ran.printed.trimEnd()}</pre>{/if}
    {/if}
  </div>

  {#if task === 'walk'}
    <details>
      <summary>Show the whole class</summary>
      <pre class="program" bind:this={listing}>{whole}</pre>
      <button type="button" class="button quiet" onclick={copy}>{copied !== whole ? 'Copy it' : refused ? 'Selected, now copy it yourself' : 'Copied'}</button>
    </details>
  {/if}
  <p class="note">Python runs in your browser thanks to <a href="https://github.com/pyodide/pyodide">Pyodide</a>.</p>
</div>

<style>
  .widget {
    display: grid;
    /* Long code scrolls in its own box, and doesn't stretch the card. */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.9rem;
    padding: clamp(0.9rem, 2.5vw, 1.4rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
  }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.6; }
  .note { font-size: 0.9375rem; color: var(--site-fg-muted); }
  /* A phone has no Tab key to explain. */
  @media (hover: none) {
    .keys { display: none; }
  }

  .code { padding: 0.8rem 0.9rem; border: 1px solid var(--site-border); border-radius: var(--radius-lg); background: var(--site-code-bg); }
  .fixed { margin: 0; padding: 0; border: 0; background: none; overflow: visible; font-size: 0.9375rem; line-height: 1.6; }
  .fixed span {
    --further: calc((var(--in) + 4) * 1ch);
    display: block;
    min-height: 1lh;
    padding-left: var(--further);
    text-indent: calc(-1 * var(--further));
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  textarea {
    display: block;
    width: 100%;
    margin: 0.4rem 0 0.6rem;
    padding: 0.5rem 0.7rem;
    border: 1.5px solid var(--input-border);
    border-left: 4px solid var(--ink-orange);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    color: var(--site-fg);
    /* An iPhone zooms the page in on anything under 16px. */
    font: 1rem/1.6 var(--font-mono);
    resize: none;
  }
  /* Safari's own gray is too light to read. */
  textarea::placeholder { color: var(--site-fg-muted); opacity: 1; }
  .alone { padding: 0; border: 0; background: none; }
  .alone textarea { margin: 0; }
  @media (min-width: 640px) {
    .code:not(.alone) textarea { width: calc(100% - 8ch); margin-left: 8ch; }
  }

  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .chips:empty { display: none; }
  .chip {
    min-width: 2.75rem;
    min-height: 2.75rem;
    padding: 0.35rem 0.8rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  .chip.mono { font-family: var(--font-mono); font-size: 0.9375rem; font-weight: 500; }
  /* Three names to a row on a phone. */
  @media (max-width: 480px) {
    .chip.mono { padding: 0.35rem 0.5rem; font-size: 0.875rem; }
  }
  .chip:hover:enabled { border-color: var(--river); }
  .chip:disabled { border-color: var(--site-border); color: var(--site-fg-muted); cursor: default; }
  .chip[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1.25rem; }
  .checks { display: grid; gap: 0.35rem; }
  .read { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.2rem 0.9rem; padding-left: 1rem; }
  .mark { color: var(--ink-red-text); font-weight: 600; font-variant-numeric: tabular-nums; }
  .quote { font-family: var(--font-mono); font-size: 0.9375rem; overflow-wrap: anywhere; }
  .ok { color: var(--ok-text); }
  .says { display: grid; gap: 0.5rem; }
  .says:empty { display: none; }
  .culprit { margin: 0; padding: 0.5rem 0.9rem; border-left: 4px solid var(--ink-red); font-size: 0.9375rem; white-space: pre-wrap; overflow-wrap: anywhere; }
  .program { margin: 0; font-size: 0.9375rem; }
  .says .program { white-space: pre-wrap; overflow-wrap: anywhere; }

  .pair { display: grid; gap: 0.9rem; align-items: center; }
  @media (min-width: 640px) {
    .pair { grid-template-columns: 1fr auto; }
  }

  .caption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1.5rem; margin-bottom: 0.4rem; font-size: 0.9375rem; color: var(--site-fg-muted); }
  .stage { border-radius: var(--radius-lg); background: var(--demo-stage); overflow: hidden; }
  .stage path { fill: none; vector-effect: non-scaling-stroke; }
  .axis { stroke: var(--mafs-fg); }
  .target { stroke: var(--ink-teal); stroke-width: 2; stroke-dasharray: 7 5; }
  .path { stroke: var(--ink-sea); stroke-width: 3; stroke-linejoin: round; }
  .before { stroke: var(--ink-sea); stroke-width: 2; opacity: 0.35; }

  summary { min-height: 2.75rem; line-height: 2.75rem; font-weight: 600; cursor: pointer; }
</style>
