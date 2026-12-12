# Handoff, 2026-12-12 (afternoon): the water lab rewrite is built at /water2/

All six stages of meta/design/water-lab-rewrite.md are on main and live at https://phylomorph.healtoletgo.com/water2/. /water/ is untouched; it switches to water2 only on Shawn's word, and then the old code goes.

## What /water2/ is
- Rivers are Terrain path courses with width and depth at each end, bank slope and flow (terrain/course.ts, pathbeds.glsl); a `sea` land step with a coast, beach, tide and swell (terrain/coast.ts, sea.glsl). Breakwaters are courses with negative depth.
- The page edits the scene directly (water2/: main, scene, shape, pick, ui, scenes, add); nothing parsed back.
- Flow is added at sources, totals derived; the current solves in a Worker (water/currentWorker.ts).
- Stamps rasterised, a two-Gaussian separable kernel (water/kernel.ts), RG32F state; 512 field on every device (256 lost ripples on the phone; look before speed).
- Land as a tile mesh (water/tiles.ts) and one planar mirror pass (Terrain's mirror.ts); frame 30-50% cheaper.
- Ranges everywhere (water/ranges.ts), components by seed, never re-drawn.
- Scenes (picker at the top of the first page): Straight river, Y confluence, L bend, Pool, Harbour, Delta, Wide bend, Boiling pool, Coast, River mouth, Two springs, Sets.

## Open, in rough order
- Nobody has driven the editing by hand: drawing courses, dragging places, snapping, the sheet's pages. Do that first, on a phone.
- An item's seed is its list index: removing one reseeds those after it. Breaks "one number per thing"; give items their own number.
- Courses can't gain places after drawing; no hover preview while drawing.
- Surge is one gain on the whole current (exact for one varying course only). Whirlpool and boil settings aren't ranges.
- Water pixels (~3.5 ms, the refraction march) are the next cost. Tile level-of-detail pops (no geomorph). Mirror ripple offset untuned.
- The beach fills most of the phone frame in the sea scenes; swell crests look lumpy in Sets.
- Terrain's mesh.ts was not reused (bound to its level stack); water has its own tiles.ts.
- Still open from /water/ (fold in or drop at the switch): headless shots ignore the address's time; far-horizon steps; pump-term mounds; pan clamp; silent `?? 0` in water/main.ts.

## Session notes
- Builders ran in worktrees, squashed with a written message and the ledger row. The full check stayed ~57 s and quick ~6.4 s throughout.
- Quotes: three times I wrote a line I couldn't source and had to amend. Write only the line you are sure of; mark "in substance" otherwise.
