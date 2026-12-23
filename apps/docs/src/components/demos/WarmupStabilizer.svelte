<script lang="ts">
  /**
   * The model from the end of the course, with three parts to switch off. Each of the eight
   * combinations was really trained, from the same starting draws on the same text.
   */
  import LossChart from '../m18/LossChart.svelte';
  import { fmt } from './row-vectors';
  import { drawn, ending, heldOut, highest } from './run-chart';
  import { RUNS, type RunName } from './training-runs';

  type Part = 'shortcuts' | 'norm' | 'warmup';
  const PARTS: { part: Part; name: string }[] = [
    { part: 'shortcuts', name: 'Shortcuts' },
    { part: 'norm', name: 'LayerNorm' },
    { part: 'warmup', name: 'Warmup' },
  ];
  /** By what is left in, first letters in the order of PARTS. */
  const TRAINED: Record<string, RunName> = {
    snw: 'full',
    sn: 'fullCold',
    sw: 'noNorm',
    s: 'noNormCold',
    nw: 'noShortcut',
    n: 'noShortcutCold',
    w: 'neither',
    '': 'neitherCold',
  };
  /** What a model scores that knows how common each letter is and nothing else. */
  const LETTERS = 3.35;
  const BLIND = Math.log(65);

  let has = $state<Record<Part, boolean>>({ shortcuts: true, norm: true, warmup: true });

  const run = $derived(RUNS[TRAINED[PARTS.map(({ part }) => (has[part] ? part[0] : '')).join('')]]);
  const isWhole = $derived(run === RUNS.full);
  const end = $derived(ending(run) ?? NaN);
  const says = $derived(fmt(end, 2));
  const WHOLE = fmt(ending(RUNS.full) ?? NaN, 2);
  const isBlind = $derived(end > BLIND - 0.1);
  const isLetters = $derived(!isBlind && end > LETTERS - 0.1);
  const top = $derived(Math.max(4.4, highest(run)) + 0.2);
</script>

<div class="widget">
  <p class="try">Take this model apart, one part at a time. Which part can it not do without?</p>

  <div class="parts">
    {#each PARTS as { part, name } (part)}
      <div class="part" role="group" aria-label={name}>
        <span>{name}</span>
        <button type="button" aria-pressed={has[part]} onclick={() => (has[part] = true)}>On</button>
        <button type="button" aria-pressed={!has[part]} onclick={() => (has[part] = false)}>Off</button>
      </div>
    {/each}
  </div>

  <div>
    <LossChart
      label="The loss while training, which ends at {says} on held-out text"
      lines={[...(isWhole ? [] : [{ values: drawn(RUNS.full, top), color: 'var(--site-fg-muted)', faint: true }]), { values: drawn(run, top), color: 'var(--ink-sea)' }]}
      steps={run.steps}
      dots={heldOut(run)}
      marks={[
        // The dots would cover the name of a line they sit on. The sentence below says it instead.
        { loss: BLIND, name: isBlind ? '' : 'guessing at random' },
        { loss: LETTERS, name: isLetters ? '' : 'knowing which letters are common', short: isLetters ? '' : 'letters only' },
      ]}
      low={1.4}
      high={top}
      height={260}
    />
    <ul class="legend">
      <li><i class="line"></i>loss while training</li>
      <li><i class="spot"></i>loss on text it never trains on</li>
      {#if !isWhole}<li><i class="line grey"></i>the complete model</li>{/if}
    </ul>
  </div>

  <p class="status" role="status">
    <strong>It ends at {says}{isWhole ? '' : says === WHOLE ? ', and so does the complete model' : `, and the complete model at ${WHOLE}`}.</strong>
    {#if isBlind}
      That's a blind guess. It never learned a thing.
    {:else if isLetters}
      It knows how common each letter is, and that's about all it knows.
    {/if}
  </p>
</div>

<style>
  /* One column that never asks how wide its content is. Safari measures that once and keeps the answer, even when the words change. */
  .widget {
    display: grid;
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

  .parts { display: grid; gap: 0.6rem; }
  .part { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
  .part span { flex: 0 0 6rem; }
  button {
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  button:hover { border-color: var(--river); }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .legend { display: flex; flex-wrap: wrap; gap: 0.25rem 1.25rem; margin: 0.5rem 0 0; padding: 0; list-style: none; font-size: 0.9rem; color: var(--site-fg-muted); }
  .legend li { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  .line { width: 18px; height: 3px; border-radius: 2px; background: var(--ink-sea); }
  .grey { background: var(--site-fg-muted); opacity: 0.55; }
  .spot { width: 9px; height: 9px; border-radius: 50%; background: var(--ink-teal); }
  .status { min-height: 3.2em; line-height: 1.6; }

  @media (max-width: 30rem) {
    .part span { flex-basis: 100%; }
  }
</style>
