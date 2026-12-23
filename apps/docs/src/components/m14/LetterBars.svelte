<script lang="ts">
  /** How likely each of the 65 characters is to come next, the likeliest first. As many bars as fit. */
  import { nameOf } from '../../lib/m18/text';
  import { percent, ranked } from './letters';

  interface Props {
    /** One for each character, in the order of VOCAB. */
    chances: readonly number[];
    /** Another answer to compare with, drawn as dashed outlines. */
    outline?: readonly number[];
    /** Which characters to show first. */
    order?: readonly number[];
    /** The character that was picked. */
    picked?: number;
    ink?: 'sea' | 'red';
    /** The chance that fills the whole height. */
    top?: number;
    /** What it's a picture of, for a screen reader. */
    label: string;
  }
  let { chances, outline, order = ranked(chances), picked = -1, ink = 'sea', top = 1, label }: Props = $props();

  let width = $state(640);
  const shown = $derived(order.slice(0, Math.max(6, Math.floor(width / 34))).filter((id) => chances[id] || outline?.[id]));
  const words = $derived(shown.slice(0, 5).map((id) => `${nameOf(id)} ${percent(chances[id])}`).join(', '));
  /** Too small for a number, it gets none. */
  const short = (p: number): string => (p < 0.0005 ? '' : p < 0.095 ? `${(100 * p).toFixed(1)}%` : percent(p));
</script>

<div class="bars {ink}" bind:clientWidth={width} role="img" aria-label="{label}: {words}">
  {#each shown as id (id)}
    <span class={{ picked: id === picked, never: !chances[id] }}>
      <i style:height="{(100 * chances[id]) / top}%"></i>
      {#if outline?.[id]}<u style:height="{(100 * outline[id]) / top}%"></u>{/if}
      <small style:bottom="{(100 * Math.max(chances[id], outline?.[id] ?? 0)) / top}%">{short(chances[id])}</small>
      <b>{nameOf(id)}</b>
    </span>
  {/each}
</div>

<style>
  .bars { display: flex; box-sizing: border-box; height: 11rem; padding: 1.4rem 0 1.7rem; }
  span { position: relative; flex: 0 1 4rem; }
  i, u { position: absolute; bottom: 0; left: 14%; right: 14%; border-radius: 3px 3px 0 0; }
  i { min-height: 1px; background: var(--ink); }
  .sea { --ink: var(--ink-sea); --number: var(--ink-sea-text); }
  .red { --ink: var(--ink-red); --number: var(--ink-red-text); }
  .picked { --ink: var(--ink-orange); --number: var(--ink-orange-text); }
  u { box-sizing: border-box; border: 1.5px dashed var(--site-fg-muted); border-bottom: 0; }
  /* It can end up on top of an outline, so its color says that it belongs to the bar. */
  small { position: absolute; left: 50%; transform: translateX(-50%); font-size: 0.75rem; line-height: 1.5; font-variant-numeric: tabular-nums; color: var(--number); }
  b { position: absolute; top: 100%; left: 50%; transform: translateX(-50%); font-family: var(--font-mono); font-size: 1rem; line-height: 1.6; }
  .never { color: var(--site-fg-muted); }
  .picked b { padding: 0 0.35em; border-radius: 3px; background: var(--ink-orange-text); color: var(--on-ink); }
</style>
