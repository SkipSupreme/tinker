"""Records the training runs that module 16 shows: deeper models, and the LayerNorm in another place.

    python3 scripts/m16/depth_runs.py          trains at three depths and writes apps/docs/src/components/demos/depth-runs.ts
    python3 scripts/m16/depth_runs.py --check  trains only the first 48 steps of those, and says how far the file is off
    python3 scripts/m16/depth_runs.py --typed  trains the models whose losses are typed into a page, and says whether they're right

The lesson why-pre-ln draws the file in LnPlacementGrad, and two of the typed losses are in its BuildTheBlock. The
other three are in the table of blocks in stacking-n-and-the-full-forward-pass. On an M2 the first command takes about 14
minutes of processor time, the second 2 and the third 20. They only use two threads, so you can work next to them.

The model, its optimizer and the text come from scripts/m13/record_runs.py, which also trains the other four models
of BuildTheBlock. All this adds is a LayerNorm after the addition.

The numbers in the repo come from an M2 with Python 3.10.10, torch 2.11.0 and numpy 1.26.4. There, two and four threads
gave the same losses to the last digit we keep. Another machine rounds in its own way, so a loss can differ a little.
The two losses in BuildTheBlock are from its GPU, and a run on the processor can end a hundredth or two away.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

sys.path.append(str(Path(__file__).resolve().parents[1] / 'm13'))
import record_runs
from record_runs import CONTEXT, HELD_OUT, RECIPE, REPO, TRAINING, SideBySide, pieces_of, rate_at

DOCS = REPO / 'apps/docs/src'
OUT = DOCS / 'components/demos/depth-runs.ts'
# A GPU rounds differently every time, and after a few hundred steps you can see it. The processor doesn't.
record_runs.DEVICE = 'cpu'
torch.set_num_threads(2)

# The depth runs stop early, on the schedule of a run of 2,000 steps. The file has one number for every 8 steps.
STEPS, EVERY = 400, 8


class EitherSide(SideBySide):
    """The same model, but a version can have its LayerNorm after every addition instead of in front of every layer."""

    def __init__(self, versions, **shape):
        super().__init__(versions, **shape)
        self.after = torch.tensor([v['after'] for v in versions]).view(-1, 1, 1)

    # The next two do the same as in SideBySide. But the runs in the repo were made with these, and when you
    # work a sum out in another order, the last digit changes.

    def norm(self, x, name):
        z = x - x.mean(-1, keepdim=True)
        return self.weights[f'{name} gain'] * z / torch.sqrt((z * z).mean(-1, keepdim=True) + 1e-5) + self.weights[f'{name} bias']

    def attention(self, x, block):
        pieces = x.shape[0] * x.shape[1] // CONTEXT
        q, k, v = (t.reshape(pieces, CONTEXT, self.heads, -1).transpose(1, 2) for t in (x @ self.weights[f'{block} qkv']).split(self.width, -1))
        mixed = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        return mixed.transpose(1, 2).reshape(x.shape) @ self.weights[f'{block} mix']

    def top(self, read):
        """The finished row for every character, right before it meets the token table. `read` is [version, piece * CONTEXT]."""
        x = self.weights['tokens'].gather(1, read[..., None].expand(-1, -1, self.width))
        x = x + self.weights['places'].repeat(1, read.shape[1] // CONTEXT, 1)
        for b in range(self.blocks):
            for layer, name in ((self.attention, f'{b} attention'), (self.mlp, f'{b} mlp')):
                x = self.shortcut * x + layer(torch.where(self.after, x, self.norm(x, name)), b)
                x = torch.where(self.after, self.norm(x, name), x)
        # With the LayerNorm after the addition, the last layer has just had one.
        return torch.where(self.after, x, self.norm(x, 'last'))

    def losses(self, text, training=False):
        read, target = text[..., :-1].flatten(1), text[..., 1:].flatten(1)
        scores = torch.log_softmax(self.top(read) @ self.weights['tokens'].transpose(1, 2), -1)
        return -scores.gather(-1, target[..., None]).squeeze(-1).mean(1)


def train(changes, blocks, steps, batch):
    """Trains one version for every change, side by side. Gives back the model and the loss of every step."""
    versions = [RECIPE | {'after': False} | change for change in changes]
    model, dice, losses = EitherSide(versions, blocks=blocks), np.random.default_rng(1), []
    for step in range(steps):
        text = torch.from_numpy(pieces_of(TRAINING, batch, dice)).expand(len(versions), -1, -1)
        losses.append(model.step(text, [rate_at(step, 2000, v) for v in versions], step + 1))
        if step % 100 == 0:
            print(f'{blocks} blocks, step {step:4d}: ' + ' '.join(f'{loss:.2f}' for loss in losses[-1]), flush=True)
    return model, torch.stack(losses)


def exam(count):
    """The first pieces of held-out text that the course scores its runs on. Its own dice pick them, in heldOutLoss (lib/m18/train.ts)."""
    code = f"""import {{ seededRng }} from '{DOCS}/lib/m18/engine/rng.ts';
const where = seededRng('held out');
console.log(Array.from({{ length: {count} }}, () => Math.floor(where() * {len(HELD_OUT) - CONTEXT - 1})).join());"""
    starts = subprocess.run(['node', '--input-type=module', '-e', code], capture_output=True, text=True, check=True).stdout
    return torch.from_numpy(HELD_OUT[np.array([int(n) for n in starts.split(',')])[:, None] + np.arange(CONTEXT + 1)])


@torch.no_grad()
def loss_on(pieces, model):
    return torch.stack([model.losses(part.expand(model.count, -1, -1)) for part in pieces.split(64)]).mean(0).tolist()


@torch.no_grad()
def moved(model):
    """How far the finished row of the last letter moves when that letter becomes another one. 1 is as far as the row is long."""
    text = exam(8)[:, :-1]
    swapped = [text.clone() for _ in range(5)]
    for other, further in zip(swapped, (1, 9, 17, 33, 50)):
        other[:, -1] = (other[:, -1] + further) % len(record_runs.letters)

    def last_row(read):
        return model.top(read.flatten().expand(model.count, -1)).unflatten(1, (8, CONTEXT))[:, :, -1].flatten(1)

    row = last_row(text)
    return torch.stack([(last_row(other) - row).norm(dim=1) / row.norm(dim=1) for other in swapped]).mean(0).tolist()


def quoted(file, words):
    """Says whether the page has those exact words, with the numbers that came out just now."""
    there = words in (DOCS / file).read_text()
    print('  as written  ' if there else '  NOT in there', Path(file).name, repr(words), flush=True)


# The four versions that train side by side at every depth, in the order of the file.
PLACES = [{'after': after, 'warmup': warmup} for after in (False, True) for warmup in (100, 0)]


def at_depth(blocks, steps):
    """Trains the four versions with that many blocks. Gives back the model, and the losses as they are in the file."""
    model, losses = train(PLACES, blocks, steps, batch=8)
    return model, (100 * losses.unflatten(0, (-1, EVERY)).mean(1)).round().int().T.tolist()


def record():
    lines = []
    for blocks in (4, 12, 24):
        model, losses = at_depth(blocks, STEPS)
        for place, loss, end in zip(PLACES, losses, loss_on(exam(64), model)):
            norm, warmup = 'after' if place['after'] else 'front', json.dumps(place['warmup'] > 0)
            numbers = ','.join(map(str, loss))
            lines.append(f"  {{ blocks: {blocks}, norm: '{norm}', warmup: {warmup}, loss: [{numbers}], heldOut: {end:.2f} }},")
        if blocks == 12:
            # What the lesson says about these: "a completely different row" and "the same row again, down to the sixth digit".
            front, _, after, _ = moved(model)
            print(f'With another last letter, its row moves by {front:.0%} of its length. With the LayerNorm after, by {after:.0e} of it.')
    write(lines)


def check(steps=48):
    lines = iter([line for line in OUT.read_text().splitlines() if line.startswith('  { blocks:')])
    for blocks in (4, 12, 24):
        for place, loss in zip(PLACES, at_depth(blocks, steps)[1]):
            recorded = json.loads(next(lines).split('loss: ')[1].split(', heldOut')[0])
            off = max(abs(now - then) for now, then in zip(loss, recorded)) / 100
            print(f'  {place}: the first {len(loss)} numbers are within {off:.2f} of the file', flush=True)


HEADER = '''/**
 * The first 400 steps of the course's model at three depths, with the LayerNorm in front of
 * every layer or after every addition, and with and without the warmup. It's the course's own
 * recipe, with 8 pieces of text per step instead of 32. scripts/m16/depth_runs.py writes this
 * file, so change it there.
 *
 * `loss` is the training loss in hundredths, averaged over 8 steps at a time. `heldOut` was
 * measured after the last step, on 4,096 characters from the last tenth of the plays.
 */
export interface DepthRun {
  blocks: 4 | 12 | 24;
  norm: 'front' | 'after';
  warmup: boolean;
  loss: readonly number[];
  heldOut: number;
}

/** Steps in every run, and steps behind every number in `loss`. */
export const STEPS = 400;
export const EVERY = 8;

export const DEPTH_RUNS: readonly DepthRun[] = [
'''


def write(lines):
    OUT.write_text(HEADER + '\n'.join(lines) + '\n];\n')
    print('wrote', OUT.relative_to(REPO))


def typed():
    model, _ = train([{'after': True}, {'after': True, 'shortcut': 0.0}], blocks=4, steps=2000, batch=32)
    # The same text that scripts/m13/record_runs.py scores the other four on.
    shortcut, bare = loss_on(torch.from_numpy(pieces_of(HELD_OUT, 640, np.random.default_rng(99))), model)
    quoted('components/demos/BuildTheBlock.svelte', f'after: {{ shortcut: {shortcut:.2f}, bare: {bare:.2f} }},')
    for blocks in (0, 1, 2):
        model, _ = train([{}], blocks, steps=2000, batch=32)
        size = sum(matrix.numel() for matrix in model.weights.values())
        quoted('content/lessons/stacking-n-and-the-full-forward-pass.mdx', f"| {blocks or 'none'} | {size:,} | {loss_on(exam(640), model)[0]:.2f} |")


if __name__ == '__main__':
    jobs = {(): record, ('--check',): check, ('--typed',): typed}
    jobs.get(tuple(sys.argv[1:]), lambda: sys.exit(__doc__))()
