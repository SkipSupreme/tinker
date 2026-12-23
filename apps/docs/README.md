# The site

Astro 7, Svelte 5 and MDX, deployed to a Cloudflare Worker. Lessons are static files. Accounts, progress, notes and reviews are server routes backed by D1 and Better Auth.

## Where things are

| Path | What |
|---|---|
| `src/content/lessons` | One MDX file for each lesson |
| `src/content/modules` | One file for each module, with its place in the course |
| `src/components/demos` | The widgets, one file each |
| `src/components/lesson` | Steps, questions, the notes drawer |
| `src/lib` | What runs in the browser: checking answers, the lesson player, progress, reviews |
| `src/lib/m18` | The GPT of the last module |
| `src/server` and `src/pages/api` | What runs on the Worker |
| `migrations` | The database, in order |

## Writing a lesson

A lesson is a stack of steps. `DESIGN.md` has the rules for its shape and voice.

```mdx
<Step title="Rise over run">
Drag either dot and watch the number.

<SlopeOfLine client:visible />
</Step>

<StepCheck id="slopes#rise-over-run" title="Your turn" answer={0.75} prompt="slope ="
  hint="How far up, for each step across?"
  why="It goes up 3 for every 4 across, so $\frac{3}{4}$."
  mistakes={{ '4/3': "That's run over rise. Slope is rise over run." }}
>
A line goes through (0, 0) and (4, 3). What is its slope?
</StepCheck>
```

- `StepChoice` asks a question with options. The comments at the top of both files say what they take.
- An `id` is for life, because review schedules point at it. A different question gets a new one.
- `transformer` in the frontmatter says where the idea turns up in the GPT. It shows when someone finishes.
- `pnpm -F docs questions` checks every question and rewrites `src/generated/step-prompts.json`, which the review page reads. The build does it too, and stops if a question is broken.

## Checking it

```bash
pnpm -F docs test                  # unit tests, and the API against SQLite in memory
pnpm -F docs exec astro check      # types. The build doesn't check them
pnpm lint                          # CSS: colors and speeds come from tokens
pnpm test:e2e                      # after a build: the main pages, and the charts against saved pictures
```

Widgets, one at a time, straight from source:

```bash
pnpm bench                         # http://localhost:4400/?w=SlopeOfLine&theme=dark
node scripts/qa/widgets.mjs        # works every control on every widget, in every way a lesson uses it
node scripts/qa/widgets.mjs --lessons what-is-a-derivative            # only that lesson's
node scripts/qa/shots.mjs out.png SlopeOfLine TangentDemo --phone --dark
```

The whole site, built, with an empty database and made-up secrets:

```bash
pnpm -F docs build && node scripts/qa/serve.mjs                 # http://localhost:4330
node scripts/qa/lessons.mjs --base http://localhost:4330        # takes all the lessons, wrong answers included, and again on a phone
node scripts/qa/account.mjs --base http://localhost:4330        # one account, from sign-up to deletion
```

Add `--browser webkit` for Safari's engine. If you change what these look for, run `node --test scripts/qa/qa.test.mjs`. It plants faults and makes sure they get caught. `node scripts/m18/check-engine.mjs` checks the GPT on this machine's GPU.

## Deploying

```bash
pnpm -F docs build
pnpm -F docs db:migrate:remote     # only if there is a new migration
cd apps/docs && pnpm dlx wrangler@latest deploy
```

The Worker needs three secrets, set with `wrangler secret put`: `BETTER_AUTH_SECRET`, `UNSUBSCRIBE_HMAC_SECRET` and `RESEND_API_KEY`. The Resend key needs full access, because the site asks Resend whether it may send from the domain yet. "Forgot your password?" stays hidden until it may.

An account becomes an admin by hand, and then it can open `/admin`:

```bash
cd apps/docs && pnpm dlx wrangler@latest d1 execute tinker --remote \
  --command "UPDATE user SET role = 'admin' WHERE email = 'you@example.com'"
```
