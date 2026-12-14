# Landfall, from scratch (2026-12-13)

Shawn: "Ignore ink for now. Leave old demos alone, but start new code from scratch for Landfall: don't inherit old limitations. Don't bother improving the look of water or anything else; it's good enough for this round. Do the rewrite or refactor as you suggest." The suggestions are in `review-2026-12-13.md` and `review-language-runtime.md`.

## What is decided

- **A new tree, `src/landfall/`, served at `/landfall/next/`** until it does everything today's Landfall does; then it replaces `/landfall/`. Nothing in it imports `src/phylomorph/terrain/`, `src/phylomorph/landfall/` or `src/ink/`.
  - Code is copied in and rewritten where useful: the form kernel, shader bodies, the sky library.
  - Copied code drops what it carried for older lives: versioned config, migrate, the sheet, saved lands, uniform arrays with caps, and distance cuts.
- **Old demos are untouched,** today's `/landfall/` included. Its gate entry stays until the swap.
- **Looks are ported, not improved.** The aim is today's picture from a simpler machine. A look difference is a bug unless it comes from removing a limitation (a cap, a distance cut).
- **The ink core** is out of scope. **The interface stays DOM:** the drawer, Source, Forms, Views and About, and the gold selection, ported.

## The language: one language

1. **Kernel:** objects with late-bound `self`, which can be extended and can drop a field; functions; application.
   - `input`, `output`, `let`, `part` and `omit` are kinds of field. Records are objects, so views and the eye are values and can be selected.
   - Keep Form 0.2's lexer, parser, printer and spans (the edit round-trip works); rewrite the evaluator on this kernel.
   - Orin: derived, not kernel: a **population** is a function (cell, number) → list of objects; a **course** is a list of places plus an interpolant. Neither gets evaluator cases.
2. **Fields are functions of a place** (`Field<T>`: Place → T, a place on the ground plane; height is itself a field).
   - The natives have both a CPU body and a GLSL body: noise, cells, cone, distance to a course, blur, trench and the others Land had.
   - **Any field expression lowers to GLSL.** The world's outputs are field expressions; the meadow's edge and the grass predicate are just more of them.
   - Orin, **what a native declares** (so lowering is total and nothing reads syntax the way `limitsOf` did):
     - a signature over GPU types only: Number, Length, Angle, Bool, vectors, Color, and fixed-shape records such as Matter (a GLSL struct);
     - which arguments are **uniform** (one value for the whole field: a radius, a course's knots, which go to a texture, never a capped array) and which are **varying** (fields);
     - **pointwise or pass**: pointwise natives inline into the fragment; blur, gullies and the running minimum read neighbours, so they lower to a pass that bakes a store, with their reach in world metres (taps in metres, never texel steps);
     - **bands**, if it has them (octave k → contribution), for the store/tail split below;
     - the two bodies, and a test that samples both at fixed places and compares. Hashes are 32-bit integer (GLSL ES 3 `uint`), so CPU and GPU agree bit for bit; otherwise a rock placed on the CPU floats over the GPU's ground.
   - Orin: lowering is structural recursion over the evaluated DAG: constants become uniforms, lambdas inline, natives emit their bodies, `if`/`&&`/`||`/comparisons map one to one. Anything else in a field position (Text, an object, a list of unknown length, recursion) is a **checker error at its span**, by name. No fallback, no "not drawn yet". Bounds for culling come from the natives' own interval bodies, or don't exist.
3. **The catalog is a library written in Form** (`src/landfall/prelude.form`), not a TypeScript table.
   - Nine entries: world, coast, ground, pin, rock, river, grass, ocean, sky. (Orin: the count said 8; `woodland` from the review is left out on purpose until trees come back.)
   - Any form may be a part. There are no `accepts` lists, no `single` flags, and no evaluator cases keyed by kind.
   - The constants a lowering held become visible defaults in the prelude, or internal constants of a native.
4. **Words:** `matter` on every form (replacing per-kind colours, snowLine and rockSlope); one `course` kind (an ordered curve with values at its knots); a place with no height stands on the ground or the sea; `@` prints bearings in degrees; no "Form" suffix; `valleyWidth`; slope is an Angle; v8.form is rewritten to match, with no saved files to migrate.
   - Orin: name the two still-open words now, or the builder coins them: a range used as a distribution is a **`distribution`**; `number`'s one rule is "optional; omitted = a sub-stream of the parent's number by the part's path" (round6-review item 32), and `detailNumber` goes.
5. **River level:** a written level is honoured, and the trench cuts to it. An omitted level is the ground's running minimum down the course, with no read-back.
   - Orin: that minimum is not a field of place; it is a value along the course: an N×1 pass over the course's samples (landfall.md "The running minimum"), which the trench reads. A pass native as above.

## The runtime

1. **One pass from the source to the GPU.** Source → check → evaluate (an expression DAG) → outputs (field expressions, populations, the eye, views) → GLSL programs and stores → frame. Nothing sits between: no Land steps, config JSON or `Lowered`.
2. **Recompute by hash.** Orin, the unit and the two hashes:
   - Each DAG node carries a Merkle hash of its kind and children, memoized, so hashing an edit costs the changed nodes. Spans and whitespace are not in it.
   - **Shape hash** (constants and list lengths abstracted to uniforms/textures) keys a **GLSL program**. **Value hash** (shape plus constants plus the eye) keys a **store bake** or an **instance buffer**. So dragging a pin re-bakes the ground and never recompiles; adding a pin doesn't recompile either.
   - The unit of a store is one output field; of instances, one population. Moving a rock rewrites its population's buffer.
   - Rock coverage → ground roughness must not put rocks in the ground store's hash (or moving a rock re-bakes the ground): the fragment reads coverage from the instance data or from its own store.
3. **Stores are caches of fields, never second definitions.** A store bakes a field's coarse bands over the eye's grid. Past the store's texel the finer bands run procedurally in the fragment, each through `resolved(size, footprint)`, with what is dropped returned as `roughness`. The finest detail is the footprint at maximum zoom, so zoom computes nothing.
   - Orin, the split must be total: the tail of `min(a, b)` is not `min` of the tails. Rule: only bands in **additive position** (reached from the output through `+` and scaling by a uniform) go to the tail; a banded native under anything nonlinear (min, max, trench, a predicate) is baked whole at the store's texel and its finer bands go to roughness. The lowering decides this from the DAG, never from names.
4. **One store grid:** log-polar about the eye, the fixed eye's natural grid. One mesh, also log-polar, draws the ground and the water. The eye is a world value: a new eye is a new grid, invalidated the ordinary way.
   - Orin, words: "frame" had two jobs (this coordinate frame and the frame drawn each 16 ms). The coordinate one is now the **grid**; "frame" is only the drawn frame.
   - Orin, no near disc: use radius u = log(1 + r/r₀) with θ wrapped (REPEAT). It is linear near the eye and logarithmic far, one chart, no seam (a disc's edge is a branch, so a hard line on screen). Cells near the pole are oversampled, which costs a little and misreads nothing.
   - Orin, what one grid can't serve, said honestly: (a) **past the grid's reach** (the sea to the horizon, the world beyond its extent) the field is simply evaluated procedurally: a field is defined everywhere and a store is only where it pays; (b) **simulated tiles** need a uniform Cartesian grid for their stencils, so a tile is a store on its own local square grid. A store has a grid; there are two kinds of grid, eye and tile, and no third; (c) **flow and other vectors** are stored in world components (x, z), never (r, θ), or they turn with the bearing; (d) populations are placed by world cell, never by grid cell, so grass and rocks don't drift when the eye moves.
5. **Plumbing:** one uniform block per drawn frame, the **frame block** (eye, view, sun, time, footprint scale, detail bias); a texture registry instead of numbered units; one list of passes. Every GL call that can fail is checked (compile, link, framebuffer status), and every error reaches the messages log.

- **Learned:** past the grid's edge only cheap, additive bands may be evaluated directly; the grid reaches the mesh's end (0630afa). A pass (blur, gullies, round) holds its last row out there, and the probe checks a pass inside a pass on a cheap field of its own, since exact it costs the lattice squared per place.
- **Learned (round 4):** a pass need not be over the grid: the running minimum is a pass over the course's samples (a texel a sample, `uLevel<id>`), which reads the grid's stores by name and is baked after them. The water's surface is a store of its own (`uWater`), continuous (the level falling a metre a metre past the bed's edge) so its edge is the ground's and not a texel's; the river's matter rides in the constants after the ground's. A field that reads a course carries which levels it reads in its shape (written: no pass).

- **Learned (round 6):** the water's store is RGBA32F, R the level and GB the current in world x, z, baked by `F_flow` (field.ts `TF`: Manning's discharge at the head, gathered as the bed widens, the plume past the mouth). The fragment meets the ray with the surface's plane (the sea's or the river's level), so the bands are drawn at the surface and not at the ground under it. `src/landfall/water.ts` is the bands; `waterBand` is round 7's plug. Not ported yet: the mirror of the land, the stars' and moon's images, the mesh's long-wave rise.

## The phenomena (native kernels, ported)

- **Ground:** height from the store plus the procedural tail; matter from the `matter` field.
- **Grass:** an instanced band. A blade is seen by its length on screen; the blade order doesn't depend on zoom; blades come and go by narrowing.
- **Rocks:** instances from a population with no cap; a rock under a pixel hands its coverage to the ground's roughness.
- **Water:** level plus bands, flow as a field, ripples carried by the flow, and simulated tiles at the sources (round 5, as built).
- **Sky:** the forked sky library, ported through the frame block.

## Build order (each round deploys at `/landfall/next/`, has a done-when check, and fits ~45 min of a builder)

Orin: the old round 1 proved plumbing, not the hard part (field → GLSL → store + tail, keyed by hash), and rounds 2, 5 and 6 were each two or three rounds. Reordered:

1. **Spine:** app shell, frame block, texture registry, error log, the eye grid (store and mesh), and a field DAG built in TypeScript from three natives (`noise`, `cone`, `+`) lowered to GLSL, baked, and tailed by the additive rule; program/bake caches keyed by the two hashes; `cost` and `shot` at `/landfall/next/`. Done when: shot shows the ground, and changing a constant re-bakes without recompiling (the log counts both).
2. **Kernel evaluator** on Form 0.2's parser (objects, `self`, extend, `omit`, functions), producing round 1's DAG; checker errors at spans for non-lowerable fields. Done when: node tests, and a one-line `.form` draws round 1's ground.
3. **Prelude and ground natives:** coast, pin, trench, blur as a pass, `matter`; the sky. Done when: a hand-trimmed v8.form ground matches today's within the look check.
4. **River and the full v8.form:** course, the running-minimum pass, written levels; all of v8.form rewritten. Done when: today's v8 picture.
5. **Grass and rocks:** populations, instances, coverage to roughness.
6. **Water:** level, flow (world components), bands, ripples.
7. **Tiles:** the tile grid and the simulation at the sources.
8. **Interface, read-only:** the drawer, Forms, Views, About, selection.
9. **Interface, editing:** Source with live re-check, handles, drag through the value hash. Then swap to `/landfall/`.

## Open (Shawn)

- How long `/landfall/next/` lives beside `/landfall/` (proposed: until round 9, the swap).
- Transitions on an edit (ink-like morphing instead of a swap) are not in this rewrite.
- Orin: the two words in Language 4 (`distribution`, the `number` rule) were round 6 decisions waiting on Shawn; confirm them before round 3.
