# Review, 2026-12-15: ground, earth, rocks, stores and the renderer core

Scope: src/landfall/field.ts, cache.ts, grid.ts, scene.ts, world.ts, scatter.ts, shaders.ts, gl.ts, and the rock code in populations.ts (rockProgram, rockConstants, rockDepth). Not re-derived: meta/design/landfall-review-2026-12-15.md (three clocks, one GLSL body per native, passMemo/heightMemo, Spine split, one light function, five hash families). Read from the source only; no pictures taken and nothing run. Items marked "check by picture" are read from the code and not yet seen.

Note on "rock scatter": scatter.ts is not a rock scatter. It lays the mountain cones of a `range` (called from form/eval.ts:841). Rocks are listed one by one in the scene text (eval.ts:1157, `rockOf`). Landfall has no way to scatter rocks as a population.

Ranked. Size: S under an hour, M a few hours, L a day or more.

## 1. Rocks and the ground rest on different surfaces (look, correctness) check by picture, M
- What: the drawn depth of the ground is the mesh at store heights only (shaders.ts:222, `h = storeNode(...)`). The ground's colour and normal use store + tail (`h0 = storeAt(vP) + t0`, shaders.ts ~240). A rock's base is set from `groundH(a.xy, 0.3)` and `groundH(w, 0.3)` (populations.ts ROCK_VS), which is store + tail at a fixed 0.3 m footprint.
- Why: at a distance the store texel is large (about 56 m at 5 km: (R0+r)*DU) and the tail holds every band the store does not. Those bands have amplitude of metres. A distant boulder sits on a surface up to that much above or below the mesh it is depth-tested against. The +-0.15*height skirt hides it only for small differences.
- Fix: give the rock its base from the same function the mesh uses (the store alone, or the mesh's own vertex height) and keep the tail for near rocks only, handed off by footprint. Or add the tail to the mesh vertex at the footprint of the vertex.

## 2. Float32 at kilometres: the noise lattice and the tail use absolute world coordinates (correctness, look) M
- Evidence: `band(p / lambda, ...)` (field.ts:1010 and the call at 1379) with p = world position. `placeAt` returns `fr_origin.xy + ...` (shaders.ts:23). At p = 10 km and lambda = 1 cm, q = 1e6, whose float32 step is 0.06 to 0.125 of a cell; at 30 km it is 0.25 to 0.5. The finest bands, the ones the near tail exists to show, jitter or collapse. The CPU body is double, so the probe (scene.ts:632, 16 places, probably near the origin) cannot see it.
- Same cause in the tail's normal: `f = max(dist*fr_view.x, 0.003)` and `vP + vec2(f, 0)` (shaders.ts ~237). Past 16384 m, float32 spacing is 0.002 m, so a 3 mm step is zero or 2 mm and the finite difference is noise. `vP` is a varying of absolute coordinates, so the interpolated position has the same error.
- Fix: carry places relative to the origin (fr_origin) and split the lattice index into an integer origin cell (CPU, exact) plus a small float offset; or compute `floor(origin/lambda)` on the CPU per band and pass it. Add a probe at 20 km and 50 km to the test.

## 3. Matter layers read the dulled normal, so rock and snow move with zoom (seamless hand-off) S
- Evidence: shaders.ts ~263-266: `n = normalize(mix(n, up, rel))`, then `slope = acos(n.y)` and `matterAt(slope, ...)`; `rel` uses `f`, the pixel footprint at the current zoom (and `rocks` fades with `f`).
- Why: a steep face at distance has its slope pulled toward flat as `f` grows, so the rock layer fades to earth (and the snow/earth line by slope moves) when the user zooms out. That is the "a line that moves with zoom" the standing rule names, and the meadow-colour-by-zoom lesson again, for the mountains.
- Fix: choose the matter from the store's slope (zoom-independent, plus the tail resolved at a fixed footprint), and let dulling touch only the lighting normal. Add a landfall-zoom style sweep over a rocky slope.

## 4. Rocks vanish with a hard cull; their replacement fades over other thresholds (seamless hand-off) S
- Evidence: ROCK_VS culls the whole rock when `max(width, height) < fr_view.x * length(c0)` (hard pop). The ground adds the rock's share to `rel` with `smoothstep(0.1,0.25,f)`, `(0.32,0.8,f)`, `(1.0,2.5,f)` (shaders.ts ~259), classed by width < 0.25, 0.8, 2.5 (rockCover, shaders.ts ~359).
- Why: a 0.5 m rock is drawn until f > 0.5 but its share is already 40% in from f = 0.32 (counted twice, ground too dull under a visible rock); a 2 m rock disappears at f = 2 while the share is only 0.33 there (a gap, ground too sharp). A size class steps at its width limit (a 0.79 m rock counts in class y and a 0.81 m rock in class z), so the pairing of draw and share differs by size.
- Fix: one function `rockShare(width, height, f)` in one place, used by the cull (shrink the rock to nothing as the share rises, no pop) and by the cover. Replace the three classes by a continuous area-by-width store, or keep the classes but make the cull and fades follow the class edges.

## 5. rockCover bake is texels x rocks, rebuilt on every place change (perf) M
- Evidence: shaders.ts rockCover loops all rocks in every fragment. The store is (NU+1) x NT = about 913 x 556 = 508k texels (R0 2 m, REACH 60 km, NT 556). 1000 rocks is 5e8 iterations per bake; the bake is keyed by `rockKey|eye` (scene.ts:769), and `gl.finish()` makes the page wait for it. The bake also reads every rock whatever its distance.
- Fix: draw the rocks as points (one per rock, additive blend) into the texture, a tent of a few texels each: O(rocks + texels). Skip rocks whose tent lands on a texel they would not change.

## 6. Uniform location cache is keyed by label, never cleared (correctness) S
- Evidence: scene.ts:1105 `key = `${p.label}:${name}``; labels are not unique ('ground cache', 'blade table', 'rocks' for every shape) and `uniformAt` is never cleared. `programs` is an LRU of 20 that deletes programs (scene.ts:130) with no "held" test, unlike `bakes`.
- Why: after a scene edit the same label names a new program, and a location from the old (deleted) program is set instead. A null or wrong location makes the uniform write silently do nothing, which is the failure the errors rule bans. The live `groundProg`/`rockProg` are fetched from the cache only in setField, so they can age out while being drawn, and a deleted program used later raises INVALID_OPERATION. No test covers either.
- Fix: key by the program object (WeakMap<Prog, Map<name, loc>>); give `programs` the same `held` test as `bakes` (the programs the Spine references). Throw if a name the caller needs is missing.

## 7. Water tiles key leaves out the sea level (cache key) S
- Evidence: scene.ts:734 `key = `${l.value}|${this.rockKey}|${eye}`` but `createTiles(..., this.look.sea, ...)` (scene.ts:747). The meadow key at :781 does include `look.sea`.
- Why: a scene edit that changes only the sea level keeps the old tiles (and their store read-backs) until the field, rocks or eye change: a stale simulation drawn at the wrong level.
- Fix: add `this.look.sea` to the key. A test: change only the sea, expect `tilesKey` to change.

## 8. Possible bald disc under the eye (look) check by picture, S
- Evidence: in groundCache, the meadow cover is read only when `up > 0.2 && up < NU*DU - 2*DU` (shaders.ts ~270); inside up <= 0.2 (r < 0.44 m) `mc` stays 0, the `up >= ...` branch is for the far edge. Likewise the store slope (uShade) and rock cover are not read there; the normal comes from the finite-difference branch.
- Why: looking down at one's feet the earth shows without grass for a 0.44 m circle, and the blades (own cover rules) may stand in it. A hand-off the review did not list.
- Fix: read the store at u in [0, 0.2] (the texel exists; the 0.2 exclusion looks like a guard for atan at the pole): clamp u instead of branching.

## 9. Rocks run the whole field twice per vertex per frame (perf) M
- Evidence: ROCK_VS (populations.ts) calls `groundH(a.xy, 0.3)` and `groundH(w, 0.3)`: store read plus `F_tail` (all noise octaves) for each of up to 642 vertices (MAX_DEPTH 3 icosphere) of every instance, every frame. `ground` (the base under the rock's centre) is the same for every vertex of a rock and every frame.
- Fix: compute each rock's base height once per place (CPU `evalField` memo, or one texel read) and put it in the constants; read only the store for the vertex (see item 1). The tail is only needed where a rock is near enough that a pixel is under a centimetre.

## 10. Placement numbers: mixed families, a lossy double seed, and shared variants (one number per thing) S
- Rocks: populations.ts rockConstants uses `fraction(number)`, `fraction(number + 1.7)`, `+3.1`, `+5.3`, a `sin` hash of offsets, not sub-streams. Rocks whose numbers differ by 1.7, 1.4 or 3.6 share a value, and `sin` hashes differ across engines (CPU only here, so repeatable, but it is a sixth hash family next to the five already named).
- scatter.ts:35: `seed = number*1000003 + 99`, then `rngOf(seed + ci*73856093 + cj*19349663)`, where rngOf computes `seed * 2654435761` in doubles. The product passes 2^53 (9e15) once `seed` is above about 3.4e6 (that is, any `number` over 3), so low bits are rounded away and different cells (and different numbers) can get the same stream. The cells' offsets differ by whole multiples that this rounding eats.
- scatter.ts:78: `rngOf(0 * 1000003 + 0 * 131 + (v + 1) * 7919 + 17)`: the eight variants' radius and height do not depend on `number` at all, so every range has the same eight masses. That is Terrain's own (the port), but it breaks "one number per thing".
- Fix: use hash3 (field.ts:75) with the number and a named salt per part, in integers via Math.imul. Say in the design that the variants now follow the number (a change of look, so Shawn decides).

## 11. scatter.ts clips silently (errors) S
- Evidence: scatter.ts:45 `reach = Math.min(40, Math.ceil((d1 + slack)/cs) + 1)`: a range with far/spacing above 39 simply stops at 40 cells with no error, and the masses end in a square cut. The 2000 cap throws, good; this one does not.
- Fix: throw with "give the masses more spacing" as the cap does, or scale the cell size.

## 12. Per-place read-backs and `gl.finish()` in every bake (perf, loop speed) S
- Evidence: scene.ts bake() calls `gl.finish()` for each of the passes, store, water, shade, rockcover, meadow (6 or more per place). readBack (scene.ts:882) pulls (NU+1)*NT*4 floats = 8 MB for each of two stores, blocking, to build tiles and the grass horizon.
- Why: each finish serialises the CPU and GPU; on the iPhone, with one bake over a second already flagged by the code, the page is frozen across the sum.
- Fix: finish only when timing (`bench`/cost) or on the last bake; read back R32F only (the water store is RGBA32F, three channels unused for the tiles). Measure before and after on a place change; the loop budget wants it visible.

## 13. Dead and duplicated knowledge between TS and GLSL (simplicity) S each
- The rock stride: "twelve each" in comments (scene.ts:144, shaders.ts rockCover) and `ROCK_STRIDE` in code; rockConstants ends in a `0` padding slot nothing reads.
- The size classes 0.25 / 0.8 / 2.5 and the fade ranges live only in GLSL strings in two shaders (item 4); `MAX_PX_ANGLE` (populations.ts, "5 degrees over 1000 px") repeats the finest fov that the scene derives (`finestFov`).
- `R_EARTH` and the curved `vP` exist only in the rock shader (populations.ts:480, 506). The ground has no curvature (groundVs: `gl_Position = fr_viewProj * vec4(p.x, h, p.y, 1.0)`; groundCache `to` uncurved), and the rock's `gl_Position` is flat too. So a rock is lit and hazed from a curved position and the ground from a flat one (a 2 m drop at 5 km, 280 m at 60 km). Either one function for both or none.
- Fix: one exported constants block (strides, classes, earth) generated into GLSL from TS.

## 14. Past the store (r > 60 km) the cover is a different rule (hand-off, low) S
- shaders.ts ~273: `else if (up >= NU*DU - 2*DU && h0 >= sea) mc = grassCover(...)` ignores the meadow's `where`, rivers and rocks; the comment admits it. The grid reaches the mesh edge (REACH = EXT_RADIUS) so a pixel only gets here in the last two nodes. A 2-node ring where the meadow turns to plain cover; probably hidden by haze at that distance.
- Fix: leave, but write the haze distance at which that ring is opaque into a test, or clamp u and read the store edge.

## 15. Ground-cache redraw on every drag frame (perf) M
- Evidence: viewKey (scene.ts:1023) includes yaw, pitch and fov, so while the user turns, four RGBA16F targets at canvas size are redrawn each frame, with three `tailAt` calls per pixel (h, +x, +z), each running all octaves of every banded native. It is "once per view", but a view changes every frame in a pan.
- Fix: while the view moves, draw it at a lower scale and settle (the "falling behind degrades" rule), or take the normal from the store's slope plus one tail sample and the analytic derivative of the bands.

## 16. What ground and rocks cannot do that Terrain / the V8 reference did (look) not diffed against the originals, M each
I read terrain-world.md's headings only and did not open the V8 scripts; these are gaps read from this code.
- Matter layers are smoothsteps of slope or height only (matterAt, shaders.ts:93, `by` slope|height). No noise breakup: snow and rock edges follow clean contours, which shows as a drawn line on a long slope. Fix: let `at` carry a band of the field's own noise (small, one number per layer).
- Rocks are single icospheres (3 noise octaves, flat facets, one colour times a speckle). No strata, no clusters or boulder families, no talus under a steep face, no density rule by slope or by water (a rock can stand in a river; nothing checks). Fix: a `rocks` population like the meadow's, with `where`, a size range and one number; the same rock form drawn at every size.
- No cliff or overhang: the field is a height of (x, z), so no caves or arches. Expected; say it in the design so nobody expects it.

## Checked and fine (no action)
- Cache.get drops only what is not held and keeps the newest (cache.ts); bakes pass a `holds` test.
- GPU resources on a place change: bakes deleted on eviction, tiles disposed (scene.ts:737), the ground cache textures and depth deleted on resize (scene.ts:1046). The placeholder textures (noMeadow, noTilesTex) are made once. I found no leak per place change.
- Log-polar seam: the angle is REPEAT-wrapped in bake and `gridNode4` uses a modulo; NT is even and the mesh takes every node, so I found no seam in the grid itself.
