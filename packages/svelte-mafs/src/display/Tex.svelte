<script lang="ts">
  import "katex/dist/katex.min.css";
  import katex from "katex";

  type Props = {
    /** LaTeX source, without the dollar signs. */
    math: string;
    /** Centered on its own line, with full-size fractions and sums. */
    display?: boolean;
  };
  const { math, display = false }: Props = $props();

  // Unlike chart labels, this keeps KaTeX's MathML copy, which is what a
  // screen reader speaks. A bad formula shows in red rather than crashing.
  const html = $derived(katex.renderToString(math, { throwOnError: false, displayMode: display }));
</script>

<span class="mafs-tex" class:display>{@html html}</span>

<style>
  /* KaTeX defaults to 1.21em, which makes inline math tower over the words. */
  .mafs-tex :global(.katex) {
    font-size: 1.06em;
  }
  .display {
    display: block;
    overflow-x: auto;
    overflow-y: hidden;
    text-align: center;
  }
</style>
