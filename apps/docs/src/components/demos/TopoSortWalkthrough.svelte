<script lang="ts">
  /**
   * Whose turn is it? A diamond, where a feeds both b and c.
   *   order   let the boxes go in any order, and see what gets lost
   *   search  step through the code that finds an order that works
   */
  import { Tex } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { graph, words } from './GraphForgeBackprop.svelte';
  import { DIAMOND, forward, madeFrom, product, sendBack, wiresOf, type Numbers } from './graphs';

  interface Props {
    show?: 'order' | 'search';
  }
  const { show = 'order' }: Props = $props();

  let widget: HTMLDivElement;
  const { boxes, inputs } = DIAMOND;
  const data = forward(boxes, inputs);
  const madeOf = (name: string) => boxes.find((b) => b.name === name)!.from;

  // --- order
  const wires = wiresOf(boxes, data);
  const START: Numbers = { d: 1, c: 0, b: 0, a: 0, x: 0 };
  const gradAfter = (turns: string[]) => turns.reduce((grad, name) => sendBack(name, wires, grad), START);
  const RIGHT = gradAfter(['d', 'c', 'b', 'a']).x;
  /** The boxes that have had their turn, in order. x has nobody to send to. */
  let sent = $state<string[]>([]);
  const grad = $derived(gradAfter(sent));
  const over = $derived(boxes.every((b) => !b.op || sent.includes(b.name)));
  const turn = $derived.by(() => {
    const name = sent.at(-1);
    if (!name) return null;
    const own = gradAfter(sent.slice(0, -1))[name];
    return { name, own, sums: wires.filter((w) => w.to === name).map(({ from, slope }) => ({ from, sum: product(own, slope) })) };
  });
  /** The first box that didn't wait, and who it should have waited for. */
  const hasty = $derived.by(() => {
    for (const [i, name] of sent.entries()) {
      const missing = madeFrom(name, boxes).filter((n) => !sent.slice(0, i).includes(n));
      if (missing.length > 0) return { name, missing };
    }
    return null;
  });
  function send(name: string) {
    sent.push(name);
    if (over && !hasty) celebrateCorrect(widget);
  }

  // --- search
  const CODE = [
    'order, seen = [], set()',
    '',
    'def visit(box):',
    '    if box in seen:',
    '        return',
    '    seen.add(box)',
    '    for p in box._prev:',
    '        visit(p)',
    '    order.append(box)',
    '',
    'visit(d)',
  ];
  interface Moment {
    line: string;
    says: string;
    /** The calls to visit that haven't returned yet. */
    open: string[];
    list: string[];
  }
  /** What the code does, written down while doing it. */
  const MOMENTS: Moment[] = (() => {
    const moments: Moment[] = [];
    const seen = new Set<string>();
    const list: string[] = [];
    const note = (line: string, says: string, open: string[]) => moments.push({ line, says, open, list: [...list] });
    function visit(name: string, callers: string[]) {
      const open = [...callers, name];
      if (seen.has(name)) return note('return', `\`${name}\` was seen before, so this visit is over at once.`, open);
      seen.add(name);
      const from = madeOf(name);
      if (from.length > 0) note('box._prev', `\`${name}\` is new. Before it goes on the list, visit what it was made from.`, open);
      for (const p of from) visit(p, open);
      list.push(name);
      note('append', from.length > 0 ? `Everything \`${name}\` was made from is on the list. Now \`${name}\` goes on too.` : `\`${name}\` is new, and it wasn't made from anything. Straight onto the list.`, open);
    }
    note('visit(d)', 'Start at the end, with `d`.', []);
    visit('d', []);
    note('visit(d)', `Done. Read the list from its end, ${list.toReversed().map((n) => `\`${n}\``).join(' ')}, and you have an order for the way back.`, []);
    return moments;
  })();
  let at = $state(0);
  const now = $derived(MOMENTS[at]);
  const ended = $derived(at === MOMENTS.length - 1);
  const look = (name: string) => [now.open.includes(name) && 'open', now.open.at(-1) === name && 'picked', now.list.includes(name) && !now.open.includes(name) && 'listed'].filter(Boolean).join(' ');
</script>

<div class="widget" bind:this={widget}>
  {#if show === 'order'}
    <p class="try">This time a box can go whenever you say, but only once. Get 42 to <Tex math="x" />.</p>
    {@render graph({
      boxes,
      data,
      grad,
      slopes: true,
      sent: sent.at(-1),
      look: (name) => (sent.includes(name) ? 'sent' : ''),
      press: (name) => (madeOf(name).length > 0 ? { says: `Send back from ${name}`, ready: !sent.includes(name), go: () => send(name) } : null),
    })}
    <div class="row">
      <div class="status" role="status">
        {#if over && hasty}
          <p><Tex math="x" /> got <b class="red">{grad.x}</b>, and it should be {RIGHT}.</p>
          <p><Tex math={hasty.name} /> went before {#each hasty.missing as name, i (name)}{i ? ' and ' : ''}<Tex math={name} />{/each} had sent it anything.</p>
        {:else if over}
          <p><Tex math="x" /> got <b class="red">{grad.x}</b>. Nobody went too early, so nothing was lost.</p>
        {:else if turn?.own === 0}
          <p><Tex math={turn.name} /> hasn't been sent anything yet, so all it can pass on is 0.</p>
        {:else if turn}
          <p>{#each turn.sums as { from, sum }, i (from)}{i ? ', and ' : ''}<Tex math={from} /> gets <span class="sum">{sum}</span>{/each}.</p>
        {:else}
          <p><Tex math="d" /> starts with 1 and the others with 0. Who goes first?</p>
        {/if}
      </div>
      <button type="button" class="button quiet" disabled={sent.length === 0} onclick={() => (sent = [])}>Start over</button>
    </div>
    <p class="note">Your order: {#each sent as name, i (name)}{i ? ', ' : ''}<Tex math={name} />{:else}nobody yet{/each}</p>
  {:else}
    <p class="try">Step through it. When does a box go on the list?</p>
    <div class="pair">
      {@render graph({ boxes, data, look })}
      <pre class="code">{#each CODE as line, i (i)}<span class={['line', { now: line.includes(now.line) && (now.line !== 'visit(d)' || i > 9) }]}>{line || ' '}</span>{/each}</pre>
    </div>
    <dl class="notes">
      <div><dt>visiting</dt><dd>{now.open.length > 0 ? now.open.join(' → ') : 'nobody'}</dd></div>
      <div><dt><code>order</code></dt><dd>[{now.list.join(', ')}]</dd></div>
    </dl>
    <div class="row">
      <p class="status" role="status"><span>{@render words(now.says)}</span></p>
      <div class="chips">
        <button type="button" class="button quiet" disabled={at === 0} onclick={() => (at = 0)}>Start over</button>
        <button type="button" class="button plain" disabled={ended} onclick={() => at++}>Step</button>
      </div>
    </div>
  {/if}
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
  .try { font-weight: 600; line-height: 1.5; }
  .red { color: var(--ink-red-text); }
  .note { font-size: 0.9375rem; color: var(--site-fg-muted); }

  .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1.5rem; }
  .status { display: grid; align-content: center; flex: 1 1 16rem; min-height: 3.4rem; }
  .sum { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; }

  .pair { display: grid; gap: 0.9rem; align-items: center; }
  .code { margin: 0; padding: 0.6rem 0; font-size: 0.9375rem; line-height: 1.5; }
  .line { display: block; padding: 0 0.9rem; }
  .now { background: color-mix(in srgb, var(--ink-sun) 34%, transparent); }
  .notes { display: grid; gap: 0.2rem; margin: 0; }
  .notes div { display: grid; grid-template-columns: 6rem 1fr; align-items: baseline; }
  .notes dt { color: var(--site-fg-muted); }
  .notes dd { margin: 0; min-height: 1.6em; font-family: var(--font-mono); font-size: 0.9375rem; }
  @media (min-width: 640px) {
    .pair { grid-template-columns: 1fr 17rem; }
  }
</style>
