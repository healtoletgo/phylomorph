# Landfall: a deep review, and the rewrite it points to (2026-12-15)

Shawn, before leaving for the night: "how we can make this radically simpler, radically more performant and radically more expressive, assuming you could rewrite this whole thing from scratch, knowing what you know now … I like the way it looks. I have no opinions about how it's implemented."

Sources: this session's phone benches (8c54834 to 3f71046), the zoom sweep (0ae5836), a cruft inventory of src/landfall, and Orin's architecture review. Claims below are measured unless marked.

## The verdict

The core is sound: fields are lowered to GLSL, baked into one log-polar store about a fixed eye, and keyed by a shape hash (program) and a value hash (bake).

The grass is what has drifted. It is drawn three ways:
- geometry blades;
- a ray-marched volume, whose tile is a *different* population from the blades;
- a per-view blade table.

They are held together by constants fitted at one light and one place: `THIN_GAIN`, `VOL_K`, the thinning curves mirrored by hand in TypeScript. Every fix this week was another fitted constant. That is the cruft Shawn suspected, and it is also where the time goes.

## Where a frame's time goes (iPhone, ms per draw, eight draws a frame)

| View | 3f71046 | Before this session |
|---|---|---|
| 60°, still, everything | 11.8 | about 18 |
| 5°, still, everything | 18.2 | about 27 |
| 60°: ground and sky only | 3.4 | 7.0 |
| 5°: ground and sky only | 4.7 | 11.5 |
| 60°: the volume's share | about 6 | about 10 |
| 5°: the blades' share | about 7 | about 7 |

The phone throttled 1.5x during the run, so the absolute numbers are high. The proportions hold.

**What is left:**
- At 60° it is the volume.
- At 5° it is the blades: 2.5M blade slots on a 1M-pixel canvas, and every slot runs its vertex shader every frame, alive or not.
- While turning, the blade table is rebaked every frame.

## From scratch: three clocks

The fact to build on: **the eye never moves within a place.** Shape, matter, cover and the blades themselves are fixed for the whole stay. Only light, wind, water and time change. Each piece of work belongs to the slowest clock that changes it.

**Per place** (the eye moves, or the world is edited):
- The stores, as today.
- The mesh heights, read once into a texture or buffer. The per-frame ground program then carries no field code and never recompiles when the field's shape changes.
- **The grass as a pool of blade records per world cell, in rank order.** Each record holds:
  - its root;
  - the ground's height at the finest footprint;
  - its height, facing and tone;
  - whether it is alive.

  Dead blades are dropped when the pool is made. A cell is made the first time it is seen and kept while the place lasts. Zooming draws a longer or shorter prefix of the same list (rank order), so zoom computes nothing.

**Per view** (a turn or a zoom):
- The CPU lists the visible cells and a prefix length for each.
- The ground cache, as today.
- Nothing about blades is rebaked.

**Per frame:**
- Each blade vertex fetches its record, adds the wind and projects. No hashes, no thinning sums, no dead slots.
- Each ground pixel adds light, the canopy and water.

**The grass is one population, shown two ways, matched by construction.** The volume's tile should be generated from the same blades the geometry draws:
- The geometry draws the ranks it keeps.
- The volume draws, statistically, the ranks the geometry drops.

The hand-off then matches without fitted constants, at every light and every zoom, and `THIN_GAIN`, `VOL_K` and the two-wind problem all go. This is the radical change, and the one that makes the rest simpler.

**One GLSL body per native.** The CPU bodies exist for a reason that no longer holds: rocks are placed on the GPU today (`groundH` in ROCK_VS). The rare CPU queries (handles, measuring) become one batched read-back. This deletes:
- the CPU bodies;
- `passMemo` (up to 150 MB);
- `heightMemo`;
- most of the probe.

**Rejected:**
- Deferred shading: it fights the multisampling the thin blades rely on.
- The volume alone with no geometry: near blades need silhouettes.
- Direction-space ground tiles, so that a turn reuses the ground: worth it only if turns still miss 60 fps after the above.

## Done tonight (all on main)

1. **The meadow keeps its zoomed-in colour at every zoom** (0ae5836).
   - Shawn chose the zoomed-in look.
   - The zoom sweep found the blades cover about 95% of a patch. It is the blades themselves that darken when thinned: more of each kept blade's base shows.
   - Fixed with `1 + 0.42 (1 − share)`. Every patch now stays within 8% of its 5° colour from 5° to 60°; before, it fell to 78%.
2. **One wind for the whole meadow** (15b0837). The volume read the weather's wind (0.15) while the blades swayed at 0.3.
3. **A bake the frame still reads is never evicted** (1a2d795).
   - The bake cache's 12 slots could delete a texture still bound by name. That is likeliest during a drag, about 5 bakes a move. The texture then draws nothing.
   - GL errors were read only on the first three frames. They are now read once a second.
   - This is a candidate cause of the intermittent hang and of blank parts; not reproduced.
4. **The ground mesh draws only the columns the view can see** (06cec65). That is about a sixth of a million triangles at 60°, and a few columns at 5°. The picture is identical.
5. **Cruft cleanup** (1c620d5, pixel-identical): dead GLSL and frame-block fields, the grid's polar/uv arithmetic and the meadow cover test each one function, one `pcg4` and `h31`, one view key, and a sea getter that throws instead of `?? 0`.
6. **Per-place blade pools** (plan item 1, merged after the plan below was written): each subcell's blades are baked once a place into a pool block. Turning back or zooming back bakes 0 rows (it was every listed slot, every frame). Desktop frame time 12.9 → 10.9 ms. Same picture, and the zoom sweep is unchanged.
7. **The zoom sweep is a script** (`scripts/landfall-zoom.ts`, in CLAUDE.md): run it on every change to the meadow.

## Water and grass compared (added 2026-12-15, after Shawn's question)

The review above did not compare them; it should have. Full design: `meta/design/flows-and-media.md`.

- **The gusts are written twice** (water.ts `windGustCoarse`, populations.ts `windGust`): the same octaves and phase, different hashes and wind values, so a gust is not the same gust across the shore.
- **`resolved()` has two curves** with one name (water.ts:13, populations.ts:25).
- **Water already does what plan item 2 is after:** each wave band is drawn as far as resolved, and what it drops goes to `roughness`, matched by construction. The grass rewrite should copy that pattern.
- **Flows push media.** A brush is one kind, a painted field; bound to a flow (wind, water's current) it changes the cause and shows on everything the flow crosses; bound to a medium (grass, water's surface) it changes only that thing's response. Whirlpool and boil belong to the current, not the wind; a vortex is one feature of any flow.

## The plan, ranked by what it buys

1. **Per-place blade pools** (the three clocks for grass). **Done (see above).** What is left of it is dropping dead blades when a block is made, so the draw stops running vertices for slots that will never be drawn.
   - It removes the per-view table, `grassCells`' per-view cell facts, and dead vertex slots.
   - Expected: at 5° the blades' 7 ms falls to the record fetch and wind, perhaps 2 to 3 ms. Turns stop rebaking.
   - Risk: the table failed twice before. The cause (texture units) is now fixed, and a per-view table already works (8c54834), so this is a change of lifetime, not a new mechanism.
2. **The volume from the same population.**
   - It removes `VOL_K`, `THIN_GAIN` and the separate blade tile.
   - The volume then marches only where the geometry dropped blades, so its step count can follow the canopy's parallax in pixels instead of a fixed 12, 8 or 5. That is the 6 ms at 60°.
   - Measure the parallax first.
3. **Mesh heights per place** (no field code in any per-frame program), and one shared light function, `shade(albedo, n, v, t, ao)`, for blades, volume, rocks and ground.
4. **One integer hash**, seeded by the thing's number.
   - Today there are five hash families, two of them sin hashes that lose precision kilometres out on phones.
   - The meadow's patches and the wind ignore the meadow's number, which breaks "one number per thing".
5. **Split the Spine.** It is a class of about 60 fields owning place, view, frame, probe and measuring. It becomes three: place, view, frame. The measuring code moves to scripts.

6. **Flows and media** (`flows-and-media.md`), after items 1 to 4: Field widened past heights, the wind and the current as velocity fields built from `uniform`, `gusts`, `vortex` and `source`, every thing's inputs able to take a field. Reviewed by Orin and decided by Shawn the same day: no new kinds (a flow is a velocity field), `damping` the one response word, wind features may fade with height, a long-grass patch is a second stand, water's own surface causes (swell, painted turbulence) pinned until built.

Amended by the comparison above:
- **One wind** (the decisions handoff's first task) is one GLSL wind function (direction, veer, gusts) that water, grass and clouds include, not only one number; written so a flow's features can add to it.
- **Item 4, the hash:** the wind has its own stream; and one `resolved()` curve, then the hand-offs re-measured.
- **Items 1 and 2:** brief the grass rewrite with water's band-to-roughness code as the pattern.

## Expressiveness: what a scene cannot say today

- **Fields combine only by `+`.**
  - The design promised comparisons and `if`.
  - The smallest change is one pointwise `op` node in the evaluator. The store/tail rule already says which positions are additive.
- **Fields are only heights** (`Field<Length>`).
  - `Field<Matter>`, lowered to a GLSL struct, would let `steeper` and `higher` become prelude functions over `slope(height)`, and the hard-coded layer loop goes.
  - The grass's `where` would stop encoding a bool as the sign of a length.
- **The grass is a constant, not a form.**
  - `density`, `height` and `matter` should be fields, replacing `MD_BASE`/`MD_TIP` and the constant density.
  - Only the first grass form is read (eval.ts, `meadow ??=`); every grass form should draw with its own number.
  - A grass form's `tuftWidth` is read and sent to the GPU, and nothing draws it.
- **Wind and weather are not in the language.** They are hard-coded twice in scene.ts.

## Decisions for Shawn

**Answered 2026-12-15 (morning):** 1. one wind, and the weather blows harder; 2. rewrite the grass; 3. a new hash may change the patterns, provided independent phenomena draw from independent streams. The plan is in meta/history/2026-12-15-decisions-handoff.md.

1. **One wind for land and water?** The grass sways at 0.3 (the old v8's light breeze). The water and clouds use the weather's 3 m/s, which is 0.15. Either the weather blows harder (about 7 m/s for 0.3: bigger waves, faster clouds), or the grass calms to 0.15.
2. **Go ahead with the rewrite of the grass** (plan items 1 and 2) as the next work? It changes no look on purpose, and the zoom sweep and pixel diffs are the checks.
3. Plan item 4 changes every pattern a little (a new hash means new random numbers). Accept that once, or keep today's patterns?

## Claims tested

- **"Zoom computes nothing": false today.** The blade table and the ground cache are keyed by the field of view. True again after plan item 1, for the blades.
- **"CPU and GPU bodies must agree bit for bit": no longer needed.** Nothing drawn reads a CPU body.
- **"The volume is a stand-in only far away": false.** It shows between blades everywhere, but under them it is only about 5% of a patch. That is why darkening it barely changed the near look.
- **"A hand-off is fixed by measuring one distance": false.** The colour drifted with zoom, not with distance. The zoom sweep is the check that found it, and it should run on every change to the meadow.
