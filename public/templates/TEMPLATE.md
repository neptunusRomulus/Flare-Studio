# Flare actor sheet — templates

Two PNGs cover almost every beginner case. Download, draw on top, import back.

| File | Size | Columns | Use |
| --- | --- | --- | --- |
| `flare-actor-starter.png` | 256 × 512 | 4 | Standing still only |
| `flare-actor-standard.png` | 768 × 512 | 12 | Standing + walking |
| `flare-actor-starter-guide.png` | 474 × 780 | — | Labelled reference |
| `flare-actor-standard-guide.png` | 986 × 780 | — | Labelled reference |

The clean sheets have a transparent background and a faint cell grid. Draw the
character on a layer above the grid, hide the grid, keep the background transparent,
then export at exactly the same size. Do not auto-crop frames: every cell stays
64 × 64 px and the feet stay on the same spot in every frame.

## The grid

- Cell: **64 × 64 px**. Sheet height is always **512 px** (8 rows).
- Columns are animation steps; rows are directions.
- Row order is fixed (engine direction index in brackets, clockwise from left):

| Row | Facing | Row | Facing |
| --- | --- | --- | --- |
| 1 | left (0) | 5 | right (4) |
| 2 | up-left (1) | 6 | down-right (5) |
| 3 | up, away from you (2) | 7 | down, toward you (6) |
| 4 | up-right (3) | 8 | down-left (7) |

Left is the character's left as you see it on screen, not the character's own left.

## Layouts

**Starter** — `stance` = columns 1–4. Four idle frames. Use this for a first NPC or enemy.

**Standard** — `stance` = columns 1–4, `run` = columns 5–12. Eight walk frames.
Walking (`run`) and melee (`swing`) must be authored as separate animation sections later (the
Animation editor); this sheet only provides the columns for stance and `run`.

Both layouts are recognized automatically by **Import sprite sheet** — no cell
fields to fill.

## Drawing rules

1. Transparent PNG (RGBA). A flattened background will fail the check.
2. One character per cell, centred horizontally, feet on the red dot line
   (bottom of the cell, about 6 px above the edge).
3. Keep the same body size and anchor in every frame.
4. Draw small overhang *inside* the cell; anything outside is cropped.
5. Eight rows must all be filled, even if a direction is only a mirrored copy.

## Blender recipe (optional)

1. One model, orthographic camera, transparent film, fixed frame.
2. Render the walk cycle at 45° steps in this order: left, up-left, up, up-right,
   right, down-right, down, down-left (clockwise from left).
3. Assemble rows in that same order — a sheet whose rows start at "up" will look
   wrong in game even though it looks fine in the preview.
4. For the Standard sheet, montage 12 columns × 8 rows:

```bash
montage -background "transparent" -geometry 64x64 -tile 12x8 \
  frame_*.png flare-actor-standard.png
```

Flare's own renderer (`flare-game/art_src/characters/render8dirs.py`) rotates the
camera −45° eight times; its montage scripts use the same row order.

## In Studio

Actor editor → Appearance → **Import sprite sheet** → the check panel shows
whether the PNG matches a template → play the preview → **Import** → **Save**.
Studio copies the PNG into `images/npcs/` or `images/enemies/`, writes the
animation file into `animations/npcs/` or `animations/enemies/`, and sets
`animations=` on the actor. Existing hand-made assets are never overwritten.

Custom sizes still work: open **Advanced grid** and enter cell size, columns,
rows and frame counts yourself.

Regenerate the PNGs with `python3 tools/generate-actor-templates.py`.
