# The capstone's model

The engine lives in `apps/docs/src/lib/m18`. These scripts run it on this machine's GPU, in a real browser.

| Script | What it does |
|---|---|
| `node scripts/m18/check-engine.mjs` | Checks the shaders in about half a minute: scores, gradients, clipping and AdamW against the CPU version, gradients against the slope of the loss, a clean start with new weights, the same bytes from the same seed, and the order and the run counts in the credits. Run it after touching a shader or `core.ts`. |
| `node scripts/m18/record-run.mjs` | Trains the reference model and the four broken runs again, in about three minutes. Do this after changing the recipe. The lessons quote what the model wrote, so read them again afterward. `--broken` does only the broken ones. `--steps 5000` prints the loss of a longer run and keeps nothing. That's where the 1.63 in `watch-it-learn` comes from. |
| `lab.mjs` | Opens the browser page the other two use. |
| `python3 scripts/m18/nanogpt_reference.py` | An older check. It trained the same shape of model in PyTorch, with a learning rate ten times lower, and wrote `docs/research/m18-nanogpt-reference.csv`. |

## Where it differs from PyTorch and nanoGPT

All of these are on purpose. Changing any of them changes every weight of a recorded run, and the lessons quote those runs. The last five match `nanogpt_reference.py`, so they only set the model apart from the nanoGPT repository.

- **Clipping.** A gradient that is too long gets multiplied by `limit / length`, as in the paper and in module 13. PyTorch's `clip_grad_norm_` divides by `length + 1e-6`, so its gradients come out up to a millionth shorter.
- **Which text it reads.** `getBatch` never picks the very last piece of the text. nanoGPT's `get_batch` can. That is one of about a million places to start.
- **GELU.** The shader uses the `tanh` approximation. PyTorch's `nn.GELU()` uses the exact one, with `erf`. They are at most 0.0005 apart.
- **What decays.** Weight decay is on for every table, LayerNorm's included. nanoGPT leaves out everything with one dimension.
- **How it starts.** Every matrix starts with a spread of 0.02. nanoGPT starts the two that write to the residual stream smaller, at `0.02 / sqrt(2 * n_layer)`.
- **Biases.** LayerNorm has one and no other layer does. nanoGPT has a single switch for all of them.
- **Warmup.** Step `it` of the climb runs at `(it + 1) / warmup` of the top rate. nanoGPT divides by `warmup + 1`.
