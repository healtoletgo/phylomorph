# Landfall performance: handoff, 2026-12-15

Read first: this project's CLAUDE.md, the memory index (`iphone-gpu-not-desktop.md`, `one-meadow-at-every-distance.md`, `landfall-intermittent-hang.md`), then **`meta/design/landfall-perf-review.md`**, which is the plan. The previous handoff is `2026-12-14-grass-handoff.md`.

## Shawn's direction

- **Far grass:** geometry blades out to 1024 m (26d6fee). Shawn: "That's so awesome." The volume must never again stand in for blades; it only shows between them.
- **Speed:** "I love the look. I just want it to be unimaginably faster." Then, on 2026-12-15: "the look is good, I don't want it sparser … find ways to draw the same visuals with orders of magnitude fewer operations." So no thinning, no half-rate wind, no sparser far blades.
- **Phone sharpness:** "adaptive." The canvas runs at 2x while moving and goes to 3x at rest when 2x is at full rate (6ec49a8). Zoomed into far grass, 2x frames take about 20 ms, so 3x is never tried, and that is the fuzz he sees. The fix is to make that view cheap (the review's items 1 and 2), not to loosen the rule.
- **Hang:** permanent, whole tab, desktop and phone, intermittent. Parked by Shawn: do not investigate until he raises it (memory note).

## What happened (06d380f..370f2be, and before it 26d6fee..9e4a5c4)

- **Far grass:**
  - Blades to the hills, octave-quantised volume reads (no radial streaks), cover judged on the dulled slope.
  - Subcells (SUB_M 8 m), a horizon per place (cells behind nearer ground not drawn), at most half a blade a pixel (PIXEL_BLADES with the facing rule, by min).
- **CPU:**
  - A cell's facts are made once a place (`scene.ts` `cellFacts`).
  - Whole cells are tested before subcells.
  - A still view keeps its blade list and buffer (`grassKey`).
  - The loop's own work on the phone is about 1 ms.
- **Draw order:** nearest first (d006bc5). It helps the desktop, but not the phone, because Apple GPUs skip hidden pixels on their own.
- **Benchmark:** the 60° and 5° stages run part by part, and the blade slots are in each line. `npm run cost` holds the canvas at 2x.
- **iPhone bench, 06d380f, cool phone:**
  - The views: 54–62 fps.
  - Turning at 60/30/15/8/5°: 60/61/58/55/50 fps.
  - The wide turn: 59 fps. The tightest turn: 53 fps.
  - A day: 60 fps.
  - A drag: 133 ms a move (check 47, stores 34).
- **d006bc5 run:** the same in its first half. About 45 s in, the phone throttled: everything, CPU-only work included, went about 2x slower. Read the later lines against the earlier ones before blaming code.

## Open, in order

1. **The blade table** (review item 1). Each cell's blades are made once a place, in rank order, dead ones dropped. The vertex shader keeps only the record fetch, the wind and the projection.
   - It failed to draw twice before. The bake was right, but nothing drew, and texture units ran out at 17.
   - The old patch is `meta/history/2026-12-15-blade-table-wip.patch`. It is stale, for reference only.
   - Work in fix mode: get one blade drawing, then one cell, then the rings.
   - The current blade code is `populations.ts` (GRASS_VS, `grassCells`) and `scene.ts` (`drawGrass`, `cellFacts`).
   - Check by pixel diff against main (under a third of a level), then Shawn's bench.
2. **A still view keeps the ground's fixed work** (review item 2): a screen buffer of the ground's shape, normal, matter, cover and water level, made when the view key changes. It makes the 3x canvas affordable at rest.
3. **Handle drags** (review item 4): a literal's new number skips the check and the recompile, goes into the constants texture, and rebakes only the stores that read it.
4. Turns in direction space (item 3), only if turns still miss 60 fps.
5. A defect: a startup failure (for example a GLSL compile error) leaves a black page, with the error only in the messages log. It should be shown on the page.
6. Older items: the volume's mid-band contrast, the river mouth's sliver, the water's mirror of the land, stars and moon, trees.

## Lessons

- Desktop `npm run cost` per-program times swing up to 2x between identical runs. Use them for factors, never for 20%. The judge is Shawn's bench on a cool phone, the first half of the run.
- On Metal (ANGLE), moving the lighting and haze into the blades' vertex shader made them 3x slower. Vertex work is the phone's limit at zoom.
- Ask Shawn for a cool phone before a bench. Hot runs fooled us once (9e4a5c4).
- Counting beats timing. To get the work's size, add up the CPU's expected blades against its slots in `grassCells`. At 5°: 1.30M wanted, 1.60M slots, on a 1.2M-pixel canvas.
- Commit quotes: two shipped paraphrased (35a8354 Dhammapada 50, 370f2be SN 56.11; Bodhi's is "whatever is subject to origination is all subject to cessation"). Quote exactly, or pick another.

## Ledger

No agents were used this session; `meta/tokens.md` has no new rows. Ask Shawn for `/usage` for the designer's row.
