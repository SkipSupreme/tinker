<script lang="ts">
  /**
   * What a classifier is scored on, in three parts.
   *   loss     say which letter came next: only its own −ln p survives the sum
   *   softmax  five scores become five probabilities
   *   push     p − y says how hard each score gets pushed, and a step moves it by exactly that
   */
  import { Tex } from 'svelte-mafs';
  import { clamp, fmt } from './row-vectors';
  import { softmax } from './surprise';

  type Show = 'loss' | 'softmax' | 'push';
  const { show = 'loss' }: { show?: Show } = $props();
  const uid = $props.id();

  const LETTERS = ['e', 'a', 'i', 'o', 'y'];
  /** How many words in tiny Shakespeare start with "th" and then one of these. It's 97% of the words that start with "th". */
  const COUNTS = [10155, 3272, 2227, 1974, 1113];
  const SHARES = COUNTS.map((n) => n / COUNTS.reduce((a, b) => a + b, 0));

  // svelte-ignore state_referenced_locally
  let right = $state(show === 'push' ? 4 : 0);
  const y = $derived(LETTERS.map((_, i) => (i === right ? 1 : 0)));

  // --- loss
  /** Which share each letter has. Shuffling hands the wrong letters each other's. */
  let order = $state([0, 1, 2, 3, 4]);

  // --- softmax and push
  const [LOW, HIGH] = [-3, 6];
  const START = { loss: [], softmax: [2, 1, 0.5, 0, -1], push: [3, 1, 0, 0, -1] };
  // svelte-ignore state_referenced_locally
  let scores = $state([...START[show]]);
  const isMoved = $derived(scores.some((z, i) => z !== START[show][i]));

  const p = $derived(show === 'loss' ? order.map((i) => SHARES[i]) : softmax(scores));
  const loss = $derived(-Math.log(p[right]));
  /** The loss before the last step. */
  let before = $state<number>();

  function shuffleWrong(): void {
    const wrong = order.filter((_, i) => i !== right);
    const moved = [...wrong.slice(1), wrong[0]];
    order = order.map((share, i) => (i === right ? share : moved.shift()!));
  }

  function step(): void {
    before = loss;
    scores = scores.map((z, i) => clamp(z - (p[i] - y[i]), LOW, HIGH));
  }

  function startOver(): void {
    scores = [...START[show]];
    before = undefined;
  }

  /** Softmax never says exactly 0 or 1, so neither should the rounding. */
  const chance = (n: number): string => n.toFixed(n < 0.01 || n > 0.99 ? 4 : 3);
  const signed = (n: number): string => (n > 0 ? '+' : '') + fmt(n, Math.abs(n) < 0.01 ? 4 : 3);
  /** How far along its track a slider's thumb is. The thumb is 20px wide. */
  const thumbAt = (z: number): string => `calc(10px + (100% - 20px) * ${(z - LOW) / (HIGH - LOW)})`;
</script>

{#snippet letter(i: number)}
  <span class="word">th<b>{LETTERS[i]}</b></span>
{/snippet}

<div class="widget">
  <p class="try">
    {#if show === 'loss'}
      The model has read <code>th</code>. Pick the letter that comes next. Which numbers end up in the loss?
    {:else if show === 'softmax'}
      Drag the scores and make <code>tho</code> the favorite. Then add 1 to every score.
    {:else}
      The model bet on <code>the</code>, and <code>thy</code> came. Take a few steps and watch the pushes.
    {/if}
  </p>

  {#if show === 'loss'}
    <table>
      <thead>
        <tr><th scope="col">next</th><th scope="col"><Tex math="p" /></th><th scope="col"><Tex math="-\ln p" /></th><th scope="col"><Tex math="y" /></th><th scope="col"><Tex math="-y \ln p" /></th></tr>
      </thead>
      <tbody>
        {#each LETTERS as name, i (name)}
          <tr class={{ right: i === right }}>
            <th scope="row"><label><input type="radio" name="{uid}-next" value={i} bind:group={right} />{@render letter(i)}</label></th>
            <td class="bar"><i style:width="{100 * p[i]}%"></i><span>{chance(p[i])}</span></td>
            <td>{(-Math.log(p[i])).toFixed(2)}</td>
            <td>{y[i]}</td>
            <td class="kept">{i === right ? loss.toFixed(2) : 0}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <div class="rows {show}">
      <div class="row head" aria-hidden="true">
        <span></span><span class="slot"></span>
        {#if show === 'softmax'}<Tex math="z" /><Tex math="e^z" /><Tex math="p" />{:else}<Tex math="p" /><Tex math="y" /><Tex math="p - y" />{/if}
      </div>
      {#each LETTERS as name, i (name)}
        <div class="row">
          {#if show === 'push'}
            <label><input type="radio" name="{uid}-next" value={i} bind:group={right} onchange={() => (before = undefined)} />{@render letter(i)}</label>
          {:else}
            {@render letter(i)}
          {/if}
          <span class="slot">
            {#if show === 'push'}
              {@const to = clamp(scores[i] - (p[i] - y[i]), LOW, HIGH)}
              <i class={['push', to < scores[i] ? 'down' : 'up']} style:left={thumbAt(Math.min(scores[i], to))} style:width="calc((100% - 20px) * {Math.abs(to - scores[i]) / (HIGH - LOW)})"></i>
            {/if}
            <input type="range" min={LOW} max={HIGH} step="0.01" bind:value={scores[i]} oninput={() => (before = undefined)} aria-label="Score of {name}" aria-valuetext={fmt(scores[i], 1)} />
          </span>
          {#if show === 'softmax'}
            <span>{fmt(scores[i], 1)}</span>
            <span>{Math.exp(scores[i]).toFixed(2)}</span>
          {:else}
            <span>{chance(p[i])}</span>
            <span>{y[i]}</span>
          {/if}
          {#if show === 'softmax'}
            <span class="bar"><i style:width="{100 * p[i]}%"></i><span>{chance(p[i])}</span></span>
          {:else}
            <strong class={p[i] < y[i] ? 'raise' : 'lower'}>{signed(p[i] - y[i])}</strong>
          {/if}
        </div>
      {/each}
      {#if show === 'softmax'}
        <div class="row total">
          <span>total</span><span class="slot"></span><span></span>
          <span>{scores.reduce((sum, z) => sum + Math.exp(z), 0).toFixed(2)}</span>
          <span>1</span>
        </div>
      {/if}
    </div>
  {/if}

  <div class="bottom">
    {#if show === 'loss'}
      <p class="says" role="status">The loss is <strong>{loss.toFixed(2)} nats</strong>, whatever the other four are.</p>
      <button type="button" class="button plain" onclick={shuffleWrong}>Shuffle the other four</button>
    {:else if show === 'softmax'}
      <button type="button" class="button plain" disabled={Math.max(...scores) > HIGH - 1} onclick={() => (scores = scores.map((z) => z + 1))}>Add 1 to every score</button>
      <button type="button" class="button quiet" disabled={!isMoved} onclick={startOver}>Start over</button>
    {:else}
      <p class="says" role="status">The loss is <strong>{loss.toFixed(2)} nats</strong>.{#if before !== undefined}{' '}Before that step it was {before.toFixed(2)}.{/if}</p>
      <button type="button" class="button plain" onclick={step}>Take a step</button>
      <button type="button" class="button quiet" disabled={!isMoved} onclick={startOver}>Start over</button>
    {/if}
  </div>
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
  .word { font-family: var(--font-mono); white-space: nowrap; }
  .word b { color: var(--ink-sea-text); }
  label { display: flex; align-items: center; gap: 0.5rem; min-height: 44px; cursor: pointer; }
  input[type='radio'] { flex: none; width: 18px; height: 18px; margin: 0; accent-color: var(--ink-orange); }

  table, .rows { border-radius: var(--radius-lg); background: var(--demo-stage); font-variant-numeric: tabular-nums; }
  table { display: table; width: 100%; margin: 0; border-collapse: collapse; }
  th, td { padding: 0 0.5rem; border: 0; text-align: right; font-weight: 400; }
  thead th { height: 2.5rem; white-space: nowrap; }
  th:first-child { padding-left: 0.9rem; text-align: left; }
  td:last-child, thead th:last-child { padding-right: 0.9rem; }
  tr:last-child > * { padding-bottom: 0.4rem; }
  .kept { color: var(--site-fg-muted); }
  .right .kept { color: var(--ink-red-text); font-weight: 700; }

  .bar { white-space: nowrap; }
  .bar i { display: inline-block; height: 0.7rem; margin-right: 0.5rem; border-radius: 2px; background: var(--ink-sea); }
  td.bar { width: 42%; }
  td.bar i { max-width: calc(100% - 3.75rem); }

  .rows { padding: 0.5rem 0.9rem; }
  .row { display: grid; grid-template-columns: 5.25rem minmax(0, 1fr) 4rem 4.25rem 8.5rem; align-items: center; gap: 0 0.75rem; min-height: 44px; text-align: right; }
  .push .row { grid-template-columns: 5.25rem minmax(0, 1fr) 4rem 1.5rem 4.25rem; }
  .row > :first-child { text-align: left; }
  .head { min-height: 2.25rem; }
  .slot { position: relative; display: block; }
  .slot input { position: relative; display: block; width: 100%; }
  .total { border-top: 1px solid var(--demo-card-border); }
  .row .bar { display: flex; align-items: center; justify-content: flex-end; }
  .row .bar i { flex: 0 1 auto; }
  .row .bar span { flex: none; width: 3.25rem; }
  .raise { color: var(--ink-teal-text); }
  .lower { color: var(--ink-red-text); }
  /* From where the score is to where the next step puts it. */
  .slot .push { position: absolute; top: calc(50% - 4px); height: 8px; }
  .up { background: var(--ink-teal); }
  .down { background: var(--ink-red); }

  .bottom { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1.25rem; }
  .says { flex: 1 1 16rem; font-variant-numeric: tabular-nums; }

  @media (max-width: 560px) {
    th, td { padding: 0 0.3rem; }
    td.bar { width: auto; }
    td.bar i { display: none; }
    .row { grid-template-columns: minmax(0, 1fr) 3rem 4rem 3.5rem; padding: 0.25rem 0; }
    .push .row { grid-template-columns: minmax(0, 1fr) 3.5rem 1.5rem 4rem; }
    .slot { grid-row: 2; grid-column: 1 / -1; }
    .head .slot, .total .slot { display: none; }
  }
  @media (max-width: 340px) {
    th, td { padding: 0 0.2rem; }
    .row .bar i { display: none; }
    .row .bar span { width: auto; }
  }
</style>
