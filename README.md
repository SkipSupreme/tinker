# Tinker

[![CI](https://github.com/SkipSupreme/tinker/actions/workflows/ci.yml/badge.svg)](https://github.com/SkipSupreme/tinker/actions/workflows/ci.yml)

[learntinker.com](https://learntinker.com) teaches the math behind machine learning by handing you something to move. You start with a dot on a line. In the last of 18 modules you train a small GPT in your own browser, on your own graphics chip, and by then you know what every part of it is for.

It's free, and it works without an account. An account keeps your place on more than one device.

## What's in here

| Where | What |
|---|---|
| `apps/docs` | The site: Astro and Svelte 5 on a Cloudflare Worker, with a D1 database. Lessons are MDX files in `src/content/lessons`, and the things you drag are in `src/components/demos`. |
| `packages/svelte-mafs` | The chart engine those widgets are drawn with. |
| `apps/docs/src/lib/m18` | The GPT: the model, its hand-written gradients and 20 WebGPU shaders. |
| `scripts/qa` | Programs that use the site the way a learner does, and report what broke. |
| `docs/research` | The research behind each module. |
| [`DESIGN.md`](./DESIGN.md) | How Tinker looks, moves and talks. Read it before changing anything people see. |

## Run it

You need Node 22.22 or newer and pnpm 9.

```bash
pnpm install
pnpm -F svelte-mafs build        # the type check and the tests use the built engine, so run this again after changing it
cp apps/docs/.dev.vars.example apps/docs/.dev.vars    # then fill it in
pnpm -F docs db:migrate:local
pnpm -F docs dev                 # http://localhost:4321
```

[`apps/docs/README.md`](./apps/docs/README.md) says how to write a lesson, check it and deploy.

## Credits

The chart engine follows the API of [Mafs](https://mafs.dev) by Steven Petryk, under the MIT License. [`NOTICE`](./NOTICE) has the details. Formulas are set by [KaTeX](https://katex.org). The Python that runs in the browser is an unmodified copy of [Pyodide](https://github.com/pyodide/pyodide), under the MPL 2.0.

The GPT uses the small Shakespeare recipe from Andrej Karpathy's [nanoGPT](https://github.com/karpathy/nanoGPT), scaled down, and learns from the same text.

## License

[MIT](./LICENSE) © Josh Hunter-Duvar and Tinker contributors.
