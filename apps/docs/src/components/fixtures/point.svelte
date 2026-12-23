<script lang="ts">
  import { Mafs, Coordinates, Point } from "svelte-mafs";
</script>

<Mafs width={360} height={360} viewBox={{ x: [-5, 5], y: [-5, 5] }}>
  <Coordinates.Cartesian />
  <Point x={2} y={1} />
  <Point x={-3} y={-2} color="var(--ink-sea)" />
  <Point x={0} y={3} color="var(--ink-red)" />
</Mafs>
