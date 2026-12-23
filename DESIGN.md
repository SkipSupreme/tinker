# Tinker design

This is the final design. Check any visual, sound, motion or wording decision against it. If the code and this file disagree, one of them is a bug.

Token values live in `apps/docs/src/styles/global.css`, and components never write a color or a speed of their own. No stylesheet reaches the emails or the color of the browser's own bars, so `server/email-templates.ts` and `Base.astro` have copies. `pnpm lint` finds colors that crept into a component. `src/styles/tokens.test.ts` compares the copies, and fails when two colors get too close to read or to tell apart.

## What Tinker is

Tinker teaches by letting you move things. The first course goes from the number line to a small GPT you train in your own browser. More subjects follow, some of them for kids.

It has to work for someone who last did math at school and for someone who writes software all day. Both should feel that it was made by a person who likes this stuff and respects their time.

The promise on the front page is "Learn by playing with the math." The sign-off is "Play. Learn. Grow."

## Philosophy

Each of these comes with a way to tell when we broke it.

1. **Hands before words.** The learner moves the thing first, and the paragraph after it explains what just happened. Broken when a paragraph describes a change the learner could have made themselves.

2. **Orange is yours.** An orange dot with a halo is something you can drag. Plain orange follows from it, the way a tangent line follows its point. The home page teaches this in the first five seconds by letting you drag the otter. Broken when something with a halo ignores your finger, or when you have to hunt for what moves.

3. **The math stays true.** We make hard things reachable. We never make them wrong. When a picture simplifies, the text says so. Broken when a careful reader finds a number, a label or a claim that does not hold.

4. **A wrong answer is information.** It costs nothing, locks nothing and is never counted against you. It gets a hint about the actual mistake. Broken when a learner feels judged, or guesses because looking is slower.

5. **Quiet until you do something.** Sound, motion and confetti answer an action. Two things get to start by themselves. The river on the home page moves for five seconds and comes to rest with the otter in a valley, where the slope reads 0.00. A model that has loaded writes a few lines, because you came to see that. Broken when anything else happens that the learner did not cause.

6. **One idea on screen.** A step makes one point, a widget shows one relationship, and there is one green button in sight. Broken when a caption needs the word "also".

## The otter

The otter's name is Tinker. It is a river otter in black glasses, hands on hips, about to try something. On the site we write "the otter" or "Tinker", never "he" or "she".

The artwork is `mascot.png` at the repo root, which git ignores. `scripts/brand/build-otter.py` makes every image the site uses. Never redraw the otter, recolor it or generate new versions.

| Component | Where the otter is |
|---|---|
| `brand/OtterSurf.svelte` | The home page. It surfs a wave, and the board is the tangent line. |
| `brand/OtterPage.astro` | Beside a few words and a way on: a page that isn't there, the welcome page, an empty list, the end of a review. It dozes off when there is nothing left to do. |
| `celebrate/TinkerHop.svelte` | The end of a lesson. The end of a module adds a graduation cap, and so does the certificate. |
| `lesson/StuckHint.svelte` | Looks in with a hint when someone has been stuck for a while. |
| `Nav.astro`, the course page | Just the head, beside the name and on the module you are in. |

`brand/OtterFigure.svelte` is the picture itself, with the blink, the shades and the cap.

The otter stays out of lesson text and widgets. Once someone is doing math, the math is the only character. It also stays off anything that went wrong, and off the dialog that deletes an account.

It can be poked. A tap makes it hop with a burst of math symbols, typing "tinker" makes it bounce, the Konami code darkens its glasses for ten seconds, and every tenth tap gets a bigger burst. These stay undocumented in the product.

## Color

The otter is warm, so everything around it is cool. The page is river water and white, and the otter's orange is the only strong warm color outside the charts. Sand and butter are barely there.

### Brand and page

| Token | Role |
|---|---|
| `--river`, `--river-fg` | Links, active navigation, progress, an option that is on, and the words on it. |
| `--water`, `--river-foam` | The river the otter surfs on, deep enough in both themes for white words, and its foam. |
| `--band-river` | Pale water behind the hero, the top of a lesson, a question and the certificate. |
| `--band-butter` | A hint, and a note that something didn't load. |
| `--band-mint`, `--band-sand` | The end of a lesson, and one section of the home page. |
| `--site-bg`, `--site-surface`, `--demo-card`, `--demo-stage` | Page, quiet panel, widget card, chart area. |
| `--site-fg`, `--site-fg-muted`, `--site-border` | Text, secondary text, lines. |
| `--input-bg`, `--input-border` | Boxes to type in and options to pick. The border has 3:1 contrast with everything it can sit on, because it is the only thing that says where to press. |
| `--site-focus` | The ring around what the keyboard is on, 2px wide and 3px away. |
| `--site-error` | A form that wasn't sent, and the button that deletes an account. A wrong answer in a lesson is `--ink-red`. |

Dark mode is the same river at night. It has its own values and is never an automatic inversion. The class `at-night` gives one element those values on any page. The credits at the end of the course use it, because credits roll on black. Paper is always white.

A contrast theme, such as the ones in Windows, replaces all of these colors and drops every background. So nothing may be said by a background alone. One block in `global.css` gives charts, sliders, bars and whatever is switched on a color from the theme.

### Green

`--cta` is the one button that moves you forward, and `--ok` is a right answer or a goal you have met. Nothing else is green.

### Chart inks

| Token | Use it for |
|---|---|
| `--ink-orange` | What the learner controls, and what follows directly from it, such as a tangent line. |
| `--ink-sea` | The first series, or the thing being studied. |
| `--ink-red` | The second series. Also a wrong answer or an error term. |
| `--ink-teal` | The third series, or a target. |
| `--ink-sun` | Highlights and fills. Too pale for a thin line or a small dot on white. |

Every pair stays apart for somebody with only two kinds of cones, in both themes, and a test checks it. Coral used to sit next to red, and even people with full color vision could not tell them apart, so coral is gone.

- Words use the `-text` version, for example `--ink-sea-text`. The plain inks are too light to read.
- Words on a solid ink fill use the `-text` ink as the background and `--on-ink` for the words.
- Everything that can be dragged has an orange halo. The dot inside is orange as well, unless it is the end of something with a color of its own, like the tip of a blue arrow.
- Two things being compared are sea and red, or sea and orange. Color is never the only difference: label them too.
- No purple.
- Code uses the same inks: keywords red, names sea, strings teal, numbers sun, comments muted. `global.css` maps them once, for both themes.

## Type

| Role | Face |
|---|---|
| Wordmark | Nunito 800 |
| Headings | Fraunces |
| Everything else | Inter |
| Code and matrices | The system monospace |
| Math | KaTeX, through `$...$` in lessons and `<Tex>` in widgets |

- Sentence case everywhere. CSS never changes the case of text. In math, `x` and `X` are different things, and an uppercase label once turned `a_n` into `A_N`.
- Text is 16px. Small print is 14 or 15, a lead is 18, and headings start at 20. Nothing in HTML is under 12px, which is for a letter in a cell or a number under a bar.
- Axis numbers use the formula typeface at 14px, so they match the math beside them, and may shrink to 11.5px on a phone. Thousands get a comma.
- Numbers that change use `font-variant-numeric: tabular-nums`, so the line does not jitter. Put it on the number and never on a whole sentence.
- Monospace is for code, for the letters a model reads and writes one at a time, and for vectors and matrices. A number in a sentence or a readout is set in Inter like the rest.
- A page that a model wrote is set in Fraunces, like a page of a book.
- Headings are plain. No single word in italics or a second color.
- No small label above every heading. A label has to tell the reader something the heading does not.
- The title of a lesson inside a sentence is in quotes. Some titles are questions, so put it where no full stop follows: `"What is a derivative?" is where you left off.`

## Space and shape

There is no spacing grid. Space is set by eye, in `rem` so that it grows with the text. Prose is at most `--max-prose` (68ch) wide.

Corners are `--radius-sm` (4) for code in a sentence, `--radius-md` (8) for text boxes and blocks of code, `--radius-lg` (12) for panels, `--radius-card` (20) for widgets and questions, and `--radius-pill` for buttons. Bars and swatches have 2 or 3px. Widgets share one soft shadow, `--shadow-card`, with a touch of river in it.

**Buttons.** What does something is a `.button`, in `global.css`. `button go` is green, sits on a 4px shelf and travels down onto it when pressed. `button plain` does the same in the card color. `button quiet` looks like a link and is for the lesser choice, such as a reset. The one that deletes an account is red. Every button is at least 44px tall on a touch screen. Two that end a page go into a `.go-on`, which makes them as wide as each other on a phone.

**Options.** One of a few things to choose from is a `.pill`, with an `--input-border` outline and `aria-pressed`. The one that is on is filled with `--river`. A widget may fill it with an ink instead when the choice belongs to something drawn in that ink. An option that needs two lines is a card. Something that is on or off reads "On" and "Off", in that order.

**Boxes to type in** are a `.textbox`, 48px high, with a label that stays when you type. When a form can't be sent, one red line above the button says what to do about it, in our words. The box it is about gets a red edge and the focus.

**Questions** sit on a `--band-river` panel. Options with one right answer are radio buttons, so the arrow keys go through them.

## Motion

`--motion-fast` (120ms) for hover and press, `--motion-normal` (240ms) for a state change, `--motion-slow` (480ms) for something entering. Ease with `--ease-out`.

The otter keeps its own time. A hop takes 520ms and the bounce at the end of a lesson 900, because an animal that moves in 240ms looks like a button.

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
- Lessons remember the step you were on, and "Continue" opens it. Only doing a step moves your place. Looking something up in another lesson doesn't, and it doesn't undo what the quiz said either.
- Nothing expires, and there is no streak, league, badge or leaderboard. Adults studying at night do not need another thing to fall behind on.
- No flames.
- Finishing something is a moment. Leaving is not. Close a lesson halfway, turn off emails or stop for a year, and nothing asks why.
- Deleting an account is different, because it can't be undone. That screen says exactly what goes and asks once more.

## Lessons

Most lessons take 10 to 20 minutes, and none takes more than half an hour. A lesson is a stack of short steps, and each step makes one point.

1. Something to move, with one sentence saying what to try.
2. What just happened, in plain words, with the notation attached.
3. A question whose answer the learner can work out from the first two.

The last step says where the idea shows up in the transformer they will train.

The bar says "Step 4 of 13", and a press on it opens the list of steps. Every step has an address, `/lessons/vectors/#adding-arrows`, and an address opens its step for anybody, whether they have got that far or not. A step's title is its name there and in the learner's record, so change one only for a reason. Enter presses the green button of the step you are on, and a digit goes into its box.

**Checks.** The learner should be able to answer from what is on the page. Accept any correct form of a number: `0.75`, `3/4`, `.75` and `75%` are the same answer. So is `0,75`, because half the world writes a comma there, which makes `1,835` right for 1.835 as well as for 1835. Accept nothing else. Only an answer that has to be rounded gets a `tolerance`, and only a question that asks for a percentage gets `percent`, which reads 37.5 as 37.5%. A box with a tolerance calculates, so `-ln(0.13)` is an answer and nobody has to look for a calculator. Where the calculation is the question ("Without a calculator, what is log 300?") switch it off with `calculator={false}`. Every question carries three kinds of help:

- `hint` points at the next move. It never gives the answer away.
- `mistakes`, or `why` on a wrong choice, answers one particular wrong answer. It says what the learner did, then turns them around.
- `why` comes after the right answer and says what makes it right.

"Show me the answer" is there after three different wrong tries, or as soon as the hint is open. The same wrong answer twice is one try. Afterward a learner can ask what is wrong with the other options, and can try the question again. That second try counts for nothing, because an answer given minutes later says little about what will still be there in a month.

A question keeps its `id` for life, because people's review schedules hang on it. Ask something different and it gets a new one.

**Rows.** A vector is a row and a layer is `x @ W`, because that is how the code stores them. Most textbooks use columns. Say so wherever the two come out different.

**Units.** Logarithms are natural, so losses are in nats. Convert before comparing with anything in bits.

**Colors in text.** If the text says "the orange line", the widget shows an orange line, in both themes.

**Formulas.** One that stands on its own line has to fit a 375px phone. A learner can't tell that it scrolls, and the part they miss is usually the answer. A formula inside a sentence stays on one line with the punctuation touching it, which `lib/keep-together.ts` takes care of.

## Voice

Write the way a good tutor talks across a table: someone who knows the subject, likes you, and does not perform.

- Say the thing. "The slope is how fast you go up" beats "Slope can be thought of as a measure of steepness."
- Talk to one person, as "you". "We" is for something you are doing together, or for the people who make the site when something broke on our side.
- Short sentences when it is hard. Longer ones when it is not.
- Have an opinion. "This is the most useful identity in the course" is allowed, and so is "this notation is bad, and everyone uses it anyway".
- Name the mistake people make. "Most people multiply here. That is the trap."
- Jokes are welcome, one at a time, and never about the learner.
- Contractions are fine. Em dashes are not. Neither is a colon where a full stop would do.
- Do not write "it's not X, it's Y", "simply", "obviously", "just" when it means "easy", "let's dive in", or three examples where two would do.
- Do not praise the learner for existing. "Right" is enough. Say what was right about it.
- Give people credit by name and by what they found out. Write around "he" and "she" unless you know.

## Widgets

A widget is finished when all of this is true. `node scripts/qa/widgets.mjs` checks most of it.

1. **It teaches one thing** that the text around it names. Its first line is bold and says what to try, so the learner can start without reading the text. If there is something to find, `Goals.svelte` lists it and ticks it off.
2. **Every control works** by mouse, touch and keyboard, has a name for screen readers, and changes something you can see.
3. **Handles look the same everywhere:** a dot in the color of the thing it moves, with an orange halo and a 44px touch area. They track the finger exactly. Somebody who can't hold and drag taps the handle, then taps where it should go. A screen reader hears the coordinates, or the words in `says` when those mean more, such as "10%".
4. **The numbers are right,** including at the ends of every slider and in every preset. No `NaN`, no `-0.00`, no "undefined". A picture of something a model learned comes from a model that learned it, or says that it was arranged by hand.
5. **Nothing covers anything.** Labels do not collide, get cut off or sit on a line. It fits a 375px phone.
6. **Charts are not squashed.** Circles look round, and right angles look right, whenever the shape carries meaning.
7. **Math is typeset** with `<Tex>`, never as raw LaTeX or `a_1`.
8. **It lets go of the page.** A finger on a handle drags it. A finger anywhere else scrolls. `MovablePoint` does this already. A handle you draw yourself needs `touch-action: none` in its `style`.
9. **It starts somewhere interesting,** with a reset when the learner can wreck it.
10. **Colors come from tokens** and hold up in both themes.

Until its script has loaded, a widget is a picture of itself. The next step's widget loads while the learner is on this one. A tap on one of its buttons counts as soon as it works, and a widget that can't load says so.

## Accessibility

Text is at least 4.5:1 on what is behind it, and marks are at least 3:1. Focus is always visible. Dialogs and menus close with Escape. Locked steps cannot be reached with the keyboard. Results are announced to screen readers. Formulas have a name in words, which `lib/speak.ts` writes. The site works at 200% zoom, with a contrast theme, and on paper, where a lesson prints with every step open and no buttons. `apps/docs/A11Y.md` lists what a person has to check.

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
| 2026-12-22 | The otter replaces the apple. Brand color moves from raspberry to river, because the otter brings the warmth. |
| 2026-12-22 | Orange is reserved for what you can move. Coral, pink and the old light orange are gone. |
| 2026-12-22 | Uppercase labels removed. They were changing the names of variables. |
| 2026-12-22 | Streaks, XP totals and badges dropped from this document. Mastery and "what is ready to review" replace them. |
| 2026-12-22 | Vectors are rows through the whole course. The lessons used to promise rows and teach columns. |
| 2026-12-22 | The capstone shows what the learner's own model did, and falls back to a run we recorded. Nothing in it is made up. |
| 2026-12-23 | The river comes to rest. It used to move for as long as the page was open. |
| 2026-12-23 | A handle can be picked up with a tap and put down with another, for hands that can't drag. |
| 2026-12-23 | Purple and pink are gone from the chart engine too, so nobody can pick them by accident. |
