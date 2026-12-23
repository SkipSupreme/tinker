<script lang="ts">
  /**
   * The same table twice. One was counted. The other is a network with one layer, trained in
   * the browser by gradient descent on the same million pairs, and you slide along its training.
   */
  import { onMount } from 'svelte';
  import { boxMuller, seededRng } from '../../lib/m18/engine/rng';
  import { VOCAB, nameOf } from '../../lib/m18/text';
  import Letter from '../m14/Letter.svelte';
  import LetterGrid from '../m14/LetterGrid.svelte';
  import { percent, ranked } from '../m14/letters';
  import { COUNTS, TIMES, idOf } from '../m14/letter-pairs';

  const V = VOCAB.length;
  const PAIRS = TIMES.reduce((a, b) => a + b, 0);
  const counted = COUNTS.map((row, i) => row.map((n) => n / TIMES[i]));
  /** What the counted table scores on the text it was counted from. No table of pairs can score lower on it. */
  const BEST = -COUNTS.flatMap((row, i) => row.map((n, j) => (n ? n * Math.log(counted[i][j]) : 0))).reduce((a, b) => a + b, 0) / PAIRS;

  // The picture has the small letters and the space. All 65 characters get trained.
  const along = [' ', ...'abcdefghijklmnopqrstuvwxyz'].map(idOf);
  /** The ones it sees most often are at the top. */
  const down = [...along].sort((a, b) => TIMES[b] - TIMES[a]);

  const STOPS = [0, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
  const RATE = 50;

  const softmax = (scores: Float64Array): number[] => {
    const powers = Array.from(scores, Math.exp);
    const total = powers.reduce((a, b) => a + b, 0);
    return powers.map((e) => e / total);
  };

  /** Training stops here for a look. The first one is there from the start, and the rest follow in a moment. */
  let looks = $state.raw<{ chances: number[][]; loss: number }[]>([]);
  onMount(() => {
    let stopped = false;
    const dice = seededRng('tinker');
    const W = COUNTS.map((row) => Float64Array.from(row, () => 0.02 * boxMuller(dice)[0]));
    let step = 0;

    function look(): void {
      const chances = W.map(softmax);
      const loss = -COUNTS.reduce((sum, row, i) => row.reduce((s, n, j) => (n ? s + n * Math.log(chances[i][j]) : s), sum), 0) / PAIRS;
      looks = [...looks, { chances, loss }];
    }
    function train(): void {
      for (const [i, scores] of W.entries()) {
        const p = softmax(scores);
        // The slope of the loss for a score is p - y, averaged over every pair in the text.
        for (let j = 0; j < V; j++) scores[j] -= (RATE * (TIMES[i] * p[j] - COUNTS[i][j])) / PAIRS;
      }
      step++;
    }
    function goOn(): void {
      if (stopped) return;
      const next = STOPS[looks.length];
      for (let i = 0; i < 40 && step < next; i++) train();
      if (step === next) look();
      if (looks.length < STOPS.length) setTimeout(goOn);
    }
    goOn();
    return () => (stopped = true);
  });

  let at = $state(0);
  let row = $state(0);
  const now = $derived(looks[at] ?? looks.at(-1));
  const picked = $derived(down[row]);
  /** The letter that follows most often in the counts. */
  const favorite = $derived(ranked(COUNTS[picked])[0]);
  const names = (ids: number[]) => ids.map(nameOf);
</script>

<div class="widget">
  <p class="try">The network in red has learned nothing yet. Slide to train it. Which rows does it get first, and which come last?</p>

  <div class="two">
    <figure>
      <figcaption>Counted</figcaption>
      <LetterGrid down={names(down)} along={names(along)} bind:row shade={(i, j) => Math.sqrt(counted[down[i]][along[j]])} label="Counted chances. The letters that come up most often are at the top." />
    </figure>
    <figure class="learned">
      <figcaption>Learned</figcaption>
      <LetterGrid down={names(down)} along={names(along)} bind:row ink="var(--ink-red)" shade={(i, j) => (now ? Math.sqrt(now.chances[down[i]][along[j]]) : 0)} label="The network's chances after {STOPS[at]} steps of training" />
    </figure>
  </div>

  <label class="train">
    <span>Steps of training <span class="now">{STOPS[at].toLocaleString('en-US')}</span></span>
    <input type="range" min="0" max={STOPS.length - 1} bind:value={at} aria-valuetext="{STOPS[at]} steps" />
  </label>

  <div class="says" role="status">
    {#if at >= looks.length}
      <p>It's still training. This takes a moment.</p>
    {:else}
      <p>Its loss is <strong>{looks[at].loss.toFixed(2)}</strong>. The counted table scores {BEST.toFixed(2)}, and on this text no table of pairs can do better.</p>
      <p>
        <Letter is={VOCAB[picked]} first /> comes up {TIMES[picked].toLocaleString('en-US')} times. Next comes <Letter is={VOCAB[favorite]} />
        {percent(counted[picked][favorite])} of the time, and the network says <span class="red">{percent(looks[at].chances[picked][favorite])}</span>.
      </p>
    {/if}
  </div>
  <label class="pick">
    <span>Compare the row of <b>{nameOf(picked)}</b></span>
    <input type="range" min="0" max={down.length - 1} bind:value={row} aria-label="Which row to compare" aria-valuetext={nameOf(picked)} />
  </label>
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
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(17rem, 100%), 1fr)); gap: 1rem 1.5rem; }
  figure { min-width: 0; margin: 0; }
  figcaption { margin-bottom: 0.25rem; font-weight: 600; color: var(--ink-sea-text); }
  .learned figcaption { color: var(--ink-red-text); }
  .train { display: grid; font-weight: 600; }
  .train > span { display: flex; justify-content: space-between; }
  .now { font-weight: 400; font-variant-numeric: tabular-nums; }
  .says { display: grid; gap: 0.4rem; }
  .red { color: var(--ink-red-text); font-weight: 600; }
  b { font-family: var(--font-mono); }
  .pick { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 1rem; }
</style>
