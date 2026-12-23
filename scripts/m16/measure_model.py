"""Measures the course's recorded model for module 16. It trains nothing and takes about a minute.

    python3 scripts/m16/measure_model.py

It switches pieces of the model off, in all 512 combinations, and writes the losses to
apps/docs/src/components/demos/ablation.ts. AblationLab shows them in the lesson stacking-n-and-the-full-forward-pass.
It also measures what two more lessons say about the residual stream, residual-stream-as-the-object and why-pre-ln, and
says whether they have it right.

The model is apps/docs/public/m18/reference.bin. When scripts/m18/record-run.mjs has recorded another one, run this again.
"""
import numpy as np
import torch
import torch.nn.functional as F

from depth_runs import DOCS, RECIPE, REPO, SideBySide, exam, quoted

OUT = DOCS / 'components/demos/ablation.ts'
# Four blocks with two layers each, from the bottom up, and one more bit for the last LayerNorm.
LAYERS, LAST_NORM = 8, 1 << 8


def recorded_model():
    """The file starts with 512 bytes about itself. Then come the weights, in the same order as in SideBySide."""
    model = SideBySide([RECIPE])
    numbers = torch.from_numpy(np.fromfile(REPO / 'apps/docs/public/m18/reference.bin', np.float32, offset=512))
    for matrix, its in zip(model.weights.values(), numbers.split([matrix.numel() for matrix in model.weights.values()])):
        matrix.data = its.view(matrix.shape)
    return model


@torch.no_grad()
def measure(model, text):
    """The loss and the share of right guesses, for every set of pieces switched off. And how big a number in the row is, at the bottom and at the top."""
    read, target = text[:, :-1].flatten(), text[:, 1:].flatten()
    tokens, losses, right = model.weights['tokens'][0], {}, {}

    def climb(x, layer, off):
        """Takes both ways past every layer, with its row added and without."""
        if layer == LAYERS:
            for bit, row in ((0, model.norm(x, 'last')), (LAST_NORM, x)):
                scores = row[0] @ tokens.T
                losses[off | bit] = F.cross_entropy(scores, target).item()
                right[off | bit] = (scores.argmax(-1) == target).float().mean().item()
            return x
        block, name = layer // 2, ('attention', 'mlp')[layer % 2]
        makes = {'attention': model.attention, 'mlp': model.mlp}[name]
        climb(x, layer + 1, off | 1 << layer)
        return climb(x + makes(model.norm(x, f'{block} {name}'), block), layer + 1, off)

    start = tokens[read] + model.weights['places'][0].repeat(len(text), 1)
    top = climb(start[None], 0, 0)
    return losses, right, [x.pow(2).mean().sqrt().item() for x in (start, top)]


HEADER = '''/**
 * The loss of the trained model with pieces switched off, in thousandths of a nat.
 *
 * Bit i of the place in this list is on when piece i of ADDED (stream.ts) added zeros instead
 * of its own row, and bit 8 when the last LayerNorm was skipped. So LOSS[0] is the whole
 * model, and LOSS[0b10] is the model without the MLP of block 1. Nothing was trained again.
 *
 * Every loss is over the same 40,960 characters that the course scores its runs on: 20 batches
 * of 32 pieces from the last tenth of the plays, picked by seededRng('held out').
 * scripts/m16/measure_model.py writes this file, so change it there. ablation.test.ts runs a few
 * of those pieces of text through lib/m18's own arithmetic and compares.
 */
export const LOSS: readonly number[] = [
'''


def write(losses):
    rows = [','.join(str(round(1000 * losses[i])) for i in range(at, at + 16)) for at in range(0, len(losses), 16)]
    OUT.write_text(HEADER + ''.join(f'  {row},\n' for row in rows) + '];\n\n/** The bit for the last LayerNorm. */\nexport const LAST_NORM = 8;\n')
    print('wrote', OUT.relative_to(REPO))


def main():
    losses, right, (bottom, top) = measure(recorded_model(), exam(640))
    write(losses)
    # Reading the row after a block is the same as switching off everything above it.
    start, *after = (right[0xFF & (0xFF << 2 * blocks)] for blocks in range(5))
    quoted('content/lessons/residual-stream-as-the-object.mdx',
           f"At the start it has {start:.0%} of the next ones right. After the first block it's {after[0]:.0%}, "
           f"then {after[1]:.0%}, then {after[2]:.0%}, and at the top {after[3]:.0%}.")
    quoted('content/lessons/why-pre-ln.mdx', f'a typical number in the row is {bottom:.2f} at the bottom and {top:.2f} at the top')


if __name__ == '__main__':
    main()
