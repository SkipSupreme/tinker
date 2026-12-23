<script lang="ts">
  import { fmt } from './row-vectors';

  // A hundred thousand people, so every count below is a whole number of them.
  const PEOPLE = 100_000;
  const RARITIES = [1000, 500, 200, 100, 50, 20, 10, 5, 2];

  let rarity = $state(3);
  /** Out of every 100 sick people, and out of every 100 well ones, how many the test flags. */
  let caught = $state(99);
  let falseAlarms = $state(1);

  const sick = $derived(PEOPLE / RARITIES[rarity]);
  const well = $derived(PEOPLE - sick);
  const sickFlagged = $derived((sick * caught) / 100);
  const wellFlagged = $derived((well * falseAlarms) / 100);
  const flagged = $derived(sickFlagged + wellFlagged);
  const posterior = $derived((100 * sickFlagged) / flagged);

  // The picture is 50 by 20 squares of 100 people each, filled a row at a time.
  const COLUMNS = 50;
  const ROWS = 20;
  function squares(from: number, to: number): string {
    let d = '';
    for (let row = 0; row < ROWS; row++) {
      const left = Math.max(0, from / 100 - row * COLUMNS);
      const right = Math.min(COLUMNS, to / 100 - row * COLUMNS);
      if (right > left) d += `M${left} ${row}H${right}V${row + 1}H${left}Z`;
    }
    return d;
  }
  const GAPS =
    Array.from({ length: COLUMNS + 1 }, (_, i) => `M${i} 0V${ROWS}`).join('') + Array.from({ length: ROWS + 1 }, (_, i) => `M0 ${i}H${COLUMNS}`).join('');

  const count = (n: number) => n.toLocaleString('en-US');
</script>

<div class="widget">
  <p class="try">Make the illness rarer. How much does a positive test still tell you?</p>

  <div class="sliders">
    <label><span>1 in <b>{count(RARITIES[rarity])}</b> is sick</span><input type="range" min="0" max={RARITIES.length - 1} bind:value={rarity} aria-valuetext={`1 in ${RARITIES[rarity]}`} /></label>
    <label><span>Flags <b>{caught}%</b> of the sick</span><input type="range" min="0" max="100" bind:value={caught} /></label>
    <label><span>Flags <b>{falseAlarms}%</b> of the well</span><input type="range" min="0" max="100" bind:value={falseAlarms} /></label>
  </div>

  <svg viewBox="0 0 {COLUMNS} {ROWS}" role="img" aria-label="{count(PEOPLE)} people. Each square is 100 of them.">
    <path d={squares(0, sickFlagged)} class="sick" />
    <path d={squares(sickFlagged, sick)} class="sick faint" />
    <path d={squares(sick, sick + wellFlagged)} class="well" />
    <path d={squares(sick + wellFlagged, PEOPLE)} class="well faint" />
    <path d={GAPS} class="gaps" />
  </svg>

  <div class="positives">
    <p>Everyone who tests positive</p>
    <div class="bar" aria-hidden="true">
      {#if flagged > 0}<span class="sick" style:flex-grow={sickFlagged}></span><span class="well" style:flex-grow={wellFlagged}></span>{/if}
    </div>
    <p role="status">
      {#if flagged > 0}
        {count(sickFlagged)} of these {count(flagged)} people {sickFlagged === 1 ? 'is' : 'are'} sick. That's <strong>{fmt(posterior)}%</strong>.
      {:else}
        Nobody tests positive, so there is nobody to ask about.
      {/if}
    </p>
  </div>

  <table>
    <thead>
      <tr><td></td><th scope="col">positive</th><th scope="col">negative</th></tr>
    </thead>
    <tbody>
      <tr class="sick">
        <th scope="row">{count(sick)} sick</th>
        <td><i></i>{count(sickFlagged)}</td>
        <td><i class="faint"></i>{count(sick - sickFlagged)}</td>
      </tr>
      <tr class="well">
        <th scope="row">{count(well)} well</th>
        <td><i></i>{count(wellFlagged)}</td>
        <td><i class="faint"></i>{count(well - wellFlagged)}</td>
      </tr>
    </tbody>
  </table>
  <p class="note">Each square is 100 people.</p>
</div>

<style>
  .widget {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.9rem;
    padding: clamp(0.9rem, 2.5vw, 1.4rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
    font-variant-numeric: tabular-nums;
  }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .sliders label { display: grid; grid-template-columns: 11.5rem minmax(0, 1fr); align-items: center; }

  .sick { --ink: var(--ink-red); --words: var(--ink-red-text); }
  .well { --ink: var(--ink-sea); --words: var(--ink-sea-text); }
  .faint { opacity: 0.25; }
  svg { width: 100%; }
  path { fill: var(--ink); }
  .gaps { fill: none; stroke: var(--demo-card); stroke-width: 0.18; }

  .positives { display: grid; gap: 0.3rem; }
  .bar { display: flex; gap: 2px; height: 2rem; overflow: hidden; border-radius: var(--radius-md); background: var(--demo-stage); }
  .bar span { flex-basis: 0; background: var(--ink); }
  strong { font-size: 1.6rem; line-height: 1.2; }

  /* The lessons style every table. This one is laid out like the bar above it. */
  .widget table { display: table; width: 100%; margin: 0; }
  .widget :is(th, td) { padding: 0.35rem 0; font-weight: 600; text-align: right; }
  .widget :is(th, td):first-child { text-align: left; }
  .widget thead th { font-weight: 400; color: var(--site-fg-muted); }
  tbody :is(th, td) { color: var(--words); white-space: nowrap; }
  i { display: inline-block; width: 0.7em; height: 0.7em; margin-right: 0.4em; border-radius: 2px; background: var(--ink); }
  .note { font-size: 0.875rem; color: var(--site-fg-muted); }
</style>
