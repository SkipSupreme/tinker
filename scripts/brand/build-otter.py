"""Builds every otter image the site uses from the approved artwork.

    python3 scripts/brand/build-otter.py [mascot.png]

The artwork is never redrawn. This only cleans stray pixels, crops and resizes.
OtterFigure.svelte draws the blink and the shades in the cropped image's pixel
space, so if CROP changes, its viewBox has to change with it.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "apps/docs/public"
OTTER = ROOT / "apps/docs/src/assets/otter"
# The sizes a browser can pick from. OtterFigure.svelte lists them.
WIDTHS = (276, 414, 552)
CROP = (198, 36, 750, 992)
PEEK = (282, 38, 682, 350)
FACE = (296, 28, 668, 400)
BUST = (262, 14, 702, 454)
# Android cuts this one into a circle, or whatever shape the phone likes, so the head stays well inside.
FAR = (207, -96, 757, 454)
RIVER = (11, 107, 122, 255)


def clean(art: Image.Image) -> Image.Image:
    """Keeps the otter, drops the faint specks left around it."""
    px = np.asarray(art).copy()
    alpha = px[..., 3]
    blobs, count = ndimage.label(alpha > 40)
    sizes = ndimage.sum(alpha > 40, blobs, range(1, count + 1))
    body = blobs == int(np.argmax(sizes)) + 1
    px[..., 3] = np.where(ndimage.binary_dilation(body, iterations=2), alpha, 0)
    return Image.fromarray(px)


def tile(otter: Image.Image, crop: tuple[int, int, int, int], size: int, *, rounded: bool) -> Image.Image:
    """The otter on river water. The crop fills the tile, so shoulders run off its edge."""
    big = 1024
    out = Image.new("RGBA", (big, big), RIVER)
    out.alpha_composite(otter.crop(crop).resize((big, big), Image.LANCZOS))
    if rounded:
        mask = Image.new("L", (big, big), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, big - 1, big - 1), radius=230, fill=255)
        out.putalpha(mask)
    return out.resize((size, size), Image.LANCZOS)


def main() -> None:
    art = Image.open(sys.argv[1] if len(sys.argv) > 1 else ROOT / "mascot.png").convert("RGBA")
    otter = clean(art)
    OTTER.mkdir(parents=True, exist_ok=True)
    body = otter.crop(CROP)
    for width in WIDTHS:
        small = body.resize((width, round(body.height * width / body.width)), Image.LANCZOS)
        small.save(OTTER / f"otter-{width}.avif", quality=70, speed=2)
    # For browsers without AVIF.
    small.save(OTTER / "otter-552.webp", quality=88, method=6, alpha_quality=95)
    peek = otter.crop(PEEK)
    peek.resize((peek.width // 2, peek.height // 2), Image.LANCZOS).save(OTTER / "peek.webp", quality=90, method=6)
    tile(otter, FACE, 96, rounded=True).save(OUT / "favicon-96.png", optimize=True)
    tile(otter, FACE, 256, rounded=True).save(OUT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    # Phones round app icons themselves, so these stay square and opaque.
    for name, size in (("apple-touch-icon", 180), ("icon-192", 192), ("icon-512", 512)):
        tile(otter, BUST, size, rounded=False).convert("RGB").save(OUT / f"{name}.png", optimize=True)
    tile(otter, FAR, 512, rounded=False).convert("RGB").save(OUT / "icon-maskable.png", optimize=True)
    for f in [*sorted(OTTER.iterdir()), *(OUT / n for n in ("favicon-96.png", "favicon.ico", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "icon-maskable.png"))]:
        print(f"{f.name:26} {f.stat().st_size / 1024:7.1f} KB")
    print("body", body.size)


if __name__ == "__main__":
    main()
