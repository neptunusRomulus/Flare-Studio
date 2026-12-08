#!/usr/bin/env python3
"""Draw the published actor-sheet templates (deterministic, no AI).

Outputs into public/templates/:
  flare-actor-starter.png        256x512 clean, transparent
  flare-actor-starter-guide.png  labelled reference
  flare-actor-standard.png       768x512 clean, transparent
  flare-actor-standard-guide.png labelled reference
Run: python3 tools/generate-actor-templates.py
"""
from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

CELL = 64
ROWS = 8
HEIGHT = CELL * ROWS
OUT = Path(__file__).resolve().parent.parent / "public" / "templates"

# Row order = engine direction index 0..7 (clockwise from west).
ROWS_INFO = [
    (0, "left", (-1, 0)),
    (1, "up-left", (-1, -1)),
    (2, "up", (0, -1)),
    (3, "up-right", (1, -1)),
    (4, "right", (1, 0)),
    (5, "down-right", (1, 1)),
    (6, "down", (0, 1)),
    (7, "down-left", (-1, 1)),
]

INK = (17, 17, 17, 255)
MUTED = (110, 110, 110, 255)
LINE = (150, 150, 150, 60)
GUIDE_LINE = (60, 60, 60, 90)
ACCENT = (37, 99, 235, 255)
WALK = (22, 163, 74, 255)
RED = (220, 38, 38, 255)
BG = (255, 255, 255, 255)


def font(size: int, bold: bool = False):
    name = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    try:
        return ImageFont.truetype(name, size)
    except OSError:
        return ImageFont.load_default(size=size)


def draw_arrow(d: ImageDraw.ImageDraw, cx: int, cy: int, vec: tuple[int, int], color=INK) -> None:
    dx, dy = vec
    length = 18
    d.line((cx - dx * length // 2, cy - dy * length // 2, cx + dx * length // 2, cy + dy * length // 2),
           fill=color, width=3)
    angle = math.atan2(dy, dx)
    tip = (cx + dx * length // 2, cy + dy * length // 2)
    for side in (2.6, -2.6):
        d.line((tip[0], tip[1],
                tip[0] - 9 * math.cos(angle + side),
                tip[1] - 9 * math.sin(angle + side)), fill=color, width=3)


def clean_sheet(columns: int) -> Image.Image:
    img = Image.new("RGBA", (columns * CELL, HEIGHT), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for i in range(columns + 1):
        d.line((i * CELL, 0, i * CELL, HEIGHT), fill=LINE, width=1)
    for j in range(ROWS + 1):
        d.line((0, j * CELL, columns * CELL, j * CELL), fill=LINE, width=1)
    return img


def guide(columns: int, sections: list[tuple[str, int, int, tuple[int, int, int, int]]]) -> Image.Image:
    ml, mt, mr, mb = 178, 160, 40, 150
    width = ml + columns * CELL + mr
    height = mt + HEIGHT + mb
    img = Image.new("RGBA", (width, height), BG)
    d = ImageDraw.Draw(img)
    f_title, f_sub, f_head, f_row, f_small, f_legend = (
        font(26, True), font(15), font(13, True), font(15, True), font(13), font(13)
    )

    d.text((ml, 22), "FLARE ACTOR SHEET — TEMPLATE", font=f_title, fill=INK)
    kind = "Starter" if columns == 4 else "Standard"
    d.text((ml, 56), f"{kind} · 8 directions · {columns} columns · {CELL} × {CELL} px cells",
           font=f_sub, fill=MUTED)

    # Column headers and section brackets.
    for c in range(columns):
        label = str(c + 1)
        tw = d.textlength(label, font=f_head)
        d.text((ml + c * CELL + (CELL - tw) / 2, mt - 30), label, font=f_head, fill=MUTED)
    for name, start, frames, color in sections:
        x0 = ml + start * CELL
        x1 = x0 + frames * CELL
        y = mt - 54
        d.line((x0, y, x1, y), fill=color, width=2)
        d.line((x0, y, x0, y + 6), fill=color, width=2)
        d.line((x1, y, x1, y + 6), fill=color, width=2)
        label = f"{name} · {frames} frame{'s' if frames != 1 else ''}"
        tw = d.textlength(label, font=f_small)
        d.text(((x0 + x1 - tw) / 2, y - 20), label, font=f_small, fill=color)

    # Grid.
    for i in range(columns + 1):
        d.line((ml + i * CELL, mt, ml + i * CELL, mt + HEIGHT), fill=GUIDE_LINE, width=1)
    for j in range(ROWS + 1):
        d.line((ml, mt + j * CELL, ml + columns * CELL, mt + j * CELL), fill=GUIDE_LINE, width=1)

    # Row labels: arrow + number + plain words.
    for index, name, vec in ROWS_INFO:
        cy = mt + index * CELL + CELL // 2
        draw_arrow(d, ml - 150, cy, vec)
        d.text((ml - 118, cy - 10), str(index + 1), font=f_row, fill=INK)
        d.text((ml - 96, cy - 10), name, font=f_small, fill=MUTED)

    # Feet anchor dot in every cell.
    for c in range(columns):
        for r in range(ROWS):
            cx = ml + c * CELL + CELL // 2
            cy = mt + r * CELL + CELL - 6
            d.ellipse((cx - 2, cy - 2, cx + 2, cy + 2), fill=RED)

    legend = [
        ("Row = which way the character faces (1 left → 5 right; 3 up/away, 7 down/toward you)", ACCENT),
        ("Column = animation step. Stance columns 1–4; run (walking) columns 5–12 on the Standard sheet.", ACCENT),
        ("Red dot = feet anchor: keep the feet on it in every frame, never auto-crop frames.", RED),
        ("Export a PNG with transparency; one cell = 64 × 64 px; sheet = 64 × columns wide.", MUTED),
    ]
    y = mt + HEIGHT + 26
    for text, color in legend:
        d.text((ml, y), "•", font=f_legend, fill=color)
        d.text((ml + 16, y), text, font=f_legend, fill=MUTED)
        y += 24
    return img


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    layouts = [
        ("starter", 4, [("stance", 0, 4, ACCENT)]),
        ("standard", 12, [("stance", 0, 4, ACCENT), ("run", 4, 8, WALK)]),
    ]
    for name, columns, sections in layouts:
        clean_sheet(columns).save(OUT / f"flare-actor-{name}.png")
        guide(columns, sections).save(OUT / f"flare-actor-{name}-guide.png")
        print(f"wrote flare-actor-{name}.png and -guide.png")


if __name__ == "__main__":
    main()
