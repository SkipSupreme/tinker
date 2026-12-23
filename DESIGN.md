# Tinker design

This is the final design. Check any visual, sound, motion or wording decision against it. If the code and this file disagree, one of them is a bug.

Token values live in `apps/docs/src/styles/global.css`, which is the only file allowed to contain a hex color. `src/styles/tokens.test.ts` fails the build when a color pair becomes hard to read.

## What Tinker is

Tinker teaches by letting you move things. The first course goes from the number line to a small GPT you train in your own browser. More subjects follow, some of them for kids.

It has to work for someone who last did math at school and for someone who writes software all day. Both should feel that it was made by a person who likes this stuff and respects their time.

The promise on the front page is "Learn by playing with the math." The sign-off is "Play. Learn. Grow."

## Philosophy

Each of these comes with a way to tell when we broke it.

1. **Hands before words.** The learner moves the thing first, and the paragraph after it explains what just happened. Broken when a paragraph describes a change the learner could have made themselves.

2. **If it is orange, you can move it.** The otter is orange, and so is every handle and slider. The home page teaches this in the first five seconds by letting you drag the otter. Broken when an orange thing ignores your finger, or when you have to hunt for what moves.

3. **The math stays true.** We make hard things reachable. We never make them wrong. When a picture simplifies, the text says so. Broken when a careful reader finds a number, a label or a claim that does not hold.

4. **A wrong answer is information.** It costs nothing, locks nothing and is never counted against you. It gets a hint about the actual mistake. Broken when a learner feels judged, or guesses because looking is slower.

5. **Quiet until you do something.** Sound, motion and confetti answer an action. The otter breathes and the river moves on the home page, and nothing else moves by itself. Broken when something happens that the learner did not cause.

6. **One idea on screen.** A step makes one point, a widget shows one relationship, and a page has one green button. Broken when a caption needs the word "also".

## The otter

His name is Tinker. He is a river otter in black glasses, standing with his hands on his hips because he is about to try something.

The artwork is `mascot.png` at the repo root, which git ignores. `scripts/brand/build-otter.py` makes every image the site uses. Never redraw him, recolor him or generate new versions.

| Component | Where he is |
|---|---|
| `brand/OtterSurf.svelte` | Home page. He surfs a wave, and his board is the tangent line. |
| `brand/Tinker.svelte` | Pages where nothing else is going on: 404, welcome, empty lists. |
| `celebrate/TinkerHop.svelte` | The end of a lesson. The end of a module adds a graduation cap. |
| `lesson/StuckHint.svelte` | Looks in with a hint when someone has been stuck for a while. |
| `brand/OtterFigure.svelte` | The picture itself, plus the blink, the shades and the cap. The others use it. |

He stays out of lesson text and widgets. Once someone is doing math, the math is the only character. He also stays off error, consent and account-deletion screens.

He can be poked. A tap makes him hop with a burst of math symbols, typing "tinker" makes him bounce, the Konami code darkens his glasses for ten seconds, and every tenth tap gets a bigger burst. These stay undocumented in the product.

## Color

The otter is warm, so everything around him is cool. The page is river water and white, and his orange is the only warm color on the chrome.

### Brand and page

| Token | Role |
|---|---|
| `--river` | Links, active navigation, progress, small accents. |
| `--band-river` | Pale water behind the hero and closing sections. |
| `--band-sand`, `--band-mint`, `--band-butter` | Course map, success, and "where this shows up" notes. |
| `--site-bg`, `--site-surface`, `--demo-card`, `--demo-stage` | Page, quiet panel, widget card, chart area. |
| `--site-fg`, `--site-fg-muted`, `--site-border` | Text, secondary text, lines. |

Dark mode is the same river at night. It has its own values and is never an automatic inversion.

### Green

`--cta` is the one button that moves you forward, and `--ok` is a right answer. Nothing else is green. A page has one green button at a time.

### Chart inks

| Token | Use it for |
|---|---|
| `--ink-orange` | What the learner controls, and what follows directly from it, such as a tangent line. |
| `--ink-sea` | The first series, or the thing being studied. |
| `--ink-red` | The second series. Also a wrong answer or an error term. |
| `--ink-teal` | The third series, or a target. |
| `--ink-sun` | Highlights and fills. Too pale for a thin line or a small dot on white. |

Every pair passes a color-blindness check at full severity, in both themes. Coral used to sit next to red, and even people with typical vision could not tell them apart, so coral is gone.

- Words use the `-text` version, for example `--ink-sea-text`. The plain inks are too light to read.
- Words on a solid ink fill use the `-text` ink as the background and `--on-ink` for the words.
- Two things being compared are sea and red, or sea and orange. Color is never the only difference: label them too.
- No purple.

## Type

| Role | Face |
|---|---|
| Wordmark | Nunito 800 |
| Headings | Fraunces |
| Everything else | Inter |
| Code and matrices | The system monospace |
| Math | KaTeX, through `$...$` in lessons and `<Tex>` in widgets |

- Sentence case everywhere. CSS never changes the case of text. In math, `x` and `X` are different things, and an uppercase label once turned `a_n` into `A_N`.
- Body text is 16px or larger. Nothing in HTML is under 12px. Axis numbers are 12px, and may shrink to 10px on a phone.
- Numbers that change use `font-variant-numeric: tabular-nums`, so the line does not jitter.
- Headings are plain. No single word in italics or a second color.
- No small label above every heading. A label has to tell the reader something the heading does not.

## Space and shape

The unit is 4px: `--space-2xs` (2) through `--space-3xl` (64). Prose is at most `--max-prose` (68ch) wide.

Corners are `--radius-sm` (4) for code, `--radius-md` (8) for inputs, `--radius-lg` (12) for panels, `--radius-card` (20) for widgets, and a pill for buttons. Widgets share one soft shadow, `--shadow-card`. Shadows are never colored.

**Buttons.** The green button sits on a 4px shelf (`--cta-edge`) and travels down onto it when pressed. Secondary buttons do the same in the card color. Every button is at least 44px tall on a touch screen.

## Motion

`--motion-fast` (120ms) for hover and press, `--motion-normal` (240ms) for a state change, `--motion-slow` (480ms) for something entering. Ease with `--ease-out`.

With reduced motion on, nothing moves by itself: the river holds still, the otter stops breathing, confetti does not fire. Dragging still works, because the learner is doing the moving.

No parallax, no scroll hijacking, no fade-in on scroll.

## Sound and haptics

| Moment | Sound | Haptic |
|---|---|---|
| Step forward | `tick` | none |
| Right answer | `ding` | 10ms |
| Lesson finished | `chime` | 50ms |
| Module finished | `anthem` | 50, 100, 50 |
| Otter tapped | `jump` | none |

Sound answers an action and never plays on load. It is on by default, off by default for people who ask for reduced motion, and the switch is in the navigation bar. A sound that fails to load is silent.

## Progress

Mastery comes first: what you can do now, and what is ready to review. A module is finished when its lessons are finished. A skill counts as retained while its predicted recall is 90% or better.

- Progress works without an account, and moves into one when you create it.
- Lessons remember the step you were on.
- Nothing expires, and there is no streak, league, badge or leaderboard. Adults studying at night do not need another thing to fall behind on.
- No flames.
- Finishing something is a moment. Quitting is not: no guilt, no "are you sure", no email.

## Lessons

A lesson runs 15 to 40 minutes and is a stack of short steps. Each step makes one point.

1. Something to move, with one sentence saying what to try.
2. What just happened, in plain words, with the notation attached.
3. A question whose answer the learner can work out from the first two.

The last step says where the idea shows up in the transformer they will train.

**Checks.** The learner should be able to answer from what is on the page. Accept any correct form of a number: `0.75`, `3/4`, `.75` and `75%` are the same answer. A wrong answer gets a hint about the likely mistake, written for that question.

**Colors in text.** If the text says "the orange line", the widget shows an orange line, in both themes.

## Voice

Write the way a good tutor talks across a table: someone who knows the subject, likes you, and does not perform.

- Say the thing. "The slope is how fast you go up" beats "Slope can be thought of as a measure of steepness."
- Talk to one person, as "you". "We" is for something you are doing together.
- Short sentences when it is hard. Longer ones when it is not.
- Have an opinion. "This is the most useful identity in the course" is allowed, and so is "this notation is bad, and everyone uses it anyway".
- Name the mistake people make. "Most people multiply here. That is the trap."
- Jokes are welcome, one at a time, and never about the learner.
- Contractions are fine. Em dashes are not. Neither is a colon where a full stop would do.
- Do not write "it's not X, it's Y", "simply", "just", "obviously", "let's dive in", or three examples where two would do.
- Do not praise the learner for existing. "Right" is enough. Say what was right about it.

## Widgets

A widget is finished when all of this is true. `node scripts/qa/widgets.mjs` checks most of it.

1. **It teaches one thing** that the text around it names, and the learner can tell what to try without reading the text.
2. **Every control works** by mouse, touch and keyboard, has a name for screen readers, and changes something you can see.
3. **Handles look the same everywhere:** a dot in the color of the thing it moves, with an orange halo and a 44px touch area. They track the finger exactly.
4. **The numbers are right,** including at the ends of every slider and in every preset. No `NaN`, no `-0.00`, no "undefined".
5. **Nothing covers anything.** Labels do not collide, get cut off or sit on a line. It fits a 375px phone.
6. **Charts are not squashed.** Circles look round, and right angles look right, whenever the shape carries meaning.
7. **Math is typeset** with `<Tex>`, never as raw LaTeX or `a_1`.
8. **It lets go of the page.** A finger on a handle drags it. A finger anywhere else scrolls.
9. **It starts somewhere interesting,** with a reset when the learner can wreck it.
10. **Colors come from tokens** and hold up in both themes.

## Accessibility

Text is at least 4.5:1 on what is behind it, and marks are at least 3:1. Focus is always visible. Dialogs and menus close with Escape. Locked steps cannot be reached with the keyboard. Results are announced to screen readers. The site works at 200% zoom.

## Safari's toolbar

Safari 26 tints its toolbar from the page and ignores `theme-color`. Keep `.site-header` transparent, with the frosted glass on its `::before`, and keep an opaque `background-color: var(--site-bg)` on `<body>`. `CLAUDE.md` explains why, and lists what was tried and failed.

## Decisions

| Date | Decision |
|---|---|
| 2026-04-24 | Purple retired. It reads as generated by AI. |
| 2026-04-24 | Confetti is made of math symbols. |
| 2026-04-28 | Sounds are recorded samples. The synthesized ones sounded like an alarm clock. |
| 2026-05-29 | Safari 26 ignores `theme-color`, so the page itself sets the toolbar color. |
| 2026-06-11 | Buttons press down physically. |
| 2026-12-22 | The otter replaces the apple. Brand color moves from raspberry to river, because he brings the warmth. |
| 2026-12-22 | Orange is reserved for what you can move. Coral, pink and the old light orange are gone. |
| 2026-12-22 | Uppercase labels removed. They were changing the names of variables. |
| 2026-12-22 | Streaks, XP totals and badges dropped from this document. Mastery and "what is ready to review" replace them. |
