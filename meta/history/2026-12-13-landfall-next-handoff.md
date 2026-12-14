# Landfall next: handoff, 2026-12-13 (fourth session, late)

Read first:
- `meta/design/landfall-next.md` (the rewrite's design, with Orin's corrections and the "Learned:" lines);
- `meta/design/review-2026-12-13.md` (why);
- the earlier handoff `2026-12-13-rounds-5-7-handoff.md`.

The public overview is `/phylomorph/landfall-review.html`.

## Shawn's direction (this session)

- "Ignore ink for now. Leave old demos alone, but start new code from scratch for Landfall: don't inherit old limitations. Don't bother improving the look of water or anything else; it's good enough for this round. Do the rewrite or refactor as you suggest."
- New code lives in `src/landfall/`, served at `/landfall/next/`. Nothing imports `src/phylomorph/terrain/`, `src/phylomorph/landfall/` or `src/ink/`; `grep -rn "phylomorph/terrain\|/ink/" src/landfall` must stay empty.
- Today's `/landfall/` (old tree) stays live and untouched until the swap. **Ask Shawn before the swap.**

## Live on `/landfall/next/` (rounds 1–9)

| Round | Commits | What |
|---|---|---|
| 1 | 1bac6c8 | The spine: frame block, texture registry, log-polar eye grid, a field DAG lowered to GLSL, programs keyed by shape hash and bakes by value hash. |
| 2 | 098b286 | The kernel evaluator: objects with `self`, extend and `omit`, and functions, on Form 0.2's parser. Sums are packed, so adding a term changes values only. A GPU read-back test agrees with the CPU. |
| 3 | d9211b3, c5eb6f1, 0630afa, 3f581a9 | `prelude.form` (world, coast, ground, `pin`, range, ocean, sky); places in degrees; pass natives; `matter {color, roughness, transmission}` on every form; gullies and rounding; the ranges scattered as Terrain did. 0630afa fixed a cost regression: the store reached 12 km and the mesh 60 km, so past 12 km every pixel evaluated the whole field. |
| — | 5384ec3 | The exact port of Terrain's lighting and sky. The sky library is copied into `src/landfall/sky/` (about 9.8k lines; a candidate for trimming). |
| 4 | 69ba419 | One `course` kind; the trench; written river levels honoured, omitted ones from the ground; all of v8.form in the new words (`src/landfall/scenes/v8.form`, 20 views). |
| 5 | b1bce64 | Grass and rocks as populations. The meadow's `where` is the `inland(course, margin)` native, lowered to GLSL. Culled rocks hand their coverage to roughness. |
| 6 | da2cce9 | Water: level plus flow (Manning discharge over bed area), swell, flow-carried ripples, foam, glints, reflection. |
| 7 | 2f4acdf | Simulated tiles: 256² at 0.1 m at the rapids and the rocks in the river. |
| 8 | e2912c5 | The interface, read-only: the drawer, compass, time strip, tilt band, zoom to 5°, gold selection. |
| 9 | 5ecc91e | Editing: live Source check, handles, drags that compile no programs. |

**Cost:** about 13.5 ms on the phone profile (M2 Max at phone size; no real phone measured).

## Since round 9

- **d875e4c, drags:** a pin went from 418 to about 80 ms a move, and a summit from 1336 to about 80 ms (M2 Max).
  - Causes: every water tile was refilled on each change (now cached per tile), and CPU pass values were remembered per call (now keyed by the pass's value hash).
  - Left: about 55 ms is CPU gullies on the moved pin's read of the base. The target is under 50 ms.
- **The iPhone hang (merged in d875e4c).** Shawn's phone fell 6–13 sim steps behind every frame and then hung. Cause: 8 full-atlas steps a frame stalled the GPU, and iOS lost the context. Now:
  - 2 tiles instead of 15;
  - at most 2 steps a frame, with the clock slowing instead of queueing;
  - `webglcontextlost` is caught and shown (for now restore reloads the page);
  - a 1 s frame and bake watchdog;
  - the behind-notes aggregated.
- **Shawn: "it should never ever hang; that's like an uncaught error."** This is now a rule in the global CLAUDE.md, under Errors.
- **Not done:** splitting the CPU tile build (about 58 ms) so it yields; restoring the context in place.

## Before the swap (open, in order)

1. **Shawn's phone test after d875e4c:** no hang, a smooth frame, a drag.
2. Drags under 50 ms: CPU gullies on a pin's read.
3. The mouth's sliver: a coast shore lip at 223°/147 m beside the trench's blend, measured and not fixed.
3. Not yet ported:
   - the water's mirror of the land, and the star and moon images;
   - the journey scale on the time strip;
   - cloud shadows on the blades;
   - wind is a constant;
   - weather defaults are hard-coded (the prelude's sky has no inputs for them).
4. Trees and groves are written but not drawn (as before: Landfall draws no trees).
5. Shawn's words still open:
   - `distribution` (not added);
   - the `number` rule (omitted means a hash of the part's path, with a TODO).
6. The 9.8k-line sky copy: trim it to what Landfall uses.
7. **Then ask Shawn:** swap `/landfall/next/` to `/landfall/`, and where the old one goes.

## Lessons

- **Builders approximate when told to "port".** Say "port exactly, no guessed constants" and ask for side-by-side shots of both pages from the same view.
- **Parallel builders on one file conflict.** Rounds 4 and 3c both touched `shaders.ts`, and rounds 7 and 8 both touched `scene.ts`. Resolve the merge in the main tree.
- **A builder copied by importing.** The look port imported Terrain's sky; grep for imports before merging.
- **Budget overruns are common.** 50–80 tool calls against 45 on the look ports.
- **Commit quotes:** 5384ec3 has an "omitted" quote line, and 5ecc91e's Seng-ts'an wording is unsure. Earlier ones are listed in the previous handoff.
