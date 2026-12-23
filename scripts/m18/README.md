# The capstone's model

The engine lives in `apps/docs/src/lib/m18`. These scripts run it on this machine's GPU, in a real browser.

| Script | What it does |
|---|---|
| `node scripts/m18/check-engine.mjs` | Checks the shaders in about half a minute: scores against the CPU version, gradients against the slope of the loss, a clean start with new weights, the same bytes from the same seed, and the run counts in the credits. Run it after touching a shader or `core.ts`. |
| `node scripts/m18/record-run.mjs` | Trains the reference model and the four broken runs again, in about three minutes. Do this after changing the recipe. The lessons quote what the model wrote, so read them again afterwards. `--broken` does only the broken ones. |
| `lab.mjs` | Opens the browser page the other two use. |
| `python3 scripts/m18/nanogpt_reference.py` | An older check. It trained the same shape of model in PyTorch, with a learning rate ten times lower, and wrote `docs/research/m18-nanogpt-reference.csv`. |

## Where it differs from PyTorch and nanoGPT

Both of these are on purpose. Changing either one changes every weight of a recorded run, and the lessons quote those runs.

- **Clipping.** A gradient that is too long gets multiplied by `limit / length`, as in the paper and in module 13. PyTorch's `clip_grad_norm_` divides by `length + 1e-6`, so its gradients come out up to a millionth shorter.
- **Which text it reads.** `getBatch` never picks the very last piece of the text. nanoGPT's `get_batch` can. That is one of about a million places to start.
