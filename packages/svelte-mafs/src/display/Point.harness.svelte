<script lang="ts">
  import type { ComponentProps } from "svelte";
  import Mafs from "../view/Mafs.svelte";
  import type { UserViewBox } from "../context/coordinate-context.js";
  import Point from "./Point.svelte";

  type Props = ComponentProps<typeof Point> & {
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
  <Point {...shape} />
</Mafs>
