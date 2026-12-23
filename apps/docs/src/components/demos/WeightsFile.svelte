<script lang="ts">
  import { onMount } from 'svelte';
  import { BYTES, jobOf, PLACES, WEIGHTS } from '../../lib/m18/anatomy';
  import { HEADER_BYTES, type CheckpointMeta } from '../../lib/m18/engine';
  import { openFile } from '../../lib/m18/model';
  import { fileName, keepModel, savedModel, type Saved } from '../../lib/m18/saved';
  import { VOCAB } from '../../lib/m18/text';

  const HEAD_WORDS = HEADER_BYTES / 4;
  const E_ROW = HEAD_WORDS + VOCAB.indexOf('e') * 64;
  const JUMPS = [
    { name: 'The header', word: 0 },
    { name: 'The letter e', word: E_ROW },
    { name: 'The last weight', word: HEAD_WORDS + WEIGHTS - 1 },
  ];
  /** One shade per stretch, so the four blocks read as four. */
  const shade = (i: number) => `color-mix(in srgb, var(--ink-sea) ${[70, 42, 88, 56, 88, 56, 88, 56, 88, 56, 30][i]}%, var(--demo-card))`;

  let file = $state.raw<ArrayBuffer | null>(null);
  let meta = $state.raw<CheckpointMeta | null>(null);
  let from = $state<'mine' | 'ours' | 'file'>('ours');
  /** The model the next lessons use. */
  let mine = $state.raw<Saved | null>(null);
  let note = $state('');
  /** Until we know whether there is a model of their own, opening a file could overwrite it. */
  let isReady = $state(false);
  /** Which group of four bytes. The header is the first 128 of them. */
  let word = $state(E_ROW);
  let width = $state(700);
  let rem = $state(16);

  const bytes = $derived(file && new Uint8Array(file));
  const at = $derived(word * 4);
  const four = $derived(bytes ? bytes.subarray(at, at + 4) : null);
  const inHeader = $derived(word < HEAD_WORDS);
  const here = $derived(inHeader ? null : jobOf(word - HEAD_WORDS));
  const value = $derived(four && !inHeader ? new DataView(four.buffer, four.byteOffset, 4).getFloat32(0, true) : null);
  /** Three rows of the file with this spot in the middle one. The rows are there before the bytes are. */
  const rows = $derived.by(() => {
    const long = width < 32 * rem ? 8 : 16;
    const first = Math.max(0, Math.min(Math.floor(at / long) - 1, BYTES / long - 3));
    return [0, 1, 2].map((r) => {
      const start = (first + r) * long;
      const groups = Array.from({ length: long / 4 }, (_, g) => start + 4 * g);
      return { start, groups: groups.map((from) => ({ start: from, bytes: bytes ? [...bytes.subarray(from, from + 4)] : [null, null, null, null] })) };
    });
  });
  const header = $derived(bytes ? new TextDecoder().decode(bytes.subarray(0, HEADER_BYTES)).trimEnd() : '');

  const hex = (b: number | null) => b?.toString(16).padStart(2, '0') ?? '··';
  const letter = (b: number | null) => (b !== null && b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '.');
  const count = (n: number) => n.toLocaleString('en-US');
  /** Four decimals, or as many as it takes to see that it isn't zero. */
  function spelled(weight: number): string {
    const size = Math.abs(weight);
    const decimals = size > 0 && size < 0.00005 ? 2 - Math.floor(Math.log10(size)) : 4;
    return weight.toFixed(Math.min(decimals, 100)).replace('-', '−');
  }
  const stretch = (from: number, to: number) => PLACES.slice(from, to).reduce((n, p) => n + p.weights, 0);

  let wanted = $state('');
  /** Any byte will do. The four it belongs to light up. */
  function goTo(): void {
    if (wanted.trim() === '') return;
    const byte = Number(wanted.replaceAll(',', ''));
    const isThere = byte >= 0 && byte < BYTES;
    if (isThere) word = Math.floor(byte / 4);
    note = isThere ? '' : `The bytes go from 0 to ${count(BYTES - 1)}.`;
  }

  let download = $state.raw<{ href: string; download: string } | null>(null);
  $effect(() => {
    if (!file || !meta) return;
    const href = URL.createObjectURL(new Blob([file]));
    download = { href, download: fileName(meta.seed, meta.iter) };
    return () => URL.revokeObjectURL(href);
  });

  const WHOSE = { mine: 'This is your model.', ours: "There's no model of yours in this browser, so this is ours.", file: 'This is the file you opened.' };

  let asked = 0;
  let shown = 0;
  /** False when something they picked later is on the page already. */
  async function show(next: ArrayBuffer | Promise<ArrayBuffer>, whose: typeof from): Promise<boolean> {
    const turn = ++asked;
    const bytes = await next;
    const opened = await openFile(bytes);
    if (turn < shown) return false;
    shown = turn;
    meta = opened.meta;
    file = bytes;
    from = whose;
    note = '';
    return true;
  }

  const showMine = async () => mine && show(mine.file, 'mine');
  const showOurs = () =>
    show(
      fetch('/m18/reference.bin').then((answer) => {
        if (!answer.ok) throw new Error(String(answer.status));
        return answer.arrayBuffer();
      }),
      'ours',
    );

  onMount(async () => {
    rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    mine = await savedModel();
    isReady = true;
    try {
      // One that won't open was saved by an older version of the course.
      await (mine ? showMine().catch(() => ((mine = null), showOurs())) : showOurs());
    } catch {
      if (!file) note = "The model didn't load. Check your connection and reload the page.";
    }
  });

  async function open(input: HTMLInputElement): Promise<void> {
    const picked = input.files?.[0];
    input.value = '';
    if (!picked) return;
    try {
      // Asked first, because reading somebody's holiday video could run the page out of memory.
      if (picked.size !== BYTES) throw new Error(`${picked.size} bytes`);
      if (!(await show(picked.arrayBuffer(), 'file'))) return;
    } catch {
      note = `${picked.name} isn't a model from this course, so nothing changed.`;
      return;
    }
    // With a model of their own at stake, they get to choose.
    if (!mine) await use();
  }

  /** Makes the open file the model that the next lessons use. */
  async function use(): Promise<void> {
    if (!file) return;
    const opened: Saved = { file, run: null };
    if (await keepModel(new Blob([file]), null)) {
      mine = opened;
      if (file === opened.file) from = 'mine';
      note = 'The next lessons will use this one.';
    } else {
      note = "This browser won't store it, so the next lessons can't use it.";
    }
  }
</script>

<div class="widget" bind:clientWidth={width}>
  <p class="says">
    {#if meta}
      {WHOSE[from]} Seed "{meta.seed}", {count(meta.iter)} steps, {count(BYTES)} bytes.
    {:else}
      Opening the file.
    {/if}
  </p>

  <div class="map">
    <div class="strip" aria-hidden="true">
      {#each PLACES as { place, weights }, i (place)}
        <i style:flex={weights} style:background={shade(i)}></i>
      {/each}
    </div>
    <div class="blocks" aria-hidden="true">
      <span style:flex={stretch(0, 2)}></span>
      {#each [1, 2, 3, 4] as n (n)}<span style:flex={stretch(2 * n, 2 * n + 2)}>Block {n}</span>{/each}
    </div>
    <input type="range" min="0" max={HEAD_WORDS + WEIGHTS - 1} bind:value={word} aria-label="Place in the file" aria-valuetext={`Byte ${count(at)}, ${here ? `${here.place}. ${here.job}` : 'the header'}`} />
    <div class="ends"><span>byte 0</span><span>byte {count(BYTES - 1)}</span></div>
  </div>

  <div class="here">
    <div>
      <p class="place">{here?.place ?? 'The header'}</p>
      <p class="job">{here ? `${here.job}.` : 'Written in plain text, so anything can read which model this is.'}</p>
    </div>
    {#if value !== null}<p class="value">{spelled(value)}</p>{/if}
  </div>

  {#if inHeader}
    <pre class="header">{header}</pre>
  {:else}
    <!-- The slider reaches every one of these as well, so a tap is only a shortcut. -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <div class="around"><table class="bytes" aria-label="The bytes around this spot">
      <tbody>
        {#each rows as { start, groups } (start)}
          <tr>
            <th scope="row">{count(start)}</th>
            {#each groups as group (group.start)}
              <td class={{ now: group.start === at }} onclick={() => (word = group.start / 4)}>{#each group.bytes as b, i (i)}<span>{hex(b)}</span>{/each}</td>
            {/each}
            <td class="letters">{groups.flatMap((g) => g.bytes.map(letter)).join('')}</td>
          </tr>
        {/each}
      </tbody>
    </table></div>
  {/if}

  <div class="row">
    {#each JUMPS as { name, word: to } (name)}
      <button type="button" class="button quiet" disabled={word === to} onclick={() => (word = to)}>{name}</button>
    {/each}
    <form onsubmit={(e) => { e.preventDefault(); goTo(); }}>
      <label>Go to byte <input type="text" inputmode="numeric" autocomplete="off" bind:value={wanted} onchange={goTo} /></label>
    </form>
  </div>
  <div class="row files">
    {#if download}<a class="button plain" {...download}>Download it</a>{/if}
    <label class="button quiet">Open a model file<input type="file" accept=".bin" disabled={!isReady} onchange={(e) => open(e.currentTarget)} /></label>
    {#if from === 'file' && mine}
      <button type="button" class="button quiet" onclick={use}>Use this one in the next lessons</button>
      <button type="button" class="button quiet" onclick={showMine}>Back to the one you had</button>
    {/if}
    <span class="note" role="status">{note}</span>
  </div>
</div>

<style>
  .widget {
    display: grid;
    gap: 1rem;
    padding: clamp(1rem, 3vw, 1.5rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
  }
  .widget > * { min-width: 0; }
  .widget p { margin: 0; }
  /* The slider's handle is 20px wide, so its center starts 10px in. The strip does too. */
  .strip { display: flex; gap: 2px; height: 44px; margin-inline: 10px; }
  .strip i:first-child { border-radius: var(--radius-md) 0 0 var(--radius-md); }
  .strip i:last-child { border-radius: 0 var(--radius-md) var(--radius-md) 0; min-width: 2px; }
  .blocks { display: flex; gap: 2px; margin-inline: 10px; font-size: 0.8125rem; text-align: center; color: var(--site-fg-muted); }
  .blocks span { min-width: 0; overflow: hidden; white-space: nowrap; }
  .map input { display: block; width: 100%; }
  .ends { display: flex; justify-content: space-between; margin-inline: 10px; font-size: 0.8125rem; font-variant-numeric: tabular-nums; color: var(--site-fg-muted); }
  .here { display: flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 5.5em; padding: 0.9rem 1rem; border-radius: var(--radius-lg); background: var(--demo-stage); border: 1px solid var(--demo-card-border); }
  .place { font-weight: 650; }
  .job { color: var(--site-fg-muted); }
  .value { font-size: 1.5rem; font-variant-numeric: tabular-nums; color: var(--ink-orange-text); white-space: nowrap; }
  .header { min-height: 7.2em; margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 0.8125rem; }
  .around { overflow-x: auto; }
  .bytes { display: table; width: auto; margin: 0; border-collapse: collapse; font-family: var(--font-mono); font-size: 0.8125rem; }
  .bytes th { font-weight: 400; text-align: right; color: var(--site-fg-muted); }
  .bytes :is(th, td) { padding: 0.3rem 0.35rem; border: 0; white-space: nowrap; }
  td span + span { margin-left: 0.45em; }
  .bytes td:not(.letters) { cursor: pointer; }
  .now { border-radius: var(--radius-sm); background: color-mix(in srgb, var(--ink-orange) 22%, transparent); }
  .bytes .letters { color: var(--site-fg-muted); letter-spacing: 0.05em; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1.25rem; }
  .row form { margin: 0; }
  .row form label { display: flex; align-items: center; gap: 0.5rem; }
  .row form input {
    width: 6.5rem;
    min-height: 44px;
    padding: 0.3rem 0.6rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    color: var(--site-fg);
    font-size: 1rem;
  }
  .files { padding-top: 1rem; border-top: 1px solid var(--demo-card-border); }
  .files label { position: relative; }
  .files input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .files label:focus-within { outline: 2px solid var(--site-focus); outline-offset: 3px; }
  .note { color: var(--site-fg-muted); }
  @media (max-width: 560px) {
    .here { display: grid; justify-content: start; gap: 0.25rem; min-height: 10em; }
    .bytes .letters { display: none; }
  }
</style>
