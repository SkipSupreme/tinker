<script lang="ts">
  /**
   * SrAnnouncer: single aria-live="polite" mirror for the alive layer.
   * Listens for `tinker:announce` window events. Dropped into Lesson.astro
   * once; every celebration calls announce(msg) from lib/celebrate.ts.
   */
  import { TINKER_EVENT } from '../../lib/events';

  let message = $state('');

  $effect(() => {
    const onAnnounce = (e: CustomEvent<{ message: string }>) => {
      message = '';
      queueMicrotask(() => {
        message = e.detail.message;
      });
    };
    window.addEventListener(TINKER_EVENT.announce, onAnnounce as EventListener);
    return () =>
      window.removeEventListener(TINKER_EVENT.announce, onAnnounce as EventListener);
  });
</script>

<div role="status" aria-live="polite" aria-atomic="true" class="sr-only">
  {message}
</div>
