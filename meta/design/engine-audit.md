# Landfall audit: the language, the seam and the engine (2026-12-13)

Shawn asked, end of 2026-12-13: stop building, step back, and audit what was built against Form Language 0.2 and against one goal. That goal is a single dependency-driven, precompiled, very efficient level-of-detail engine for everything. Detail is set by distance from the fixed eye, in every direction and down to the maximum zoom. The farthest things may be a flat or slowly shifting colour. Each frequency band is evaluated only within the radius where it shows. Water is one field. "Sky works very different than land, land very different from water, river water different from ocean water. None of that's OK."

Two Orin reviewers audited it read-only: half A took the language and the seam, half B the engine. I re-checked their main claims in the code; every finding below is verified unless marked otherwise. This project keeps no violations ledger, so nothing was added to one.

## Verdicts

| Area | Verdict | In one line |
|---|---|---|
| The language (landfall/form/, v8.form) | **KERNEL** | Form, Space, Value and Fn are a real core, with local holes |
| The seam (compile.ts → Terrain `Land` steps) | **PHP** | No compiled world. A hand-written recipe for V8 that finds forms by their path names |
| The engine (terrain/ + landfall/water/) | **ACCRETING** | The core exists for land relief (octave bands, `resolved(size, footprint)`, leftover detail as roughness); everything else sits beside it |
| Vocabulary | **ACCRETING** | `level` does two jobs; footprint is computed six ways; course has three spellings |

**Shawn's goal, tested as a claim.** The spec already asks for it, in its own words. It says: three representations (document, compiled world, matter); one query, `evaluate(region, footprint, information)`; log-polar storage about the fixed eye; and "the same grass form exists all the way to the horizon". It also says two things that sharpen the goal:

- "Semantic unification is not computational uniformity" (handoff l.140), and "no mandated universal LOD algorithm" (l.812). The unity is **one contract and one footprint law, with a native kernel per phenomenon behind it**, not one algorithm for land, water and sky.
- An anti-goal (l.91): "A physically accurate universal landscape, ecological, erosion or **fluid simulation**." Today's horizon-wide shallow-water simulation (8990307) goes against it, and so does Shawn's own message ("a hyper simple water simulation … painting on texture"). Today's stage B was the wrong turn, and it was mine.

## The four habits, as they appear here

- **One word, several jobs.** `level` is both a water surface's height (`seaLevel`, the trench's `level`) and a clipmap tier (`LEVELS`, "the levels"). The `water` channel is a patch over that.
- **One meaning, several words.**
  - Footprint is `fwidth` (land.frag:45), `abs(fx)+abs(fy)` (water.frag:175), `uFpk*r` (land.vert:16), `ext/res` (bakes), `uPx*dist` (grass.vert:64) and `pxAngle` (sky).
  - Leftover detail is "relief" on land and "lost" or `simLost` on water.
  - Detail scale is `footprint`, `reach` (grass) or `window` (water).
- **Second-class kinds.**
  - Land relief gets the band law. Water gets part of it (`windWaves`, the best code in the tree). Grass, rocks and the water's swell, ripples, stones and caustics get fixed distances.
  - Forms derived by the user never reach a picture (`ofKind` matches native names, compile.ts:134–140).
  - Members the checker accepts and nothing draws, with no note: woodland, `rockWakes`, `riverForm.color`, `oceanForm.color`, grass colour and tuft width, `coastalTerrain.shoreline/channel`, `curvatureRadius`.
- **Copies of one table.**
  - The sea's height lives in both `world.seaLevel` and `ocean.level` (compile.ts:115, 448).
  - The rapids and calm discs' 5 m and 8 m are copied into compile.ts:215–216, ignoring the forms' own `where`.
  - Two water engines remain (terrain/sim.ts is still the renderer's default, mesh.ts:102).

## Findings by area (ranked by what they cost Shawn)

### The seam (half A)

1. **Meaning comes from part names.** compile.ts finds forms by path (`world.river.course.rocky`, l.215; `world.coast`, `world.ground.alpine`, `world.river.course`, …). A rock's shape number is `pathNumber(path)` (l.34, 488). Rename a part and the rapids vanish, or a rock changes shape, with no message. *Unified:* the runtime reads output values only, and identity is a stable id the document holds. *Cost:* about a day.
2. **The checker and the runtime disagree** (the list above). *Unified:* each catalog member is marked drawn or not yet; the checker warns on not yet. *Cost:* small.
3. **The sea's height is written twice.** *Unified:* the ocean's level defaults to `world.seaLevel`, or one of the two inputs goes. *Cost:* trivial.
4. **A hidden recipe.**
   - Mountain character: scatter spacing 2600, cone radius 1800–3200, the seeds.
   - Pin radii 40 and 1200, `COAST_BANK`, `MOUTH_RUNOUT`, the 500 m sea cap.

   None of these can be named or changed from the form. *Unified:* each catalog prototype owns its lowering, with its numbers as defaulted inputs. *Cost:* medium.
5. **`where` is read by its syntax.** Grass margins come from pattern-matching `inlandDistance(..) > a` (compile.ts:232–237). Write `a < inlandDistance(..)` and the margin quietly becomes 0. *Unified:* a predicate is evaluated as a field. *Cost:* medium.
6. **Arbitrary limits.** `MAX_COURSES` (language.ts:68), `MAX_ROCKS = 128` (rocks.ts:12), `uObs[8]` (water/ground.glsl:4). *Cost:* medium.

### The engine (half B)

| Phenomenon | When | Frame | What decides detail | At maximum zoom | What it can't resolve |
|---|---|---|---|---|---|
| Land relief | once per place or edit | square clipmap, 31 m–600 km, and log-polar rings | texel size, octave bands by footprint | **wrong**: fixed texels, fine only within 31 m | filtered; becomes relief roughness |
| Land material | per frame | clipmap array | mip from `fwidth` | mip floor | mips |
| Grass | per frame | world-snapped rings, 0.16 m cells | fixed metres (reach 64 m) | **wrong**: no blades at 100 m even at full zoom | thinned by rank, then canopy average |
| Rocks | per edit | instance list, cap 128 | none | fixed icosphere | **nothing** (no far form) |
| Water | sim each frame, plus shading | 512×256 log-polar, dry inside 6 m | five sources, fixed distances | partly | `windWaves` filtered; the rest cut by distance |
| Sky, clouds | per frame | dome, screen | pixel angle | fine (angular) | partly |
| Sun, moon, stars | per frame | angle | `pxAngle` | fine | star discs filtered |

1. **The stores ignore zoom** (levels.ts:13–33, mesh.ts `BANDS`, grass.ts:25–42). The spec says footprint decides detail, not distance. At 1 km a 20° view's footprint is about 0.35 m, and the texel there is about 2 m. *Unified:* wherever the store's texel is not resolved, the fragment adds the land's compiled bands procedurally. The fine-level program, land.ts ~851–921, already does this, but for near levels only. Grass reach becomes a footprint test. *Cost:* medium to large.
2. **Water cuts off at fixed distances.**
   - Swell fades 200–600 eye heights (water.frag:125; `dist` is in eye heights, a second unit).
   - Ripples only where `dist < 160` (:133).
   - Bed stones need `fpm < 0.12` and `dist < 20` (:149).
   - Caustics (:298–301).
   - The sim is dry inside 6 m (`RMIN`, water.ts:17), the patch at the eye that Orin ruled out.

   *Unified:* `resolved(size, footprint)` alone, distances in metres. *Cost:* small.
3. **Five filter curves for one share.**
   - `resolved` (resolved.glsl:3, keep it);
   - `shown` (water.frag:96);
   - `seen` (:217, :225);
   - `exp(-20(f/L)²)` (waves.glsl);
   - an absolute `fpm < 0.12`.

   *Cost:* small, with a slight change in look.
4. **Rocks have no LOD and no far form.** Past a pixel they should become relief roughness. *Cost:* medium.
5. **Measurement hole.** `npm run cost` never draws Landfall and does not say so. *Cost:* small.
6. **Governor knobs** (`grass`, `water`, `gMax`) each scale their own bands. *Unified:* one footprint bias. *Cost:* small.

Measured: build ~1 s; Landfall main.js 1.12 MB; 23 GL programs, 26 textures.

The sky is different from land, but legitimately: it is the r → ∞ case, where the footprint is an angle. Haze (`airAt`) is already the "flat far colour" Shawn describes. Behind the eye is already covered: the stores and the sim go all the way round, and per-pixel work runs only where pixels are.

### Vocabulary

| Meaning | Spec | Form | Code | Verdict |
|---|---|---|---|---|
| a water surface's height | level, meanSurface | `level`, `seaLevel` | `level`, sea, the `water` channel | **two jobs** with the clipmap's `LEVELS` (question 4) |
| a clipmap tier | level_of_detail | – | `LEVELS`, band, rings | one of the two must move |
| ordered curve | course | `course` (Space), `riverCourse` (kind), output `course` | Course | three spellings; `course.course` stutters (v8.form:106) |
| procedural variation | number | `number` | `seed` (192 uses), `pathNumber` | `number` was decided; Land still says `seed` |
| pixel size on the ground | footprint | – | footprint, `fpm`, reach, window, `uFpk*r` | **one word, `footprint`, one function** |
| detail too fine to show | – | – | relief, lost, `simLost` | one word: **roughness** (what it becomes in the shading) |
| the sea body | ocean | `oceanForm` | sea, ocean | pick one |

## The proposed kernel

Five forms. Every phenomenon is a native kernel written in them.

1. **Output.** Every fact a picture uses is a named, typed output of a form: `height`, `level`, `material`, `flow`, `population`, `colour`. The compiled world is the **dependency graph of outputs**: base relief → course → channel → ground → rocks → water → optics. It is not a tree walk by name. Each catalog prototype lowers its own outputs, with its numbers as defaulted inputs. compile.ts becomes that graph, with no per-form branches.
2. **Footprint.** One law from the fixed eye: `footprint = r · pxAngle(zoom)` on the CPU, and `footprint()` in the frame's GLSL on the GPU (`fwidth` of the world position). The sky is its angular limit. **Maximum zoom** sets the finest footprint any place can ask for: `r · pxAngle(maxZoom)`. Everything must look right down to that.
3. **Band.** A phenomenon is a sum of bands, each `{size, amplitude, eval}`, and a band adds `resolved(size, footprint) · eval`. A band is evaluated only where it is resolved. That is Shawn's harmonics rule: a wave band, a ripple band or a grass band each has the radius, at the current zoom, beyond which it is not computed at all. Bands come in three kinds:
   - procedural (noise octaves, wave trains, flow-advected texture);
   - stored (baked or simulated into a store);
   - instanced (grass, rocks, stars, which emit instances while resolved).
4. **Roughness.** What a band drops is not lost. It becomes the variance of the aggregate one band up: the land's relief roughness, the water's reflection roughness, the meadow's mean colour, the far sea's colour. The farthest things are pure aggregate: a colour that shifts slowly.
5. **Store.** A range of bands baked into an eye-centred texture (log-polar, or the clipmap), made once per place and invalidated through the output graph. The store's texel is one more band edge. Past it, the procedural tail carries on in the fragment, which is what makes maximum zoom correct.

**What each phenomenon becomes**

- **Land:** a store of the relief's coarse bands, a procedural tail at every distance, material as bands plus roughness.
- **Grass:** an instanced band, by footprint, handing over to the canopy's mean colour and roughness. No fixed reach.
- **Rocks:** an instanced band handing over to the land's relief roughness. No cap.
- **Water:** one field, `level` plus bands:
  - `level` is the rest surface: sea 0, the river's level from the ground; stage A is live and stays.
  - `flow` is a static output derived from the course and the coast, not simulated, so river current carries into the sea.
  - The bands:
    - swell and wind waves, analytic and directional, per band, filtered as `windWaves` already is;
    - flow-advected ripple texture;
    - a small simulated band only where local sources disturb the water (rapids, rocks' wakes, the river's mouth), within the radius where its wavelength is resolved;
    - foam, glints and caustics as the finest bands.

  The river's ripples reach the sea because flow and bands are fields over both. The pipe-model sim to the horizon goes.
- **Sky and clouds:** bands over angle. Haze is the aggregate. The sky's machinery stays, now named in the same words.
- **Selection overlay:** UI, outside the engine.

**Before and after, in context**

- *Language.* Before: compile.ts:215 `rapids: disc('world.river.course.rocky', 5)`. After: the `rapids` prototype's lowering reads its own `where` output, wherever the form sits and whatever its name.
- *Engine.* Before: water.frag:133 `if (rippleAmp > 0.0 && dist < 160.0)`. After: `ripple += resolved(RIPPLE_SIZE, footprint()) * rippleBand(p, flow, t)`, so a ripple band stops where it stops showing, at any zoom.
- *Water.* Before: three waters, then a horizon simulation. After: `water = level + Σ bands`. The simulation is one band, local to its sources.

## Rewrite or refactor

Refactor the engine in place; rewrite the seam.

- **The engine** already has the kernel's middle (`resolved`, octave bands, roughness) in its best parts. Spreading that to every phenomenon is a series of small, separately shippable steps.
- **The seam** is the PHP part, and small (compile.ts, 533 lines): rewrite it as the output graph.
- No library is kept for its own sake. iWave is already gone, and terrain/sim.ts goes next.

## Order of rounds (each about 45 minutes, each shippable)

1. **One footprint, one `resolved`.**
   - One `footprint()` and one filter.
   - Water's distance cuts and `RMIN` removed.
   - terrain/sim.ts and the `uSimOn` branch deleted.
   - `npm run cost` draws Landfall, desktop and phone.
2. **The seam reads values, not names.**
   - Stable ids.
   - The sea's height written once.
   - Catalog drawn and not-yet marks, so the checker warns.

   *Built (2026-12-13):* forms are found by catalog kind (`single` kinds, a second one is the `too-many` diagnostic), the rapids' and calm's discs are read from their own `where`, the river's rocks from `riverForm.wakeObstacles`; the ocean's `level` defaults to the world's `seaLevel` (`sea-level-differs` when both are written and differ); each catalog prototype and input says `drawn: false` and the checker warns `not-drawn`. **Still open: stable ids.** A rock takes its shape from its `number` input when written, otherwise from a hash of its path, so renaming or moving an unnumbered rock still reshapes it until persistent ids exist (landfall.md: ids wait).
3. **Band as the engine's one type.** Land octaves, water waves, ripples and the governor knobs through it; one word for roughness.

   *Built (2026-12-13):* `dropped(roughness, variance, share)` in resolved.glsl is the one helper beside `resolved` (a band's share is `resolved`, no second word); every octave and wave loop (noise, cells, land's compiled octaves, `windWaves`, the swells, ripples, the grid texel) adds its dropped variance through it. Roughness is the word: land's `gRelief`, `gR`, `noiseRelief`, `cellsRelief`, `RELIEF_K`, `reliefOf` and water's `lost`, `simLost` are `gRoughness`, `gRough`, `noiseRoughness`, `cellsRoughness`, `ROUGHNESS_K`, `roughnessOf`, `roughness`, `simRoughness` (land's "relief" as height scale in migrate and the language stays). The governor's `water` share is `detail`, a footprint multiplier (1 to 3.3) that the water's bands are filtered by; the wave count and pebble switch it replaced are gone (`nW` is a constant 5). **Open:** grass's `grass` knob (round 4); `surf` still lets `windWaves` overwrite the swells' roughness when the window is on (`wsim` is 0 in Landfall).
4. **Stores with a procedural tail at every distance:** maximum zoom is correct for the land. Grass reach by footprint.

   *Built (2026-12-13):* `MAX_ZOOM = 5` (config.ts: degrees across the window's shorter side, the zoom's own unit) is the view's zoom limit (was 4) and `MAX_PX_ANGLE` (5 degrees over a reference 1000 pixels) is the finest pixel the world is made for. **Land:** the compiled tail now includes a sum of a noise or cells under masks anywhere in the land (Landfall's 90 m noise is mid-list, so its tail was empty before: the fine levels added nothing); the land's fragment adds those bands at every distance (`tailAt`, mesh.ts), from the level's texel down to the footprint of a pixel at maximum zoom there, each octave weighted by `resolved(size, footprint())` (`gPix` in noise.glsl and cells.glsl) and what a pixel hides returned as roughness (`gPixRough`). The detail is a normal and a roughness, not geometry (the mesh is the store's); later steps (pins, trenches, the sea) do not mask it; a masked (replace) piece is only in the baked levels. **Grass:** `meadowShare` is a law of footprint (distance times `uPx` times the governor's `detail`) with `resolved(BLADE_REACH, f)`, no metres; rings run to 1 km and only those the view's wedge and `reach(px, detail)` need are drawn; the governor's `grass` knob is gone, a tier acts through `detail`. Deviation: per-ring blade counts still follow the share at the current zoom, so a zoom changes which blades of a cell exist (the world's positions, heights and ranks are fixed per cell and number; the pool is not).
5. **Water as level plus bands** (question 2): static `flow`, ripple bands, a local simulated band at the sources; the horizon simulation removed.
6. **Per-prototype lowering:** compile.ts becomes the output graph, and the numbers become inputs.
7. **Rocks and grass as instanced bands with aggregates;** the arbitrary caps go.

## Questions for Shawn

1. **One model, or one algorithm?** I recommend one model: one output graph, one footprint law, bands and roughness for every phenomenon, with a native kernel per phenomenon behind it (the spec's own line). Water, land and sky would share every word and rule, but not one shader.
2. **Water: level plus bands, with simulation only at local sources, replacing today's horizon simulation?** I recommend yes. It matches your "hyper simple water simulation … painting on texture" and the spec's anti-goal, and it is far cheaper. The horizon sim stays live until round 5 replaces it.
3. **What is the maximum zoom?** I recommend a 5° horizontal field of view (12× a 60° view). Every store and band would be sized so it holds down to that.
4. **`level`, two jobs: which keeps the word?** I recommend the water keeps `level`: it is the language's word and the ordinary one (sea level, water level). The clipmap's tiers become `stores`, the kernel's own word.
5. **Start with round 1 now?** I recommend yes. It is mechanical, it removes most of the visible seams in the water, and it gives us the cost numbers every later round needs.

## Decided (Shawn, 2026-12-13)

All five recommendations are accepted, with these clarifications in Shawn's words:

- **Zoom computes nothing.** "We're calculating the world out to the maximum zoom, and then zoom is just a simple thing. It's not like as you zoom more things are calculated." So the world's detail at distance r is fixed by the maximum zoom's footprint, `r · pxAngle(maxZoom)` (5° horizontal field of view), for everything in the scene and in every direction. What is baked, stored, simulated or instanced is sized by that, once per place, and is the same at every zoom. Zooming changes only which pixels sample the world. A pixel shows the world averaged over its own footprint: that is filtering (`resolved(size, footprint())`, no shimmer), not a change of detail. Procedural bands are part of the world too; the pixel's filter decides only how much of them a pixel can show.
- **Simulators per phenomenon are fine; there are few.** Unify the simulations as far as possible.
- **Unify the forms' interface as far as possible,** and what forms provide: textures, colours, motion. Not all at once.
