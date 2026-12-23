<script lang="ts">
  import type { ComponentProps } from "svelte";
  import Mafs from "../view/Mafs.svelte";
  import type { UserViewBox } from "../context/coordinate-context.js";
  import LineThroughPoints from "./line-through-points.svelte";

  type Props = ComponentProps<typeof LineThroughPoints> & {
    width?: number;
    height?: number;
    viewBox?: UserViewBox;
  };

  const {
    width = 400,
    height = 300,
    viewBox = { x: [-5, 5], y: [-5, 5] },
    ...shape
  }: Props = $props();
</script>

<Mafs {width} {height} {viewBox}>
  <LineThroughPoints {...shape} />
</Mafs>
