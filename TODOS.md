# TODOS

## Under way: the last pass through the lessons

Every module had three reviews by Claude. One checked the math, one took the lessons as a learner would, and one tried the widgets. Modules 1, 2 and 18 have been through their fixes, and so has everything around the lessons (accounts, the quiz, reviews, the player, the chart engine, the capstone's engine). Modules 3 to 17 haven't. Their reviews hold about 200 findings that somebody can run into today, 35 that wait for a change to set them off, and 890 small ones. Most of the 200 are a claim that goes too far, a label cut off at 320 px, or a control that a screen reader can't name.

The reviews, the briefs and the scripts of this pass are in `.context/finish/` on the machine where it was made. Git doesn't have them.

When a module is done, its lessons and widgets have to come out clean, the way all of them do today:

```sh
node scripts/qa/lessons.mjs --only the-gradient --base http://localhost:4330
node scripts/qa/widgets.mjs --only GradientCompass
```

After that:

- Another review of everything since `aa64981`, by somebody who didn't write it.
- Read all lessons in order, for repeated phrases and for promises that a later lesson doesn't keep.
- Move the text sizes in widgets onto the sizes in DESIGN.md, and let Stylelint keep them there.
- One list of every question id that has ever been online, and a check that none of them comes back for a different question.

## For the owner

- **Newsletters.** Nobody proves that an address is theirs when they sign up. Decide what to do about that before the first newsletter goes out.
- **Password reset.** The link shows up by itself as soon as Resend has learntinker.com as a domain. `apps/docs/README.md` has the steps.
- **A way to report a mistake**, and a page that says who makes this. Both need an address that somebody reads.
- **How long people stay signed in.** It's 30 days now, and a course like this is taken in bits.
- **www.** `www.learntinker.com` shows the same site as `learntinker.com`. A redirect is a setting at Cloudflare.

## Small things

- In a browser without WebGPU, the page stands still while the capstone's model writes.
- With text twice as big on a 375 px phone, three widgets of module 18 are wider than the page: RunnerPanel, WeightsFile and SamplerKnobsPlayground.
- `og.png` has to be made again when the hero changes: `node scripts/brand/og.mjs`.
- Node 22.23.4 or newer is what the newest Astro needs. It also clears the three low advisories that `pnpm audit` still lists.
- `.changeset/`, `scripts/release-check.mjs` and `@changesets/cli` are from when the engine was going to be on npm. Nothing uses them.
- Four sounds in `apps/docs/public/` are never played.
- `SlopeOfLine.svelte` is in the widget lab and in no lesson.
- `Plot.Inequality` fills the whole width above and below its range when a chart is taller than that. No lesson uses it.

## Worth trying

- Reviews ten at a time, with what is coming up and "That was a slip" after one wrong try.
- A "Module 9" in a lesson that is a link, and a quoted lesson title that is one too.
- Copying a formula gives its LaTeX, and code has a copy button.
- "I know this. Just ask me." A lesson as only its questions.
- One line of micrograd or nanoGPT at the end of each module, next to the lesson that explains it.
- A card with your own loss curve on it, to share.
- Training the capstone on your own text.
- An earlier step in a panel beside the one you're on.
- Lessons that work without a connection.

## Reviews so far

Claude and Codex took turns reviewing the code around the lessons, up to `aa64981`. The rounds are in the commit messages that start with "Review round". What was left the way it is on purpose is in the Decisions table of DESIGN.md and in `scripts/m18/README.md`.
