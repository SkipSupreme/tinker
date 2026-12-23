<script lang="ts">
  // Test-only wrapper: the labels are keyed, so new names replace every one of them.
  import Mafs from "../view/Mafs.svelte";
  import Text from "./Text.svelte";

  const { names }: { names: string[] } = $props();
</script>

<Mafs width={400} height={400} viewBox={{ x: [-5, 5], y: [-5, 5] }}>
  {#each names as latex, i (latex)}
    <Text x={i} y={0} {latex} />
  {/each}
</Mafs>
