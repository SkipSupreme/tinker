# The capstone's model

The engine lives in `apps/docs/src/lib/m18`. These scripts run it on this machine's GPU, in a real browser.

| Script | What it does |
|---|---|
| `node scripts/m18/check-engine.mjs` | Checks the shaders in about ten seconds: scores against the CPU version, gradients against the slope of the loss, the same bytes from the same seed, and the run counts in the credits. Run it after touching a shader or `core.ts`. |
| `node scripts/m18/record-run.mjs` | Trains the reference model and the four broken runs again, in about three minutes. Do this after changing the recipe. The lessons quote what the model wrote, so read them again afterwards. `--broken` does only the broken ones. |
| `lab.mjs` | Opens the browser page the other two use. |
| `python3 scripts/m18/nanogpt_reference.py` | An older check. It trained the same shape of model in PyTorch, with a learning rate ten times lower, and wrote `docs/research/m18-nanogpt-reference.csv`. |
