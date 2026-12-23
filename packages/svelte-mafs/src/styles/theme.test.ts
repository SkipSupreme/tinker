/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import core from "./core.css?raw";
import font from "./font.css?raw";

describe("core.css", () => {
  const tokens = [
    "--mafs-fg",
    "--mafs-bg",
    "--mafs-line-color",
    "--mafs-grid-color",
    "--mafs-blue",
    "--mafs-red",
    "--mafs-green",
    "--mafs-yellow",
    "--mafs-orange",
    "--mafs-purple",
    "--mafs-pink",
  ];

  it.each(tokens)("defines %s", (token) => {
    // Each token must be set at least once in a :root-ish rule (light theme).
    expect(core).toMatch(new RegExp(`${token}\\s*:`));
  });

  it("defines a dark variant under [data-theme='dark'] .mafs-root", () => {
    // Plan-mandated selector. Use :where() so specificity stays 0 and
    // consumer overrides win without !important.
    expect(core).toMatch(/:where\(\[data-theme=["']dark["']\]\)\s+\.mafs-root/);
  });

  it("redefines every token in the dark variant", () => {
    // Find the dark block and assert each token reappears inside it.
    // The dark selector may be part of a selector list (e.g. accept both
    // `.mafs-root` and `[data-mafs-root]`), so the regex allows any
    // characters up to the opening brace.
    const darkBlock = core.match(
      /:where\(\[data-theme=["']dark["']\]\)\s+\.mafs-root[^{]*\{([^}]*)\}/,
    );
    expect(darkBlock, "dark variant block missing").toBeTruthy();
    const body = darkBlock![1];
    for (const token of tokens) {
      expect(body).toMatch(new RegExp(`${token}\\s*:`));
    }
  });

  it("matches snapshot", () => {
    expect(core).toMatchSnapshot();
  });
});

describe("font.css", () => {
  it("declares a --mafs-font-numeric custom property", () => {
    expect(font).toMatch(/--mafs-font-numeric\s*:/);
  });

  it("has a follow-up note for a bundled font", () => {
    // Plan: "start with system-ui mono fallback; note follow-up to ship a
    // real bundled font". Keep the marker greppable for future work.
    expect(font).toMatch(/TODO.*bundled font/i);
  });
});
