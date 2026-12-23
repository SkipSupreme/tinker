/**
 * Components take their colors and speeds from the tokens in global.css, which
 * is the one place that may write them out. A color on an svg attribute isn't CSS,
 * so src/styles/tokens.test.ts looks for those.
 *
 * Run: `pnpm lint`.
 */
const html = require("postcss-html")();

// Chart parts take style="dashed", which is a prop of ours and not CSS. The
// parser gets to see it under another name of the same length, so positions
// stay right, and `--fix` writes the real name back.
const hide = (source) => source.replace(/(\s)style="(dashed|solid)"/g, '$1xtyle="$2"');
const restore = (source) => source.replace(/(\s)xtyle="(dashed|solid)"/g, '$1style="$2"');
const components = {
  parse: (source, opts) => html.parse(hide(String(source)), opts),
  stringify: (node, write) => html.stringify(node, (text, ...rest) => write(restore(text), ...rest)),
};

/** Ways to write a color down. color-mix() only mixes tokens. */
const COLORS = ["rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch"];

module.exports = {
  extends: ["stylelint-config-standard"],
  rules: {
    "color-no-hex": true,
    "color-named": "never",
    "function-disallowed-list": COLORS,
    // DESIGN.md has three speeds: --motion-fast, --motion-normal and --motion-slow.
    "declaration-property-value-disallowed-list": [{ "/^(transition|animation)/": ["/\\d\\s*m?s\\b/"] }, {
      message: (property) => `Use one of the --motion tokens in "${property}"`,
    }],

    // Below: relax noisy stylistic rules that fight Tailwind / Astro / Svelte
    // conventions. We're enforcing tokens and CORRECTNESS, not formatting.
    "selector-class-pattern": null,
    "no-descending-specificity": null,
    "custom-property-pattern": null,
    "custom-property-empty-line-before": null,
    "keyframes-name-pattern": null,
    "declaration-empty-line-before": null,
    "rule-empty-line-before": null,
    "comment-empty-line-before": null,
    "at-rule-empty-line-before": null,
    "declaration-block-single-line-max-declarations": null,
    "alpha-value-notation": null,
    "color-function-notation": null,
    "media-feature-range-notation": null,
    "selector-not-notation": null,
    "font-family-name-quotes": null,
    "shorthand-property-no-redundant-values": null,
    "no-duplicate-selectors": null,
    "value-keyword-case": null,
    "declaration-block-no-redundant-longhand-properties": null,
    "property-no-vendor-prefix": null,
    "value-no-vendor-prefix": null,
    "selector-pseudo-class-no-unknown": [true, {
      ignorePseudoClasses: ["global", "local", "deep"],
    }],
    "selector-pseudo-element-no-unknown": [true, {
      ignorePseudoElements: ["global", "local", "deep"],
    }],
    "no-empty-source": null,
    "block-no-empty": null,
    "function-no-unknown": null,
    "import-notation": null,
    "string-no-newline": null,
    "no-invalid-double-slash-comments": null,
    "color-hex-length": null,
    "declaration-block-no-shorthand-property-overrides": null,

    // Inline @ rules used by Astro / Svelte build pipelines.
    "at-rule-no-unknown": [true, {
      ignoreAtRules: [
        "tailwind", "apply", "variants", "responsive", "screen",
        "layer", "include", "function", "if", "else", "each",
      ],
    }],
  },
  overrides: [
    // The tokens themselves.
    {
      files: ["**/styles/global.css"],
      rules: {
        "color-no-hex": null,
        "function-disallowed-list": null,
      },
    },
    // Only on /dev, which never ships.
    {
      files: ["**/pages/dev/**", "**/ThemePlayground.svelte", "**/SkillTreeMap.svelte"],
      rules: {
        "color-named": null,
        "function-disallowed-list": null,
        "declaration-property-value-disallowed-list": null,
      },
    },
    // The otter blinks and jumps at its own pace.
    {
      files: ["**/brand/OtterFigure.svelte", "**/celebrate/TinkerHop.svelte"],
      rules: {
        "declaration-property-value-disallowed-list": null,
      },
    },
    // Astro and Svelte components: lint <style> blocks the same way.
    {
      files: ["**/*.astro", "**/*.svelte"],
      customSyntax: components,
    },
  ],
};
