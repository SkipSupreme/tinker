<script lang="ts">
  /**
   * The model from the end of the course, reading one line of Shakespeare it
   * never trained on. Go along the line, and see how surprised it is by each
   * character and how many equal choices that comes to on average.
   */
  import { Tex } from 'svelte-mafs';

  /**
   * The line is from The Tempest. With each character comes the probability our
   * recorded model gave it, and the character it gave the most to. It had the
   * 64 characters before each one to go on.
   */
  const LINE: [is: string, p: number, favorite: string][] = [
    ['I', 0.108, 'T'], ['n', 0.223, ' '], ['t', 0.0819, ' '], ['o', 0.271, 'i'], [' ', 0.434, ' '],
    ['s', 0.0721, 't'], ['o', 0.215, 'o'], ['m', 0.214, ' '], ['e', 0.784, 'e'], ['t', 0.0531, ' '], ['h', 0.223, 'h'], ['i', 0.182, 'e'], ['n', 0.922, 'n'], ['g', 0.897, 'g'], [' ', 0.791, ' '],
    ['r', 0.00933, 't'], ['i', 0.157, 'e'], ['c', 0.0911, 'g'], ['h', 0.215, 'k'], [' ', 0.57, ' '],
    ['a', 0.0883, 't'], ['n', 0.175, ' '], ['d', 0.623, 'd'], [' ', 0.929, ' '],
    ['s', 0.0533, 't'], ['t', 0.13, 'o'], ['r', 0.28, 'a'], ['a', 0.24, 'u'], ['n', 0.268, 'i'], ['g', 0.714, 'g'], ['e', 0.71, 'e'], ['.', 0.0369, ' '],
  ];
  const nats = LINE.map(([, p]) => -Math.log(p));
  const TOP = 5;

  let at = $state(0);
  const [is, p, favorite] = $derived(LINE[at]);
  const average = $derived(nats.slice(0, at + 1).reduce((a, b) => a + b, 0) / (at + 1));
  const perplexity = $derived(Math.exp(average));

  function jump(event: MouseEvent & { currentTarget: HTMLElement }): void {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    at = Math.min(LINE.length - 1, Math.max(0, Math.floor((LINE.length * (event.clientX - left)) / width)));
  }

  const show = (c: string): string => (c === ' ' ? '␣' : c);
  /** As many boxes as there are choices. The last one is only part of a box. */
  const choices = $derived(Array.from({ length: Math.ceil(perplexity) }, (_, i) => Math.min(1, perplexity - i)));
</script>

<div class="widget">
  <p class="try">Our finished model is reading a line it has never seen. Go along it. Where does the model get stuck?</p>

  <div class="stage">
    <!-- The slider underneath does the same for a keyboard and a thumb. -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="chart" aria-hidden="true" style:--count={LINE.length} onclick={jump}>
      <span class="axis">nats</span>
      {#each LINE as [c], i (i)}
        <span class={['bar', { read: i < at, now: i === at }]}><i style:height="{(100 * nats[i]) / TOP}%"></i><b>{show(c)}</b></span>
      {/each}
      <span class="line" style:bottom="calc(1.6rem + (100% - 1.6rem) * {average / TOP})" style:width="{(100 * (at + 1)) / LINE.length}%"></span>
    </div>
    <input type="range" min="0" max={LINE.length - 1} bind:value={at} aria-label="How far it has read" aria-valuetext="{is === ' ' ? 'a space' : is}, character {at + 1} of {LINE.length}" />
  </div>

  <div class="says" role="status">
    <p>
      It gave <code>{show(is)}</code> a probability of <span class="number">{p}</span>, so it was <span class="number">{nats[at].toFixed(2)}</span> nats surprised.
      {#if favorite === is}That was its favorite.{:else}Its favorite was <code>{show(favorite)}</code>.{/if}
    </p>
    <p>
      The dashed line is the average so far, <span class="number">{average.toFixed(2)}</span> nats. That's like choosing between
      <Tex math={`e^{${average.toFixed(2)}} \\approx ${perplexity.toFixed(1)}`} /> equally likely characters.
    </p>
  </div>
  <div class="choices" aria-hidden="true">{#each choices as full, i (i)}<i style:--full="{100 * full}%"></i>{/each}</div>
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

  .stage { display: grid; gap: 0.25rem; padding: 0.75rem 0.5rem 0.5rem; border-radius: var(--radius-lg); background: var(--demo-stage); }
  .chart { position: relative; display: grid; grid-template-columns: repeat(var(--count), minmax(0, 1fr)); height: 13rem; cursor: pointer; }
  .axis { position: absolute; top: 0; right: 0.25rem; font-size: 0.8125rem; color: var(--site-fg-muted); }
  .bar { display: grid; grid-template-rows: minmax(0, 1fr) 1.6rem; align-items: end; justify-items: center; color: var(--site-fg-muted); }
  .chart b { font-family: var(--font-mono); font-size: clamp(0.75rem, 2vw, 1rem); font-weight: 400; }
  .chart i { width: 70%; min-height: 1px; border-radius: 2px 2px 0 0; background: color-mix(in srgb, var(--ink-sea) 25%, transparent); }
  .read, .now { color: var(--site-fg); }
  .chart .read i { background: var(--ink-sea); }
  .chart .now i { background: var(--ink-orange); }
  .chart .now b { border-radius: 3px; background: var(--ink-orange-text); color: var(--on-ink); font-weight: 700; }
  .line { position: absolute; left: 0; border-top: 2px dashed var(--site-fg); }
  .stage input { width: 100%; }

  .says { display: grid; gap: 0.5rem; }
  /* On a whole sentence, Safari would let the words creep into whatever comes after them. */
  .number { font-variant-numeric: tabular-nums; }
  .choices { display: flex; flex-wrap: wrap; gap: 0.25rem; }
  .choices i { width: 1.15rem; height: 1.15rem; border: 1.5px solid var(--ink-sea); border-radius: 3px; background: linear-gradient(90deg, var(--ink-sea) var(--full), transparent var(--full)); }
</style>
