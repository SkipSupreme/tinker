<!--
  @component
  Moves the shapes inside it by a matrix. Two don't follow. `Text` sits on the
  page above the chart, so it stays put. The head of a `Vector` is sized before
  the matrix, so it gets stretched along with the plane. Give those two the
  coordinates they should end up at instead.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { identity, toMatrixString, type Mat3 } from "./matrix.js";

  type Props = {
    /**
     * Affine matrix to apply. Defaults to identity (no-op). Build with the
     * helpers re-exported alongside this component:
     *
     *   `<Transform matrix={compose(translate(3, 0), rotate(Math.PI/2))}>`
     */
    matrix?: Mat3;
    children?: Snippet;
  };

  const { matrix = identity, children }: Props = $props();

  const transform = $derived(toMatrixString(matrix));
</script>

<g transform={transform}>
  {@render children?.()}
</g>
