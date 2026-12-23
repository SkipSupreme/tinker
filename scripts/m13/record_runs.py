"""Records the training runs that module 13 shows.

    python3 scripts/m13/record_runs.py

It trains the model of module 18 (apps/docs/src/lib/m18) over and over, each time with something
changed, and writes apps/docs/src/components/demos/training-runs.ts. The widgets LossCurveDoctor and
WarmupStabilizer draw those runs, and the lessons quote them. After running it, run training-runs.test.ts
next to that file. It fails if a lesson says something the runs no longer show.

It reads the plays from apps/docs/public/m18/tinyshakespeare.txt. The seed is 1 unless a run has its
own. It decides the starting weights and which pieces of text come when, so runs that share it differ
only in what was changed.

The file in the repo was written with Python 3.10.10, torch 2.11.0 and numpy 1.26.4 on an M2. A GPU
doesn't round the same way every time, so another recording can differ by a hundredth or two, even on the
same machine. The runs that blow up can do it at another step.
"""
import json
import math
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / 'apps/docs/src/components/demos/training-runs.ts'
DEVICE = 'mps' if torch.backends.mps.is_available() else 'cuda' if torch.cuda.is_available() else 'cpu'

plays = (REPO / 'apps/docs/public/m18/tinyshakespeare.txt').read_text()
letters = {c: i for i, c in enumerate(sorted(set(plays)))}
ids = np.array([letters[c] for c in plays])
TRAINING, HELD_OUT = np.split(ids, [int(0.9 * len(ids))])
CONTEXT, BATCH = 64, 32

RECIPE = {
    'norm': True,         # a LayerNorm in front of every layer and one at the end
    'shortcut': 1.0,      # what the input is multiplied by before it's added to the output
    'start': 0.02,        # standard deviation of the starting weights
    'gpt2_start': False,  # GPT-2 starts the last weights of each layer smaller, by the root of the number of layers
    'rate': 0.003,
    'warmup': 100,
    'clip': 1.0,
    'decay': 0.1,
    'dropout': 0.0,
    'text': None,         # how many characters of the training text it gets, if not all of them
    'seed': 1,
}

# WarmupStabilizer takes the model apart. The names here are the ones the widgets use.
APART = {
    'full': {},
    'fullCold': {'warmup': 0},
    'noNorm': {'norm': False},
    'noNormCold': {'norm': False, 'warmup': 0},
    'noShortcut': {'shortcut': 0.0},
    'noShortcutCold': {'shortcut': 0.0, 'warmup': 0},
    'neither': {'shortcut': 0.0, 'norm': False},
    'neitherCold': {'shortcut': 0.0, 'norm': False, 'warmup': 0},
}
# LossCurveDoctor's patients, and what helps them or doesn't.
PATIENTS = {
    'little': {'text': 20_000},
    'littleDropout': {'text': 20_000, 'dropout': 0.2},
    'dropout': {'dropout': 0.2},
    'zeros': {'start': 0.0},
    'zerosFast': {'start': 0.0, 'rate': 0.03},
}
# The rate climbs all the way to ten times the usual one, and there's no LayerNorm and no clipping to hold
# the steps back. So it learns for a while and then blows up, sooner or later. Look at these again after
# recording, because rounding decides when.
CLIMB = {'rate': 0.03, 'warmup': 500, 'clip': None}
WILD_PATIENTS = {
    'wild': {**CLIMB, 'norm': False},
    'wildClipped': {**CLIMB, 'norm': False, 'clip': 1.0},
    'wildSlower': {**CLIMB, 'norm': False, 'rate': 0.003},
    'wildAgain': {**CLIMB, 'norm': False, 'seed': 2},
}
TINY = {'blocks': 1, 'width': 8, 'heads': 2}
TINY_PATIENTS = {'tiny': {}, 'tinyDropout': {'dropout': 0.2}}

# The lessons only quote how these went.
QUOTED = {
    'otherSeed': {'seed': 2},
    'thirdSeed': {'seed': 3},
    'gpt2Start': {'gpt2_start': True},
    'smallStart': {'start': 0.002},
    'bigStart': {'start': 0.1},
    'bigStartOtherSeed': {'start': 0.1, 'seed': 2},
    'bigStartThirdSeed': {'start': 0.1, 'seed': 3},
    'hugeStart': {'start': 1.0},
    'noDecay': {'decay': 0.0},
    'moreDecay': {'decay': 1.0},
    'littleNoDecay': {'text': 20_000, 'decay': 0.0},
    'littleMoreDecay': {'text': 20_000, 'decay': 1.0},
    'text5k': {'text': 5_000},
    'text50k': {'text': 50_000},
    'text200k': {'text': 200_000},
}
QUOTED_WILD = {'wildWithNorm': CLIMB, 'wilderWithNorm': {**CLIMB, 'rate': 0.3}}


class SideBySide:
    """Several versions of the model at once. Every tensor has one slice for each version."""

    def __init__(self, versions, blocks=4, width=64, heads=4):
        self.count, self.blocks, self.width, self.heads = len(versions), blocks, width, heads
        dice = [torch.Generator().manual_seed(v['seed']) for v in versions]

        def draw(rows, columns, last=False):
            sizes = [v['start'] / (math.sqrt(2 * blocks) if last and v['gpt2_start'] else 1) for v in versions]
            return torch.stack([torch.randn(rows, columns, generator=g) * s for g, s in zip(dice, sizes)]).to(DEVICE)

        def row(value):
            return torch.full((self.count, 1, width), value, device=DEVICE)

        self.weights = {'tokens': draw(len(letters), width), 'places': draw(CONTEXT, width)}
        for b in range(blocks):
            self.weights |= {
                f'{b} attention gain': row(1.0), f'{b} attention bias': row(0.0),
                f'{b} qkv': draw(width, 3 * width), f'{b} mix': draw(width, width, last=True),
                f'{b} mlp gain': row(1.0), f'{b} mlp bias': row(0.0),
                f'{b} up': draw(width, 4 * width), f'{b} down': draw(4 * width, width, last=True),
            }
        self.weights |= {'last gain': row(1.0), 'last bias': row(0.0)}
        for w in self.weights.values():
            w.requires_grad_()
        self.averages = {name: (torch.zeros_like(w), torch.zeros_like(w)) for name, w in self.weights.items()}

        def each(value):
            return torch.tensor([float(value(v)) for v in versions], device=DEVICE).view(-1, 1, 1)

        self.has_norm, self.shortcut = each(lambda v: v['norm']), each(lambda v: v['shortcut'])
        self.dropout, self.decay = each(lambda v: v['dropout']), each(lambda v: v['decay'])
        self.clip = each(lambda v: v['clip'] or math.inf)
        self.triangle = torch.triu(torch.full((CONTEXT, CONTEXT), -math.inf, device=DEVICE), 1)

    def norm(self, x, name):
        """LayerNorm for the versions that have it, and nothing for the others."""
        z = x - x.mean(-1, keepdim=True)
        z = z / torch.sqrt((z * z).mean(-1, keepdim=True) + 1e-5)
        return torch.where(self.has_norm > 0, self.weights[f'{name} gain'] * z + self.weights[f'{name} bias'], x)

    def drop(self, x, training):
        if not training or not self.dropout.any():
            return x
        return x * (torch.rand_like(x) >= self.dropout) / (1 - self.dropout)

    def attention(self, x, block):
        pieces = self.count * (x.shape[1] // CONTEXT)
        size = self.width // self.heads

        def split(t):
            return t.reshape(pieces, CONTEXT, self.heads, size).transpose(1, 2).reshape(-1, CONTEXT, size)

        q, k, v = map(split, (x @ self.weights[f'{block} qkv']).split(self.width, -1))
        shares = torch.softmax(q @ k.transpose(1, 2) / math.sqrt(size) + self.triangle, -1)
        mixed = (shares @ v).view(pieces, self.heads, CONTEXT, size).transpose(1, 2).reshape(x.shape)
        return mixed @ self.weights[f'{block} mix']

    def mlp(self, x, block):
        return F.gelu(x @ self.weights[f'{block} up'], approximate='tanh') @ self.weights[f'{block} down']

    def losses(self, text, training=False):
        """One loss for each version. `text` is [version, piece, CONTEXT + 1]."""
        read, target = text[..., :-1].flatten(1), text[..., 1:].flatten(1)
        tokens = self.weights['tokens']
        x = tokens.gather(1, read[..., None].expand(-1, -1, self.width)) + self.weights['places'].repeat(1, text.shape[1], 1)
        x = self.drop(x, training)
        for b in range(self.blocks):
            for layer, name in ((self.attention, f'{b} attention'), (self.mlp, f'{b} mlp')):
                x = self.shortcut * x + self.drop(layer(self.norm(x, name), b), training)
        scores = torch.log_softmax(self.norm(x, 'last') @ tokens.transpose(1, 2), -1)
        return -scores.gather(-1, target[..., None]).squeeze(-1).mean(1)

    def step(self, text, rates, t):
        """One step of AdamW with clipping, the way lib/m18 does it: the decay goes first, and pulls on everything."""
        losses = self.losses(text, training=True)
        slopes = torch.autograd.grad(losses.sum(), list(self.weights.values()), allow_unused=True)
        slopes = [torch.zeros_like(w) if g is None else g for g, w in zip(slopes, self.weights.values())]
        with torch.no_grad():
            length = torch.sqrt(sum((g * g).flatten(1).sum(1) for g in slopes)).view(-1, 1, 1)
            shrink = torch.clamp(self.clip / length, max=1.0)
            rate = torch.tensor(rates, dtype=torch.float32, device=DEVICE).view(-1, 1, 1)
            for (name, w), g in zip(self.weights.items(), slopes):
                mean, square = self.averages[name]
                g = g * shrink
                mean.mul_(0.9).add_(g, alpha=0.1)
                square.mul_(0.95).addcmul_(g, g, value=0.05)
                w.mul_(1 - rate * self.decay)
                w.sub_(rate * (mean / (1 - 0.9 ** t)) / (torch.sqrt(square / (1 - 0.95 ** t)) + 1e-8))
        return losses.detach()


def rate_at(step, steps, v):
    if step < v['warmup']:
        return v['rate'] * (step + 1) / v['warmup']
    done = (step - v['warmup']) / (steps - v['warmup'])
    return v['rate'] * (0.1 + 0.45 * (1 + math.cos(math.pi * done)))


def pieces_of(text, count, dice):
    starts = dice.integers(0, len(text) - CONTEXT - 1, size=count)
    return text[starts[:, None] + np.arange(CONTEXT + 1)]


def hundredths(loss):
    """A run can break off. From then on its loss isn't a number, and the file has a null."""
    return round(100 * loss) if math.isfinite(loss) else None


def train(changes, steps=2000, **shape):
    """Trains one version for every entry and gives back its losses, in hundredths."""
    versions = [RECIPE | change for change in changes.values()]
    model = SideBySide(versions, **shape)
    dice = [np.random.default_rng(v['seed']) for v in versions]
    texts = [TRAINING[:v['text']] for v in versions]
    exam = torch.from_numpy(pieces_of(HELD_OUT, 640, np.random.default_rng(99))).to(DEVICE).split(80)
    torch.manual_seed(1)

    @torch.no_grad()
    def held_out():
        return torch.stack([model.losses(part.expand(len(versions), -1, -1)) for part in exam]).mean(0).tolist()

    losses, marks = [], []
    for step in range(steps):
        if step % (steps // 20) == 0:
            marks.append(held_out())
            print(f'step {step:5d} of {steps}: ' + ' '.join(f'{m:.2f}' for m in marks[-1]), flush=True)
        text = torch.from_numpy(np.stack([pieces_of(t, BATCH, d) for t, d in zip(texts, dice)])).to(DEVICE)
        losses.append(model.step(text, [rate_at(step, steps, v) for v in versions], step + 1))
    marks.append(held_out())

    losses = torch.stack(losses).cpu().numpy()
    kept = [*range(0, steps, steps // 250), steps - 1]
    runs = {}
    for i, name in enumerate(changes):
        runs[name] = {
            'steps': steps,
            'loss': [hundredths(float(losses[step, i])) for step in kept],
            'heldOut': [hundredths(mark[i]) for mark in marks],
        }
        print(f"{name:22s} ends at {marks[-1][i]:.3f}, and at {losses[-50:, i].mean():.3f} on its own text")
    return runs


HEADER = '''/**
 * Real training runs of module 18's model, and of versions with something changed.
 * scripts/m13/record_runs.py writes this file, so change it there.
 */
import type { TrainingRun } from './run-chart';
'''


def write(shown, quoted):
    def line(name, value):
        return f"  {name}: {json.dumps(value)},".replace('"', '')

    OUT.write_text('\n'.join([
        HEADER,
        'const RECORDED = {', *(line(*run) for run in shown.items()), '} satisfies Record<string, TrainingRun>;',
        '',
        'export type RunName = keyof typeof RECORDED;',
        'export const RUNS: Record<RunName, TrainingRun> = RECORDED;',
        '',
        '/** Held-out losses of runs that the lessons mention and no widget draws. */',
        'export const QUOTED = {', *(line(name, run['heldOut']) for name, run in quoted.items()), '};',
        '',
    ]))
    print('wrote', OUT.relative_to(REPO))


def main():
    apart = train(APART)
    rest = train(PATIENTS | QUOTED)
    wild = train(WILD_PATIENTS | QUOTED_WILD, steps=500)
    tiny = train(TINY_PATIENTS, **TINY) | train({'tinyLong': {}}, steps=6000, **TINY)
    everything = apart | rest | wild | tiny
    quoted = {name: everything.pop(name) for name in QUOTED | QUOTED_WILD}
    write(everything, quoted)


if __name__ == '__main__':
    main()
