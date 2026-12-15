# Landfall: night handoff, 2026-12-15

Read first: this project's CLAUDE.md, then the memory index, then **`meta/design/landfall-review-2026-12-15.md`**, the plan. The previous handoff is `2026-12-15-perf-handoff.md`.

## Shawn's direction tonight

- "Make this radically simpler, radically more performant, radically more expressive … I like the way it looks. I have no opinions about how it's implemented." He was away overnight.
- **Grass colour:** the meadow's one colour is **the zoomed-in look**, Shawn's choice (option 1). Blades and volume are both scaled to it.
- **Detail density:** detail (blade thinning, footprints) is chosen at the moving 2x density always. A 3x canvas at rest draws the same blades with finer pixels.
- **The bench** closes the drawer itself, toasts when it's done, draws the still and part-by-part stages 8 times a frame (ms per draw), and reports heat. Benches today ran on a warm phone (1.5x slower by the end): read proportions, not absolute numbers.
- **The hang:** `trail.ts` writes each step to localStorage before it runs; the next load raises a red toast naming the last step. Wait for Shawn's toast.

## Live on main (8c54834 … the blade pools merge)

1. **The blade table**, then **per-place blade pools**: turning back or zooming back bakes 0 rows.
2. **The ground cache:** fixed per-pixel work done once per view; the ground floor halved on the phone (7.0 → 3.4 ms at 60°, 11.5 → 4.7 at 5°).
3. **The ground mesh:** only the columns the view can see are drawn.
4. **Volume hoists:** per-pixel constants moved out of the march; it stops when the light is spent.
5. **Meadow colour:** holds at every zoom (`THIN_GAIN`, `VOL_K`); one meadow wind (0.3).
6. **Bake cache:** never evicts a texture still in use; GL errors are read every second.
7. **The cleanup**, and the zoom sweep as a script.

## Next, in order (see the review's plan)

1. **Ask Shawn the review's three decisions:**
   - one wind for land and water;
   - go ahead with the grass rewrite (the volume from the same population);
   - whether a new hash may change the patterns.
2. **A bench on a cool phone,** to measure tonight's work: still 60° and 5°, the turns, and the 5° part-by-part lines.
3. **Drop dead blades when a pool block is made**, so the draw doesn't run vertices for slots never drawn. Measure the alive share first. A read-back of one block is enough.
4. **The volume from the same population as the blades** (review plan item 2). It removes `VOL_K`/`THIN_GAIN` and lets the step count follow parallax. It's the 6 ms at 60°.
5. **Mesh heights per place, and one light function** (plan item 3).

## Lessons

- **Measure by zoom, not only by distance.** The meadow's colour drift showed up only in the zoom sweep. Blades cover about 95% of a patch, and it was the thinned blades themselves that darkened.
- **Solve, don't guess.** Two volume scales gave the blades' own colour and cover. After that, one fitted gain did what three tint attempts couldn't.
- **The gate times out when the machine is loaded.** At load 48 (`fseventsd` pinned), typecheck took 9 s. Wait and retry; never skip it.
- **Quotes:** several commits this session (SN 46.53, MN 10, the Blyth credit) cite wording I wasn't sure of. Use only verbatim quotes I know, or the commit's own builder's checked one.

## Ledger

Agents tonight are in `meta/tokens.md`: Orin, the Explore inventory, and two builders. Ask Shawn for `/usage` for the designer's row.
