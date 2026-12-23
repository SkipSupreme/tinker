/** Puts Python where src/lib/python can fetch it, so that no lesson depends on somebody else's server. */
import { cpSync, mkdirSync } from 'node:fs';

const from = new URL('../node_modules/pyodide/', import.meta.url);
const to = new URL('../public/python/', import.meta.url);

mkdirSync(to, { recursive: true });
for (const file of ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) cpSync(new URL(file, from), new URL(file, to));
