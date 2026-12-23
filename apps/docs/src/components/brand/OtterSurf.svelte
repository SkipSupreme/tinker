<script lang="ts">
  /**
   * The home page hero: the otter surfs a wave, and the board is the tangent
   * line. Let go of it on a slope and it slides to the bottom, because it
   * accelerates by -gravity * slope. That is gradient descent with momentum.
   *
   * Everything is drawn around the valley where the otter comes to rest, and CSS
   * says where on the page that valley is. So the picture the server sends is
   * the right one on every screen, before any script has run.
   */
  import { onMount } from 'svelte';
  import { hop } from './hop';
  import OtterFigure from './OtterFigure.svelte';
  import { prefersStillness } from '../../lib/celebrate';
  import { eggs } from '../../lib/easterEggs.svelte';
  import { play } from '../../lib/sound';
  import { step, waveAt, type Rider, type Wave } from '../../lib/surf';

  let scene: HTMLDivElement;
  let valley: HTMLDivElement;
  let label: HTMLOutputElement;
  let figure: HTMLDivElement | undefined = $state();

  const WAVE: Wave = { length: 680, height: 42, origin: 0 };
  /** How far the water reaches on either side of the valley, enough for a screen 3,800px wide. */
  const SHORE = [-2760, 1080] as const;

  /** Lengths in the scene are pixels times this. Phones get a smaller scene. */
  let scale = 1;
  /** How far the otter may go. */
  let range = $state<[number, number]>([-240, 240]);
  let clock = $state(0);
  let rider = $state<Rider>({ x: 0, v: 0 });
  let held = $state(false);
  let slides = $state(0);
  let isLabelLeft = $state(false);
  let isStill = $state(false);

  const here = $derived(waveAt(WAVE, rider.x, clock));
  const angle = $derived((-Math.atan(here.slope) * 180) / Math.PI);
  const spoken = $derived(`slope ${here.slope.toFixed(2).replace('-0.00', '0.00').replace('-', '−')}`);

  function waterline(shift: number, lift: number): string {
    let d = `M${SHORE[0]} 400`;
    for (let x = SHORE[0]; x <= SHORE[1]; x += 20) d += `L${x} ${(-lift - waveAt(WAVE, x + shift, clock).height).toFixed(1)}`;
    return `${d}V400Z`;
  }
  const front = $derived(waterline(0, 0));
  const back = $derived(waterline(WAVE.length * 0.37, 16));

  /** Nothing here moves for longer than this by itself. */
  const AWAKE = 5000;
  let sleepsAt = 0;
  let frame = 0;
  let last = 0;
  /** Where a tap on the water sends it. */
  let goal: number | null = null;
  /** After a tap or an arrow key it stays for a moment, so that the slope can be read. */
  let quietUntil = 0;
  const HOLD = 1400;

  function wake(): void {
    if (isStill) return;
    last = performance.now();
    sleepsAt = last + AWAKE;
    frame ||= requestAnimationFrame(tick);
  }
  function tick(now: number): void {
    const dt = Math.min(0.032, Math.max(0, now - last) / 1000);
    last = now;
    // The water slows down before it stops.
    const pace = Math.max(0, Math.min(1, (sleepsAt - now) / 1500));
    clock += dt * pace;
    if (goal !== null) {
      const left = goal - rider.x;
      rider = { x: goal - left * Math.exp(-14 * dt), v: 0 };
      if (Math.abs(left) < 1) goal = null;
      quietUntil = now + HOLD;
    } else if (!held && now > quietUntil) rider = step(WAVE, rider, dt, clock, range);
    const isDone = pace === 0 && !held && now > quietUntil && Math.abs(rider.v) < 1 && Math.abs(here.slope) < 0.005;
    frame = isDone ? 0 : requestAnimationFrame(tick);
  }

  onMount(() => {
    isStill = prefersStillness();
    let page: [number, number] = [-300, 300];
    const measure = () => {
      const hero = scene.getBoundingClientRect();
      const at = valley.getBoundingClientRect();
      scale = at.width / 100;
      const inScene = (x: number) => (hero.left + x - at.left) / scale;
      page = [inScene(0), inScene(hero.width)];
      // On a wide screen the left half belongs to the headline.
      range = hero.width >= 900 ? [inScene(hero.width * 0.5), inScene(hero.width - 120)] : [inScene(84), inScene(hero.width - 84)];
      rider = { x: clamp(rider.x), v: rider.v };
    };
    // The label keeps its side until there is no room left for it there.
    const turnLabel = () => {
      const reach = label.offsetWidth + (scale < 1 ? 92 : 176);
      const fits = isLabelLeft ? rider.x - reach >= page[0] : rider.x + reach <= page[1];
      const wouldFit = isLabelLeft ? rider.x + reach <= page[1] : rider.x - reach >= page[0];
      if (!fits && wouldFit) isLabelLeft = !isLabelLeft;
    };
    $effect(() => {
      void rider.x;
      turnLabel();
    });
    const size = new ResizeObserver(measure);
    size.observe(scene);

    // A tap on the water sends the otter there, for whoever can't hold and drag.
    // The scene lets taps through to the words in front of it, so the hero has to listen.
    const hero = scene.offsetParent as HTMLElement;
    const call = (e: MouseEvent) => {
      if ((e.target as Element).closest('a, button, .otter-grip')) return;
      const at = valley.getBoundingClientRect();
      const [x, up] = [(e.clientX - at.left) / scale, (at.top - e.clientY) / scale];
      if (up > waveAt(WAVE, x, clock).height) return;
      slides += 1;
      if (isStill) rider = { x: clamp(x), v: 0 };
      else goal = clamp(x);
      wake();
    };
    hero.addEventListener('click', call);

    // It lay in the valley until now. Off it goes.
    if (!isStill) rider = { x: 0, v: 330 };
    wake();
    const quiet = eggs.listen(() => figure && hop(figure, 46));
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      hero.removeEventListener('click', call);
      quiet();
    };
  });

  let grabbedAt = { x: 0, offset: 0, moved: false, lastX: 0, lastT: 0 };
  const clamp = (x: number) => Math.min(range[1], Math.max(range[0], x));

  function grab(e: PointerEvent) {
    if (e.button !== 0) return;
    held = true;
    goal = null;
    const x = e.clientX / scale;
    grabbedAt = { x, offset: rider.x - x, moved: false, lastX: x, lastT: e.timeStamp };
    rider = { x: rider.x, v: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    wake();
  }
  function drag(e: PointerEvent) {
    if (!held) return;
    const x = e.clientX / scale;
    if (Math.abs(x - grabbedAt.x) * scale > 4) grabbedAt.moved = true;
    const dt = Math.max(8, e.timeStamp - grabbedAt.lastT) / 1000;
    const v = Math.max(-900, Math.min(900, (x - grabbedAt.lastX) / dt));
    grabbedAt.lastX = x;
    grabbedAt.lastT = e.timeStamp;
    rider = { x: clamp(x + grabbedAt.offset), v: isStill ? 0 : v * 0.5 };
    wake();
  }
  function release(e: PointerEvent) {
    if (!held) return;
    held = false;
    wake();
    if (grabbedAt.moved) slides += 1;
    else jump(e.currentTarget as HTMLElement);
  }
  /** The browser took the finger over to scroll the page, so it was neither a tap nor a drag. */
  function letGo() {
    held = false;
    rider = { x: rider.x, v: 0 };
    wake();
  }
  function jump(otter: HTMLElement) {
    play('jump');
    hop(otter, 46);
    wake();
  }
  function onkeydown(e: KeyboardEvent) {
    const dir = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (dir) {
      e.preventDefault();
      goal = null;
      quietUntil = performance.now() + HOLD;
      slides += 1;
      rider = { x: clamp(rider.x + dir * (e.shiftKey ? 60 : 14)), v: 0 };
      wake();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      jump(e.currentTarget as HTMLElement);
    }
  }
</script>

<div class="surf" bind:this={scene}>
  <div class="valley" bind:this={valley}>
    <svg class="water" width="1" height="1" aria-hidden="true">
      <path class="back" d={back} />
      <path class="front" d={front} />
    </svg>

    <div class="rider" style:transform="translate({rider.x}px, {-here.height}px) rotate({angle}deg)">
      <span class="line"></span>
      <svg class="board" viewBox="-150 -22 300 44" width="276" aria-hidden="true">
        <path class="deck" d="M-142 -15 C-96 0 96 0 146 -18 C138 6 90 16 0 16 C-90 16 -130 6 -142 -15 Z" />
        <path class="stripe" d="M-118 -3 C-70 8 70 8 124 -6" />
      </svg>
      <span class="grip"></span>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="otter-grip"
        class:held
        bind:this={figure}
        role="slider"
        tabindex="0"
        aria-label="Otter on a surfboard. Drag it, or use the arrow keys."
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(((rider.x - range[0]) / (range[1] - range[0])) * 100)}
        aria-valuetext={spoken}
        onpointerdown={grab}
        onpointermove={drag}
        onpointerup={release}
        onpointercancel={letGo}
        {onkeydown}
      >
        <OtterFigure height="300px" sizes="(min-width: 900px) 174px, 114px" shades={eggs.sunglasses} eager />
      </div>
      <output class="slope" class:left={isLabelLeft} bind:this={label} style:transform="rotate({-angle}deg)" aria-hidden="true">{spoken}</output>
    </div>
  </div>

  <p class="caption" aria-live="polite">
    {#if slides === 0}
      Drag the otter. The board is the tangent line.
    {:else if isStill}
      The number is the slope of the wave under the board. Neural networks learn by going down slopes like it.
    {:else}
      Let go on a slope and the otter slides to the bottom. Neural networks learn the same way.
    {/if}
  </p>
</div>

<style>
  .surf {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }
  /* The still water level at the bottom of a wave. The script measures its width to learn the scale. */
  .valley {
    --scale: 1;
    position: absolute;
    left: 72%;
    bottom: var(--depth);
    width: 100px;
    height: 0;
    transform: scale(var(--scale));
    transform-origin: 0 0;
  }
  .water {
    position: absolute;
    left: 0;
    top: 0;
    max-width: none;
    overflow: visible;
  }
  .back { fill: var(--river-foam); opacity: 0.55; }
  .front { fill: var(--water); }

  .rider {
    position: absolute;
    left: 0;
    top: 0;
    width: 0;
    height: 0;
  }
  .board {
    position: absolute;
    left: 0;
    top: 0;
    max-width: none;
    transform: translate(-50%, -62%);
    overflow: visible;
  }
  .deck { fill: var(--on-color-fg); stroke: var(--mascot-ink); stroke-width: 3; stroke-linejoin: round; }
  .stripe { fill: none; stroke: var(--ink-red); stroke-width: 5; stroke-linecap: round; }

  .otter-grip {
    position: absolute;
    left: 0;
    bottom: 5px;
    translate: -52% 0;
    transform-origin: 50% 100%;
    line-height: 0;
    cursor: grab;
    pointer-events: auto;
    touch-action: pan-y;
    border-radius: var(--radius-lg);
    -webkit-tap-highlight-color: transparent;
    user-select: none;
    -webkit-user-select: none;
  }
  .otter-grip.held { cursor: grabbing; }

  /* The marks and the words stay the same size when the scene is smaller. */
  .line {
    position: absolute;
    left: -230px;
    top: calc(-1px / var(--scale));
    width: 460px;
    height: calc(2px / var(--scale));
    background: linear-gradient(90deg, transparent, var(--ink-orange) 18%, var(--ink-orange) 82%, transparent);
  }
  .grip {
    position: absolute;
    left: calc(-7px / var(--scale));
    top: calc(-7px / var(--scale));
    width: calc(14px / var(--scale));
    height: calc(14px / var(--scale));
    border-radius: 50%;
    background: var(--ink-orange);
    border: calc(2px / var(--scale)) solid var(--on-color-fg);
    box-shadow: 0 0 0 calc(7px / var(--scale)) color-mix(in srgb, var(--ink-orange) 32%, transparent);
    box-sizing: border-box;
  }
  .slope {
    --away: 176px;
    position: absolute;
    left: var(--away);
    bottom: 16px;
    padding: 0.23em 0.68em;
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    border: 1px solid var(--site-border);
    font: 600 calc(0.88rem / var(--scale)) / 1.4 var(--font-body);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .slope.left { left: auto; right: var(--away); }
  .caption {
    position: absolute;
    left: 1.25rem;
    right: 1.25rem;
    bottom: 1.4rem;
    margin: 0;
    text-align: center;
    color: var(--on-color-fg);
    font-size: 1rem;
    text-wrap: balance;
  }
  @media (max-width: 899px) {
    .valley { --scale: 0.65; left: 50%; }
    /* In two lines, so that there is room for it on either side. */
    .slope { --away: 92px; bottom: 40px; width: min-content; border-radius: var(--radius-lg); line-height: 1.2; text-align: center; white-space: normal; }
    .caption { font-size: 0.95rem; bottom: 1.1rem; }
  }
</style>
