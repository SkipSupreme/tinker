# Contributing to Tinker

Tinker doesn't take outside contributions yet. These notes are for the people building it.

[`README.md`](./README.md) gets you running, and [`apps/docs/README.md`](./apps/docs/README.md) covers lessons, checks and deploys. [`DESIGN.md`](./DESIGN.md) decides how things look and read.

## Tests first

Write the test, watch it fail, then write the code. A bug fix starts with a test that shows the bug.

```bash
pnpm -F svelte-mafs test:watch
pnpm -F docs test:watch
```

jsdom doesn't lay anything out, so whatever can be dragged also needs a Playwright test that really drags it.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/), such as `fix(engine): handles keep a finger`. One logical step to a commit.

## Adding a widget

1. Add `apps/docs/src/components/demos/YourThing.svelte`. Look at `DotProductPlayground.svelte` for the shape of a good one.
2. Work on it with `pnpm bench` open at `http://localhost:4400/?w=YourThing`.
3. Run `node scripts/qa/widgets.mjs --only YourThing`, and again with `--browser webkit`.
4. Look at it yourself, on a phone width and in both themes.

## Adding to the engine

The component goes in `packages/svelte-mafs/src` with its test next to it, and is exported from `src/index.ts`. Give it a page in `apps/docs/src/pages/examples/fixtures` and put its name in the list in `packages/svelte-mafs/tests/e2e/specs/visual/primitives.spec.ts`, so that the visual tests photograph it.

The site imports the built engine. `pnpm -F docs build` builds it first. Before the type check or the tests, run `pnpm -F svelte-mafs build` yourself after a change. The bench reads the source and doesn't need that.

## Saved pictures

`pnpm test:e2e` needs a build. Among other things it compares the charts with the pictures in `packages/svelte-mafs/tests/e2e/__screenshots__`, one set for macOS and one for Linux. When a change is meant to alter them, look at the differences in `playwright-report` first and then run it again with `--update-snapshots`. The Linux set has to come from a CI run.

## Svelte traps we've hit

**A component and a helper with the same name.** With `Transform.svelte` next to `Transform.svelte.ts`, TypeScript picks the `.ts` file and says nothing. Give the helper another name.

**Effects in tests.** Svelte runs `$effect` later, so a test that checks the page right after a change sees the old state. Call `flushSync()` in between.

**Pointer positions.** Turn screen coordinates into chart coordinates with `gestures/client-to-local.ts`. It asks the browser for the svg's own transform, so it stays right when CSS scales the chart or the browser adds bars at the sides. jsdom reports every size as zero, so only a Playwright test can catch a mistake here.

**Reading state while a component is going away.** During teardown, `$state` still gives the value from before the last update.

## Be kind

Reports of unacceptable conduct go to joshhunterduvar@gmail.com.

## License

Contributions are licensed under the [MIT License](./LICENSE).
