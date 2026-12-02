"""Draw the Hörzimmer home-screen icons. No external font required."""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "icons"
INK = (28, 25, 21, 255)
GOLD = (224, 176, 122, 255)


def icon(size: int, *, maskable: bool) -> Image.Image:
    image = Image.new("RGBA", (size, size), INK)
    draw = ImageDraw.Draw(image)
    # Maskable icons keep the mark inside the safe centre. The any-purpose
    # icon uses the same inset so iOS rounding does not clip the book.
    pad = 0.22 if maskable else 0.18
    left = size * (pad + 0.04)
    right = size * (1 - pad - 0.02)
    top = size * (pad + 0.12)
    bottom = size * (1 - pad - 0.06)
    gutter = size * 0.5
    page_gap = max(3, size // 48)

    draw.polygon(
        [
            (gutter - page_gap, top + size * 0.04),
            (left, top + size * 0.09),
            (left + size * 0.01, bottom),
            (gutter - page_gap, bottom - size * 0.035),
        ],
        fill=GOLD,
    )
    draw.polygon(
        [
            (gutter + page_gap, top + size * 0.04),
            (right, top + size * 0.07),
            (right - size * 0.008, bottom - size * 0.01),
            (gutter + page_gap, bottom - size * 0.035),
        ],
        fill=GOLD,
    )
    line_w = max(3, size // 36)
    for index in range(3):
        y = top + (bottom - top) * (0.28 + index * 0.18)
        inset = size * index * 0.035
        draw.line(
            [(gutter + size * 0.08, y), (right - size * 0.08 - inset, y)],
            fill=INK,
            width=line_w,
        )
    return image


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    icon(192, maskable=False).save(OUT / "icon-192.png")
    icon(512, maskable=False).save(OUT / "icon-512.png")
    icon(512, maskable=True).save(OUT / "icon-maskable-512.png")
    icon(180, maskable=False).save(OUT / "apple-touch-icon.png")
    icon(32, maskable=False).save(ROOT / "public" / "favicon-32.png")


if __name__ == "__main__":
    main()
