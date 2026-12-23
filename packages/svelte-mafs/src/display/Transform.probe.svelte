<script lang="ts">
  import Mafs from "../view/Mafs.svelte";
  import Transform from "./Transform.svelte";
  import type { Mat3 } from "./matrix.js";

  const props: { matrix?: Mat3 } = $props();
</script>

<Mafs width={400} height={400} viewBox={{ x: [-5, 5], y: [-5, 5] }}>
  <Transform {...props}>
    <circle cx="0" cy="0" r="1" />
  </Transform>
</Mafs>
