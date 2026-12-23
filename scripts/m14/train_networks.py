"""
Makes the data that the module 14 widgets run on, as four files in apps/docs/src/components/m14/.

    pairs    letter-pairs.ts    how often each character follows each other one
    letters  letter-vectors.ts  the letters' rows in the capstone's recorded weights, and a flat map of them
    rnn      rnn-net.ts         a recurrent network that remembers 64 numbers
    window   window-net.ts      a network that reads three characters

Everything it reads is in the repo. All four, or only the ones you name:

    python3 scripts/m14/train_networks.py
    python3 scripts/m14/train_networks.py rnn window

The lessons also quote measurements that no widget needs, some of them on bigger networks. This
makes those again. It prints each one in the words that quote it, with the measured numbers filled
in, and says whether the lesson has those exact words. It writes nothing:

    python3 scripts/m14/train_networks.py --measure

Written with Python 3.10, torch 2.11 and numpy 1.26, on the processor of an Apple M2. There it
gets the same numbers every time. A network takes up to two minutes of processor time, and
--measure trains four. Another machine or another torch can end up with other weights, so run the
tests in that folder afterward. They check what the lessons say.
"""

import base64
import math
import sys
from collections import Counter
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

DOCS = Path(__file__).resolve().parents[2] / "apps/docs"
OUT = DOCS / "src/components/m14"
# The capstone's recorded weights. The file starts with 512 bytes about itself.
RECORDED = torch.from_numpy(np.frombuffer((DOCS / "public/m18/reference.bin").read_bytes(), np.float32, offset=512).copy())

text = (DOCS / "public/m18/tinyshakespeare.txt").read_text(encoding="utf-8")
VOCAB = sorted(set(text))
V = len(VOCAB)
ids = torch.tensor([VOCAB.index(c) for c in text])
cut = int(0.9 * len(ids))
seen, hidden = ids[:cut], ids[cut:]


def write(name, code):
    (OUT / name).write_text(code, encoding="utf-8")
    print("wrote", OUT / name)


def packed(matrix):
    """A signed byte for each number, and what one step of the byte is worth."""
    matrix = np.atleast_2d(np.asarray(matrix, dtype=np.float64))
    step = float(f"{np.abs(matrix).max() / 127 * 1.0001:.4g}")
    whole = np.rint(matrix / step).astype(np.int8)
    code = f"{{ columns: {matrix.shape[1]}, step: {step}, bytes: '{base64.b64encode(whole.tobytes()).decode()}' }}"
    return code, torch.tensor(whole * step, dtype=torch.float32)


def write_network(file, name, comment, net, loss_of):
    """`loss_of` gets the network as it comes out of the package, so the loss in the comment is the one a reader gets."""
    parts = {key: packed(matrix) for key, matrix in net.items()}
    loss = loss_of({key: numbers for key, (_, numbers) in parts.items()})
    lines = "".join(f"  {key}: {code},\n" for key, (code, _) in parts.items())
    write(file, f"import type {{ Packed }} from './weights';\n\n{comment.format(loss=loss)}export const {name} = {{\n{lines}}} satisfies Record<string, Packed>;\n")


def train(parameters, loss_now, steps, rate, **adam):
    """Returns how many of the steps were too long and got clipped."""
    optimizer, clipped = torch.optim.AdamW(parameters, **adam), 0
    for step in range(steps):
        for group in optimizer.param_groups:
            group["lr"] = rate(step)
        loss = loss_now()
        optimizer.zero_grad()
        loss.backward()
        clipped += torch.nn.utils.clip_grad_norm_(parameters, 1.0).item() > 1
        optimizer.step()
        if step % 500 == 0:
            print(f"step {step}, loss {loss.item():.3f}", flush=True)
    return clipped


@torch.no_grad()
def loss_on_hidden(scores, length=64):
    """`scores` gets texts and returns the scores of what comes after each character. In stretches of 64, like in module 18."""
    n = (len(hidden) - 1) // length * length
    x, y = hidden[:n].view(-1, length), hidden[1 : n + 1].view(-1, length)
    losses = [F.cross_entropy(scores(a).flatten(0, 1), b.flatten(), reduction="none") for a, b in zip(x.split(128), y.split(128))]
    return torch.cat(losses).mean().item()


def pairs():
    counts = torch.bincount(seen[:-1] * V + seen[1:], minlength=V * V).view(V, V).tolist()
    rows = "\n".join(",".join(str(n or "") for n in row) for row in counts)
    write("letter-pairs.ts", f"""/**
 * What follows what in Shakespeare. The counts are for the nine tenths of tiny
 * Shakespeare that the capstone trains on, and letter-pairs.test.ts counts them again.
 */
import {{ VOCAB }} from '../../lib/m18/text';

/** A line for each character, a number for each one that can come next, both in the order of VOCAB. Nothing means never. */
const COUNTED = `{rows}`;

/** How often character j comes right after character i. */
export const COUNTS: readonly (readonly number[])[] = COUNTED.split('\\n').map((row) => row.split(',').map(Number));

/** How often each character has one after it. */
export const TIMES: readonly number[] = COUNTS.map((row) => row.reduce((a, b) => a + b, 0));

export const idOf = (character: string): number => VOCAB.indexOf(character);
""")


def letters():
    # The first matrix in the file is the embedding table.
    rows = RECORDED[: V * 64].view(V, 64)[VOCAB.index("a") :].numpy().astype(np.float64)
    off = rows - rows.mean(0)
    _, sizes, directions = np.linalg.svd(off, full_matrices=False)
    spots = off @ directions[:2].T
    # Which way a direction points is a coin toss. This puts the vowels at the top left.
    spots *= [-np.sign(spots[0, 0]), np.sign(spots[0, 1])]
    held = (sizes[:2] ** 2).sum() / (sizes**2).sum()
    lines = "\n".join("  " + " ".join(f"[{x:.3f}, {y:.3f}]," for x, y in spots[i : i + 6]) for i in range(0, 26, 6))
    write("letter-vectors.ts", f"""import type {{ Packed }} from './weights';

/**
 * The rows of the 26 small letters in the embedding table of the model that module 18 falls
 * back to (public/m18/reference.bin). It trained on the plays for 2,000 steps, and nobody
 * told it anything about letters.
 */
export const VECTORS: Packed = {packed(rows)[0]};

/**
 * Where each of them lands on a flat map, a to z. The two directions are the ones in which
 * the 26 differ most. Together they hold {held:.0%} of the differences (as squared distances).
 */
export const MAP: readonly (readonly [x: number, y: number])[] = [
{lines}
];
""")


def trained_rnn(size, threads=1, steps=2000, batch=32, length=64):
    """Trained the way module 18 trains its transformer, so that the two can be compared."""
    # How many threads share a sum changes its last digits, and 2,000 steps later that shows.
    torch.set_num_threads(threads)
    torch.manual_seed(1)
    memory, out = torch.nn.RNN(V, size, batch_first=True), torch.nn.Linear(size, V, bias=False)
    # torch keeps two biases, one of them for nothing, and it stores every matrix turned on its side.
    Wx, Wh, b, spare = memory.weight_ih_l0, memory.weight_hh_l0, memory.bias_ih_l0, memory.bias_hh_l0
    spare.requires_grad_(False)
    with torch.no_grad():
        Wx.normal_(0, 0.3)
        torch.nn.init.orthogonal_(Wh)
        b.zero_()
        spare.zero_()
        out.weight.normal_(0, 0.02)

    one_hot, window = torch.eye(V), torch.arange(length)
    dice = torch.Generator().manual_seed(1)

    def loss_now():
        at = torch.randint(0, len(seen) - length - 1, (batch,), generator=dice)[:, None] + window
        return F.cross_entropy(out(memory(one_hot[seen[at]])[0]).flatten(0, 1), seen[at + 1].flatten())

    def rate(step):
        done = (step - 100) / (steps - 100)
        return 0.003 * (step + 1) / 100 if step < 100 else 0.0003 + 0.0027 * 0.5 * (1 + math.cos(math.pi * done))

    clipped = train([Wx, Wh, b, out.weight], loss_now, steps, rate, betas=(0.9, 0.95), weight_decay=0.1)
    return {"Wx": Wx.T.detach(), "Wh": Wh.T.detach(), "b": b.detach(), "Wy": out.weight.T.detach()}, clipped


def memories(net, x):
    """What it remembers after each character: h = tanh(x @ Wx + h @ Wh + b)."""
    h, all_of_them = torch.zeros(len(x), len(net["Wh"])), []
    for letter in x.T:
        h = torch.tanh(net["Wx"][letter] + h @ net["Wh"] + net["b"])
        all_of_them.append(h)
    return torch.stack(all_of_them, 1)


def by_rnn(net):
    return lambda x: memories(net, x) @ net["Wy"]


def rnn():
    net, _ = trained_rnn(64, threads=2)
    write_network("rnn-net.ts", "RNN", """/**
 * A recurrent network that reads the plays one character at a time and remembers in 64
 * numbers: h = tanh(x @ Wx + h @ Wh + b), and h @ Wy scores the 65 characters. Trained like
 * the transformer in module 18 (the same text, 2,000 steps of 32 stretches of 64 characters,
 * the same optimizer and learning rates). Its loss on the held-out tenth is {loss:.2f}.
 * scripts/m14/train_networks.py makes this file.
 */
""", net, lambda net: loss_on_hidden(by_rnn(net)))


def trained_window(back, each=10, neurons=200, steps=10_000, batch=2048):
    # Two threads don't split sums of this size the same way every time, so this one gets one.
    torch.set_num_threads(1)
    dice = torch.Generator().manual_seed(1)
    C = torch.randn(V, each, generator=dice) * 0.3
    W1 = torch.randn(back * each, neurons, generator=dice) * (5 / 3) / math.sqrt(back * each)
    b1, b2 = torch.zeros(1, neurons), torch.zeros(1, V)
    W2 = torch.randn(neurons, V, generator=dice) * 0.01
    net = {"C": C, "W1": W1, "b1": b1, "W2": W2, "b2": b2}
    for matrix in net.values():
        matrix.requires_grad_()

    def loss_now():
        at = torch.randint(back, len(seen), (batch,), generator=dice)
        return window_loss(net, seen, at)

    def rate(step):
        return 0.01 * min(1, (step + 1) / 100) * (0.02 + 0.98 * 0.5 * (1 + math.cos(math.pi * step / steps)))

    train(list(net.values()), loss_now, steps, rate, betas=(0.9, 0.99), weight_decay=0)
    return {key: matrix.detach() for key, matrix in net.items()}


def window_loss(net, text, at=None):
    """At the places `at`, or everywhere, from the characters before each."""
    back = len(net["W1"]) // net["C"].shape[1]
    at = torch.arange(back, len(text)) if at is None else at
    x = net["C"][text[at[:, None] + torch.arange(-back, 0)]].flatten(1)
    return F.cross_entropy(torch.tanh(x @ net["W1"] + net["b1"]) @ net["W2"] + net["b2"], text[at])


def window():
    write_network("window-net.ts", "WINDOW", """/**
 * A small network that reads three characters and scores the 65 that could come next:
 * tanh(x @ W1 + b1) @ W2 + b2, where x is the three rows of C side by side. 10 numbers a
 * character and 200 neurons make 19,915 numbers. Trained on nine tenths of the plays. Its
 * loss on the other tenth is {loss:.2f}. scripts/m14/train_networks.py makes this file.
 */
""", trained_window(3), lambda net: window_loss(net, hidden).item())


def by_transformer():
    """The model that module 18 falls back to. Its numbers come in the order of src/lib/m18/model.ts."""
    size, heads, taken = 64, 4, 0

    def take(*shape):
        nonlocal taken
        taken += math.prod(shape)
        return RECORDED[taken - math.prod(shape) : taken].view(shape)

    letters, places, one = take(V, size), take(64, size), (size,)
    shapes = [one, one, (size, 3 * size), (size, size), one, one, (size, 4 * size), (4 * size, size)]
    blocks = [[take(*shape) for shape in shapes] for _ in range(4)]
    last = take(size), take(size)
    assert taken == len(RECORDED)

    def norm(h, gain, shift):
        return F.layer_norm(h, one) * gain + shift

    def scores(x):
        h = letters[x] + places[: x.shape[1]]
        for gain1, shift1, QKV, O, gain2, shift2, W1, W2 in blocks:
            q, k, v = (norm(h, gain1, shift1) @ QKV).unflatten(-1, (3, heads, -1)).permute(2, 0, 3, 1, 4)
            h = h + F.scaled_dot_product_attention(q, k, v, is_causal=True).transpose(1, 2).flatten(2) @ O
            h = h + F.gelu(norm(h, gain2, shift2) @ W1, approximate="tanh") @ W2
        return norm(h, *last) @ letters.T

    return scores


def swaps(back, places=1500, length=64):
    """Texts from the hidden tenth, and the same texts with the letter `back` places before the last one swapped for another."""
    dice = torch.Generator().manual_seed(0)
    at = torch.randint(0, len(hidden) - length - 1, (places,), generator=dice)
    x = hidden[at[:, None] + torch.arange(length)]
    swapped = x.clone()
    swapped[:, -1 - back] = hidden[torch.randint(0, len(hidden), (places,), generator=dice)]
    # Sometimes the dice bring up the letter that was there. That's not a swap.
    real = (swapped != x).any(1)
    return x[real], swapped[real]


@torch.no_grad()
def moved(scores, back):
    """How much of the chance for the next character goes to other ones after a swap, on average."""
    before, after = (scores(version)[:, -1].softmax(-1) for version in swaps(back))
    return (before - after).abs().sum(-1).mean().item() / 2


@torch.no_grad()
def kept(net, places=4000, start=20):
    """How much of a small nudge to the memory is left after 0 to 20 letters. A nudge in any direction, so it's the size of the product of the slopes."""
    size, dice = len(net["Wh"]), torch.Generator().manual_seed(0)
    at = torch.randint(0, len(hidden) - 45, (places,), generator=dice)
    h = memories(net, hidden[at[:, None] + torch.arange(44)])
    slopes, shares = torch.eye(size).expand(places, size, size), [1.0]
    for n in range(1, 21):
        slopes = slopes @ net["Wh"] * (1 - h[:, start + n] ** 2)[:, None]
        shares.append((slopes.pow(2).sum((1, 2)) / size).sqrt().mean().item())
    return shares


def tables():
    """For tables that look 0 to 10 letters back: the boxes with something in them, the loss on the hidden tenth, and how much of it is in a row they know."""
    plays, rest = text[:cut], text[cut:]
    for back in range(11):
        rows = Counter(plays[i : i + back] for i in range(cut - back))
        boxes = Counter(plays[i : i + back + 1] for i in range(cut - back))
        row, box = (np.array([times[rest[i - back : i + more]] for i in range(back, len(rest))]) for times, more in ((rows, 0), (boxes, 1)))
        # Each gets the smoothing that suits it best.
        loss = min(-np.log((box + s) / (row + V * s)).mean() for s in (1, 0.3, 0.1, 0.03, 0.01))
        yield len(boxes), loss, (row > 0).mean()


def measure():
    """Returns how many of the sentences aren't in the lessons."""
    missing = 0

    def quoted(file, words, *figures):
        nonlocal missing
        there = " ".join(words.split()) in " ".join((DOCS / "src" / file).read_text(encoding="utf-8").split())
        missing += not there
        print("  as written " if there else "  not in there", Path(file).name, repr(words), *(f"{x:.5g}" for x in figures), sep="  ", flush=True)

    look_back = "content/lessons/why-bigrams-arent-enough.mdx"
    memory = "content/lessons/carrying-memory-forward.mdx"
    breaks = "content/lessons/training-the-rnn-and-where-it-breaks.mdx"
    spelled = "zero one two three four five six seven eight nine ten eleven twelve".split()

    print("Tables", flush=True)
    filled, loss, known = zip(*tables())
    quoted("components/m14/plays.ts", f"FILLED = {list(filled)}")
    quoted("components/m14/plays.ts", f"LOSS = [{', '.join(f'{round(x, 2):g}' for x in loss)}]")
    quoted(look_back, f"goes down to {min(loss):.2f} at {spelled[loss.index(min(loss))]} letters", min(loss))
    quoted(look_back, f"At ten it's {loss[10]:.2f}", loss[10])
    quoted(look_back, "Only a quarter of the ten-letter stretches in the unread plays ever came up", known[10])

    print("The recurrent network with 64 numbers", flush=True)
    small, small_clipped = trained_rnn(64, threads=2)
    # The numbers in the package are the ones the widgets run on.
    small = {key: packed(matrix)[1].view(matrix.shape) for key, matrix in small.items()}
    now, five, ten = (moved(by_rnn(small), back) for back in (0, 5, 10))
    quoted(memory, f"On the hidden tenth its loss is {loss_on_hidden(by_rnn(small)):.2f}", loss_on_hidden(by_rnn(small)))
    quoted(breaks, f"We tried this at about {round(len(swaps(0)[0]), -2):,} places in the hidden plays", len(swaps(0)[0]))
    quoted(breaks, f"Right after the swap, {now:.0%} of the chance goes to other letters. Five letters later it's {five:.0%}, and after ten it's less than {math.ceil(100 * ten)}%", now, five, ten)
    shares = [float(f"{share:.3g}") for share in kept(small)]
    quoted("components/m14/rnn.ts", f"KEPT = [ {', '.join(f'{share:g}' for share in shares)}, ]")
    quoted(breaks, f"After ten letters {100 * shares[10]:.2g}% is left, and after twenty {100 * shares[20]:.2g}%", shares[10], shares[20])

    print("The recurrent network with 380 numbers, and the transformer", flush=True)
    big, big_clipped = trained_rnn(380)
    big_loss, its_loss = loss_on_hidden(by_rnn(big)), loss_on_hidden(by_transformer())
    quoted(memory, f"With 380 numbers of memory instead of 64 it gets down to {big_loss:.2f}", big_loss)
    quoted(memory, f"But that takes {sum(matrix.numel() for matrix in big.values()):,} weights")
    quoted(breaks, f"The RNN got {big_loss:.2f}. Our transformer got {its_loss:.2f}", big_loss, its_loss)
    quoted(breaks, f"Our 64-number network {'never needed it' if small_clipped == 0 else f'hit the limit {small_clipped} times'} in 2,000 steps. The bigger one hit the limit {big_clipped} times")
    its, bigs = moved(by_transformer(), 40), moved(by_rnn(big), 40)
    quoted(breaks, f"Swap a letter 40 places back, and {its:.2%} of the transformer's chance moves. With the RNN it's {bigs:.2%}", its, bigs)
    quoted(breaks, f"its guess moves about {spelled[min(12, round(its / bigs))]} times as much as the guess of an RNN the same size", its / bigs)

    print("Networks that read four letters and eight", flush=True)
    four, eight = (window_loss(trained_window(back), hidden).item() for back in (4, 8))
    quoted(look_back, f"With four letters it scores {four:.2f}, with eight it's {eight:.2f}", four, eight)
    return missing


if __name__ == "__main__":
    makers = {maker.__name__: maker for maker in (pairs, letters, rnn, window)}
    wanted = sys.argv[1:] or list(makers)
    if wanted == ["--measure"]:
        sys.exit(measure())
    if unknown := set(wanted) - set(makers):
        sys.exit(f"There's no {', '.join(sorted(unknown))}. Pick from {', '.join(makers)}.")
    for name in wanted:
        makers[name]()
