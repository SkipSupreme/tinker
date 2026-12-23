<script lang="ts">
  import type { ComponentProps } from "svelte";
  import Mafs from "../view/Mafs.svelte";
  import type { UserViewBox } from "../context/coordinate-context.js";
  import Vector from "./Vector.svelte";

  type Props = ComponentProps<typeof Vector> & {
    width?: number;
    height?: number;
    viewBox?: UserViewBox;
    preserveAspectRatio?: boolean;
  };

  const {
    width = 400,
    height = 300,
    viewBox = { x: [-5, 5], y: [-5, 5] },
    preserveAspectRatio = true,
    ...shape
  }: Props = $props();
</script>

<Mafs {width} {height} {viewBox} {preserveAspectRatio}>
  <Vector {...shape} />
</Mafs>
