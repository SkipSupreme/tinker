<script lang="ts" module>
  export type Modules = Record<string, { title: string; href: string; first: { title: string; href: string } }>;
</script>

<script lang="ts">
  import type { PlacementResult } from '../../lib/diagnostic/engine';
  import { LEVELS } from '../../lib/diagnostic/items';

  interface Props {
    result: PlacementResult;
    modules: Modules;
    onretake: () => void;
    heading?: HTMLHeadingElement;
  }
  let { result, modules, onretake, heading = $bindable() }: Props = $props();

  const WHY: Record<PlacementResult['entryLevel'], string> = {
    1: 'Some of the arithmetic has gone, which is normal when it has been a while. This module builds it back up from the number line, and everything after it gets easier.',
    2: 'Your arithmetic is fine. Algebra is the next thing everything else leans on.',
    3: 'You have the algebra. Angles and waves come next, then limits, and then calculus.',
    4: 'You know your functions. Next is a module about limits and the number e. It opens with the ten curves worth knowing on sight, and calculus comes right after it.',
    5: 'You know what a slope is. Next come the rules for finding one without a picture, and training a network is made of those.',
    6: 'You can take a derivative. Next is the same idea with many variables at once, and then vectors and matrices.',
    7: 'Calculus and vectors are fine. Probability is the piece to add.',
    cleared:
      'You know this math already. The one thing we did not ask about is information theory, which most people never meet and which the loss function comes from. It is a short module, and the machine learning starts right after it.',
  };
  const SAYS = { passed: 'you know this', start: 'start here', ahead: 'still to come' } as const;

  const entry = $derived(modules[result.entryModule]);
  const beginning = $derived(modules['m1-pre-algebra']);
</script>

<h1 tabindex="-1" bind:this={heading}>
  Start with
  <!-- Pre-algebra would break after the hyphen. -->
  {#each `${entry.title}.`.split(' ') as word, i (i)}{i ? ' ' : ''}<span class="word">{word}</span>{/each}
</h1>
<p class="why">{WHY[result.entryLevel]}</p>
<div class="go-on">
  <a class="button go" href={entry.first.href}>Start the first lesson</a>
  <a class="button plain" href={entry.href}>See it in the course</a>
</div>

<h2>Where that puts you</h2>
<ul>
  {#each result.strands as s (s.level)}
    <li data-status={s.status}><span class="stone" aria-hidden="true"></span>{modules[LEVELS[s.level].entryModule].title}<span class="says">{SAYS[s.status]}</span></li>
  {/each}
</ul>

<p class="other">
  Doesn't look right? <button type="button" class="button quiet" onclick={onretake}>Take it again</button>
  {#if entry !== beginning}or <a href={beginning.first.href}>start from the very beginning</a>{/if}
</p>

<style>
  h1 { outline: none; }
  .word { white-space: nowrap; }
  h2 { margin: 3rem 0 0.75rem; font-size: 1.35rem; }
  .why { max-width: 56ch; font-size: 1.125rem; }
  ul { max-width: 26rem; margin: 0; padding: 0; list-style: none; }
  li { display: flex; align-items: center; gap: 0.75rem; margin: 0; padding: 0.45rem 0; }
  .stone { width: 14px; height: 14px; border: 2px solid var(--river-foam); border-radius: 50%; }
  [data-status='passed'] .stone { border-color: var(--river); background: var(--river); }
  [data-status='start'] .stone { border-color: var(--river); }
  [data-status='start'] { font-weight: 700; }
  .says { margin-left: auto; color: var(--site-fg-muted); font-weight: 400; }
  [data-status='start'] .says { color: var(--river); font-weight: 700; }
  @media (forced-colors: active) {
    .stone { forced-color-adjust: none; border-color: GrayText; }
    [data-status='passed'] .stone { border-color: CanvasText; background: CanvasText; }
    [data-status='start'] .stone { border-color: CanvasText; }
  }
  .other { margin-top: 2rem; line-height: 2; color: var(--site-fg-muted); }
</style>
