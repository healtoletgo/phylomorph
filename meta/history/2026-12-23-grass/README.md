# Handoff, 2026-12-23: Arising's grass, wind and waves (experiment 2)

**Start here:** meta/design/arising-grass.md, its last three sections. This file says where things stand and what is
next.

## What is live (main, 198dcdc0 and after)

- **The Eye has grass, wind and waves.**
  - One `wind` (wind.rs), read by the grass and the sea.
  - The waves are ported from Landfall's bands (waves.rs).
  - The near blades are Landfall's, drawn as instanced shapes: `crates/arising/src/blades.wgsl`,
    `src/arising/blades.js`.
  - The far grass is the blades' own mean, per pixel (grass.rs `mean`).
  - The blades and the mean share `drawn_` (how much of a blade is drawn, whole at 6 px, gone at 3), `bend_` and
    `shade_`, compiled from one Arena. Wind, light and the hand-off are each said once.
- **The kernel gained one form, `fold`** (a loop with a limit and an early exit). `when` and `fold` take any `Values`,
  and scopes nest. Orin reviewed it before and after the build. The per-pixel walk that used it, `grass::near`, is out
  of the Eye; it stays in the kernel's tests.
- **Frame Pressure** (Shawn's spec, meta/design/frame-pressure.md): six arcs on the Messages/Consciousness button,
  `src/arising/pressure.js`, with 12 tests. It reads right on the phone: purple GPU when the frame was 79 ms.

## Shawn's iPhone bench at 198dcdc0 (1179×2013, GPU median ms; budget 16.7)

| row | before grass | per-pixel walk | now |
|---|---|---|---|
| perspective pan, fov 78 | 2.9 | 79 | 18.6 |
| canvas | – | 97 | 17.3 |
| pan, blades left out | 2.9 | – | 11.1 |
| 24 h relight | 1.3 | 74 | 20.3 |

The colour check reads 1, taken with the blades left out.

## Next, in order

1. **The per-pixel picture costs 11.1 ms on the phone, against 2.9 before grass.** On desktop it is back to its
   pre-grass cost (2.88 against 2.92), so the desktop no longer predicts the phone (memory: "iPhone GPU is not the
   desktop"). Split it on the phone itself with switches the bench can turn: wind held, waves, the mean's
   `filtered`. The blades add about 7 ms on top.
2. **The brown streaks in the middle-distance grass** (in Shawn's screenshots). Not yet looked at.
3. **A brighter band about 3 m out**, the first ring boundary of the blade cells.
4. **Not ported yet:** Landfall's seed heads, flowers and blade table.
5. **Shawn saw a shadowed hill change colour as he zoomed.** The Eye has no cast shadows, so these are slopes facing
   away from the sun. Blades and mean now share `grass::sunlit`, and on such a slope the brightness held within 2%
   across zooms. Ask him for the view and hour if he still sees it.
6. **Decisions held back for Shawn, one at a time** (orin's proposals):
   - ~~rename `pixel()` to `point()`~~ done 2026-12-23;
   - ~~rename draw.js's `depth` prepass to `hits`~~ done 2026-12-23;
   - ~~let `compile` take any `Values`~~ done 2026-12-23;
   - ~~Frame Pressure numbers in the Messages panel (step 10 of his spec)~~ done 2026-12-23.
7. **Still open from before:**
   - the menu name "World of Forms" vs "Menu";
   - the commit-msg hook that once let an invented quote through;
   - the case table, the seam bands and the How it runs page update for grass, wind and waves;
   - republishing the design artifact (91090208-371e-4583-a149-f3dd0e89ef0e).

## Lessons

- **Seven per-pixel rounds failed** on the look (segmented blades, then marbled swirls) and on cost (79 ms on the
  phone). Porting Landfall's code, which Shawn had already loved, worked in one round. Port the originals before
  inventing.
- **Look at the phone's own numbers.** Desktop ratios misled twice.
- **Parked:** branch `grass-thin-by-rank-wip` holds the last per-pixel attempt.

## The session's cost (Shawn's /usage, 2026-12-23)

- Total: $40.19, API time 2 h 9 m, wall time 12 h 50 m.
- Opus (designer): $25.27. Sonnet (builders): $14.87. Haiku: $0.05.
- 98% of input tokens came from the prompt cache.
- Shawn is out of usage credits. Fast mode draws on credits, so leave it off.
- The designer's row is in meta/tokens.md.

**Next session:** read this file, then item 1 under "Next". Make the phone's bench the measure: add the split switches,
and have Shawn run it before choosing a fix.
