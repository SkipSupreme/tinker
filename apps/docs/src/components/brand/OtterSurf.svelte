<script lang="ts">
  /**
   * The home page hero: the otter surfs a wave, and the board is the tangent
   * line. Let go of it on a slope and it slides to the bottom, because it
   * accelerates by -gravity * slope. That is gradient descent with momentum.
   */
  import { onMount } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import OtterFigure from './OtterFigure.svelte';
  import { burst } from '../../lib/confetti';
  import { eggs } from '../../lib/easterEggs.svelte';
  import { play } from '../../lib/sound';
  import { waveAt, step, type Rider, type Wave } from '../../lib/surf';

  let scene: HTMLDivElement | undefined = $state();
  let figure: HTMLDivElement | undefined = $state();
  let width = $state(1200);
  let height = $state(420);
  let clock = $state(0);
  let rider = $state<Rider>({ x: 700, v: 0 });
  let held = $state(false);
  let slides = $state(0);

  const roomy = $derived(width >= 900);
  const wave = $derived<Wave>({
    length: roomy ? 680 : 440,
    height: roomy ? 42 : 28,
    // Valleys sit at the same x whatever the width, measured from here.
    origin: roomy ? width * 0.72 : width * 0.5,
  });
  const otterPx = $derived(roomy ? 300 : 196);
  const surface = $derived(height - (roomy ? 150 : 112));
  /** The label sits on whichever side has room for it. */
  const labelLeft = $derived(rider.x > width - (roomy ? 330 : 190));
  /** The otter stays out of the headline's half of the page. */
  const range = $derived<[number, number]>(roomy ? [width * 0.52, width - 120] : [96, width - 96]);

  const breath = $derived(prefersReducedMotion.current ? 0 : clock);
  const at = (x: number) => waveAt(wave, x, breath);
  const here = $derived(at(rider.x));
  const angle = $derived((-Math.atan(here.slope) * 180) / Math.PI);
  const spoken = $derived(`slope ${here.slope.toFixed(2).replace('-0.00', '0.00').replace('-', '−')}`);

  function waterline(shift: number, lift: number): string {
    let d = `M0 ${height}`;
    for (let x = 0; x <= width + 12; x += 12) d += `L${x} ${(surface - lift - at(x + shift).height).toFixed(1)}`;
    return `${d}L${width} ${height}Z`;
  }
  const front = $derived(waterline(0, 0));
  const back = $derived(waterline(wave.length * 0.37, 16));

  $effect(() => eggs.listen(() => figure && hop(figure)));

  onMount(() => {
    let placed = false;
    const size = new ResizeObserver(([entry]) => {
      const fromValley = rider.x - wave.origin;
      width = entry.contentRect.width;
      height = entry.contentRect.height;
      if (placed) rider = { x: clamp(wave.origin + fromValley), v: rider.v };
      // It rides in from the crest beside the valley it settles in.
      else if (!prefersReducedMotion.current) rider = { x: clamp(wave.origin + wave.length * 0.44), v: -60 };
      else rider = { x: wave.origin, v: 0 };
      placed = true;
    });
    size.observe(scene!);
    let visible = true;
    const watch = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
    watch.observe(scene!);

    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      if (!visible || document.hidden || prefersReducedMotion.current) return;
      clock += dt;
      if (!held && now > quietUntil) rider = step(wave, rider, dt, clock, range);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      watch.disconnect();
    };
  });

  // After an arrow key the otter holds still for a moment, so the slope can be read.
  let quietUntil = 0;
  let grabbedAt = { x: 0, offset: 0, moved: false, lastX: 0, lastT: 0 };
  const clamp = (x: number) => Math.min(range[1], Math.max(range[0], x));

  function grab(e: PointerEvent) {
    if (e.button !== 0) return;
    held = true;
    grabbedAt = { x: e.clientX, offset: rider.x - e.clientX, moved: false, lastX: e.clientX, lastT: e.timeStamp };
    rider = { x: rider.x, v: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function drag(e: PointerEvent) {
    if (!held) return;
    if (Math.abs(e.clientX - grabbedAt.x) > 4) grabbedAt.moved = true;
    const dt = Math.max(8, e.timeStamp - grabbedAt.lastT) / 1000;
    const v = Math.max(-900, Math.min(900, (e.clientX - grabbedAt.lastX) / dt));
    grabbedAt.lastX = e.clientX;
    grabbedAt.lastT = e.timeStamp;
    rider = { x: clamp(e.clientX + grabbedAt.offset), v: v * 0.5 };
  }
  function release(e: PointerEvent) {
    if (!held) return;
    held = false;
    if (grabbedAt.moved) slides += 1;
    else jump(e.currentTarget as HTMLElement);
  }
  /** The browser took the finger over to scroll the page, so it was neither a tap nor a drag. */
  function letGo() {
    held = false;
    rider = { x: rider.x, v: 0 };
  }
  function jump(el: HTMLElement) {
    play('jump');
    hop(el);
  }
  function hop(el: HTMLElement) {
    burst(el, eggs.countPoke() ? { count: 28, spread: 1.6 } : { count: 10, spread: 1.1 });
    figure?.animate(
      [
        { transform: 'scale(1.05, 0.93)' },
        { transform: 'translateY(-46px) rotate(-5deg) scale(0.98, 1.03)', offset: 0.4 },
        { transform: 'scale(1.04, 0.96)', offset: 0.82 },
        { transform: 'none' },
      ],
      { duration: 520, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  }
  function onkeydown(e: KeyboardEvent) {
    const dir = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (dir) {
      e.preventDefault();
      quietUntil = performance.now() + 1400;
      slides += 1;
      rider = { x: clamp(rider.x + dir * (e.shiftKey ? 60 : 14)), v: 0 };
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      jump(e.currentTarget as HTMLElement);
    }
  }
</script>

<div class="surf" bind:this={scene}>
  <svg class="water" viewBox="0 0 {width} {height}" preserveAspectRatio="none" aria-hidden="true">
    <path class="back" d={back} />
    <path class="front" d={front} />
  </svg>

  <div class="rider" style:transform="translate({rider.x}px, {surface - here.height}px) rotate({angle}deg)">
    <span class="line"></span>
    <svg class="board" viewBox="-150 -22 300 44" width={otterPx * 0.92} aria-hidden="true">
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
      <OtterFigure height="{otterPx}px" shades={eggs.sunglasses} eager />
    </div>
    <output class="slope" class:left={labelLeft} style:transform="rotate({-angle}deg)" aria-hidden="true">{spoken}</output>
  </div>

  <p class="caption" aria-live="polite">
    {#if slides === 0}
      Drag the otter. The board is the tangent line.
    {:else if prefersReducedMotion.current}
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
  .water {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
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

  .line {
    position: absolute;
    left: -230px;
    top: -1px;
    width: 460px;
    height: 2px;
    background: linear-gradient(90deg, transparent, var(--ink-orange) 18%, var(--ink-orange) 82%, transparent);
  }
  .grip {
    position: absolute;
    left: -7px;
    top: -7px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--ink-orange);
    border: 2px solid var(--on-color-fg);
    box-shadow: 0 0 0 7px color-mix(in srgb, var(--ink-orange) 32%, transparent);
    box-sizing: border-box;
  }
  .slope {
    position: absolute;
    left: 176px;
    top: -46px;
    padding: 0.2rem 0.6rem;
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    border: 1px solid var(--site-border);
    font: 600 0.88rem/1.4 var(--font-body);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .slope.left { left: auto; right: 176px; }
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
    .line { left: -130px; width: 260px; }
    .slope { left: 84px; top: -58px; }
    .slope.left { left: auto; right: 84px; }
    .caption { font-size: 0.95rem; bottom: 1.1rem; }
  }
</style>
