# Terrain: footprint-aware detail, and the near ground

Orin, 2026-12-10. A design for the wave after the audit's batches. Brief: `meta/spatial-detail-notes.md`. Read: main at 70434a1 (`src/phylomorph/terrain/`); the audit's batch 5 is moving internal names, so this file names files and roles, and quotes lines only as evidence of today. Nothing but this file was written; the built page was used as it stood (its stamp equals the last source commit).

**Architecture verdict (for detail):** DRIFTING. Storage is progressive by construction. Algorithm and representation are decided effect by effect, in five places, each with its own rule.
**Language verdict (for detail):** ACCRETING. A kernel exists (levels, the noise cut, the foam's average), and each later effect chose its own policy beside it.

**The core idea.** Every sample is made with one number, its `footprint` (metres), and every op writes its features one `octave` (one size) at a time; one function, `resolved(size, footprint)`, then decides for every octave how much of it is shape, baked light, fragment normal or `relief`, and the shares always sum to one. The near ground is the same rule run further in: levels finer than today's finest, each adding only the octaves the level above could not show, and the fragment adding the last one or two.

---

## 1. Today, measured

### How the numbers were taken, and what they are not

`npm run shot -- terrain/index.html --phone --js …`, headless Chrome on this Mac (ANGLE Metal, Apple M2 Max). `--phone` gives a phone's viewport, touch and tier (390x844, tier 1, canvas 473x990, 0.47 megapixels); it does not give a phone's GPU. So: ratios and counts below are data; milliseconds are an M2 Max's. **No number in this project has yet come from a phone** (the notes say so of themselves; the audit's "phone" column is the same emulation). Stage 0 fixes that. Timer noise on this machine is about ±0.5 ms, which is larger than the land's whole cost at phone size, so the fragment costs were taken at 11 megapixels (4182x2622) to lift them over the noise.

| what (default land) | measured |
|---|---|
| GPU memory, phone: total | 42 MB (levels 19.8, shade 14.3, canvas 3.6, mesh 3.5, sky 0.9) |
| triangles | 260,064, drawn twice a frame (land, then the same rings as water) |
| whole frame, phone canvas, day | 1.0-1.1 ms looking at land, 0.6 ms looking at sky only |
| land fragments filling 11 MP | about 0.6 ms, so about 0.06 ms per megapixel |
| the near ground filling the phone canvas | about 0.03 ms on the M2 Max |
| world build: survey with compile / ten levels | 82-117 ms / 108-118 ms |
| shade relight (all ten levels) | 4-9 ms, at most 5 a second while time runs |

**What the near ground costs per frame today: almost nothing.** A land fragment is one or two shade taps, three ambient fetches, one cube fetch for haze, two `pow` and two `exp` (`land.frag.glsl:11-36`). There is no procedural work in it. It is the cheapest lit pixel on the page, and the albedo is the constant `vec3(0.14)` (`:28`). The fragment budget near the eye is unspent. On a phone GPU 5 to 40 times slower than this one, the near ground filling the screen is an estimated 0.15 to 1.2 ms; unmeasured.

Where the level bake goes (ms, two runs each, land edited through the address):

| land | ten levels |
|---|---|
| default (scatter, blur 12 m, curve, gullies x6, round 9 m, ring, hill) | 108-118 |
| gullies with 1 octave instead of 6 | 96-103 |
| no gullies | 72-87 |
| no round | 72-76 |
| no blur, gullies or round | 30-32 |
| scatter alone | 18 |

### The three kinds of progressive detail

**Storage (less kept): present, and good.**
- Ten nested levels, `levels.ts:10-21`. Texels: 0.98, 1.95, 3.9, 7.8, 31, 62.5, 125, 500, 1000, 2344 m. 81% of all texels are in the four 1024-squared levels (the nearest 4 km).
- Shade per level, mipped, lod from the pixel (`land.frag.glsl:12`); on touch levels 1-3 at half resolution (`shade.ts:39-40`).
- Missing: nothing finer than 0.98 m. No material is stored at all.

**Representation (fewer elements drawn): partly.**
- The mesh widens with distance: cells 1.64% of distance out to 3 km, then 3.3%, 6.5%, 13% (`mesh.ts:20-21,44-61`).
- The mesh reads a level no finer than its cell (`land.vert.glsl:36-47`).
- Foam goes from flecks to an averaged coverage by the projected pixel (`water.frag.glsl:92-93`). This is the one place the whole contract already exists: a footprint decides, and the unresolved part becomes an aggregate instead of vanishing. It is the model for the rest.
- Missing: the first 61 m are rings 1 m apart with 384 segments round (`land.vert.glsl:15`): 46,848 triangles, 18% of the mesh, as thin as 1 m by 1.6 cm, reading 1 m data. The cell cannot go below 1 m (`fp = max(1.0, …)`, `:17`).
- Missing: seen from standing height over flat ground, every ring beyond about 32 m is thinner than a pixel in the view direction (ring 1.64% of r, seen at H/r, against 0.94 mrad a pixel). The cell follows distance, not the eye's height over the land. Whether that costs anything on a phone is unmeasured (this GPU cannot show it).
- Missing: one phenomenon has one representation. An op can yield a height and nothing else.

**Algorithm (less computed): one op of twenty-one.**
- `noise` leaves out octaves finer than two texels (`noise.glsl:46-49`). The work is really saved. But the cut is a hard `break`, and what is left out is gone: no aggregate.
- `gullies` runs every octave at every level (`land.ts:91-92`); it uses the texel only for the slope step (`:83`). **The notes' claim is right, and worth about 3% of the bake.** Octaves 2 to 6 cost about 12 ms of 110; a cut would remove about a quarter of that (the four near levels resolve 4 to 6 of the 6 octaves, and hold 81% of the texels). The larger cost in gullies is that it evaluates the land so far five times (`:84-85`), and that land ends in a vertical blur of 49 taps fused into the same pass.
- `blur`, `round` and their kin do not get cheaper or drop out when their radius is below the texel; they clamp upward instead. A 12 m blur becomes a half-texel blur (`land.ts:123`): at level 9 that is a sigma of 1.2 km. A 9 m rolling ball becomes one texel (`:130`) and loops 625 times for five useful taps. These are identities bought at full price, on 19% of the texels.
- `regions` has three fixed octaves, unaware (`land.ts:341`). `cells` has one scale. `scatter` evaluates every copy within reach at every level (`land.ts:268-277`), whatever its size against the texel.
- Water: chop is skipped by a branch past 96 m (`water.frag.glsl:53-55`). The three swells and the two fleck noises are computed everywhere and multiplied by zero in the distance (`:48-51`, `:85-93`). The notes are right.
- Shade: normal and cavity do not depend on the sun, and are recomputed with the shadow on every relight (`shade.ts:27-35`); 13 of 53 taps.

**The finding the notes do not have.** The far field is already cheap in every sense that matters: the far six levels are 19% of the bake, and the frame's land is under a tenth of a millisecond here. Making existing ops footprint-aware saves a few percent of a 110 ms build. The contract earns its place on the other side: it is what lets detail be added near the eye without each new op inventing a policy.

### The four footprints, as the code has them

One meaning under seven names:

| footprint | where | name today | value |
|---|---|---|---|
| generation | level bake | `uTexel`, and `uPix` (half of it), both sent (`levels.ts:182-183`); `perPx` in noise; `e` in gullies | 0.98 m to 2344 m |
| geometry | mesh vertex | `fp`, from `uFpk` (`land.vert.glsl:5,17`) | max(1 m, 1.64% of r) |
| texture | shade lookup | `EXT[k] / SRES[k]` (`land.frag.glsl:12`) | the level's texel (doubled on touch, levels 1-3) |
| screen | fragment | `fw = length(fwidth(vXZ))` (`land.frag.glsl:16`); `fpx` and `uPxAng` in water | 0.94 mrad x slant, stretched along the view |

And two effects that use distance where a footprint was meant: the swell and chop fades (`water.frag.glsl:48,53`, in units of a 1.6 m eye). They were tuned for a standing eye, where they agree with the pixel. From the hill of the ocean preset (41 m over the sea) the nearest water is past 150 m, so chop is never drawn, though a pixel there is 0.2 by 0.9 m and 3-7 m waves resolve easily. A fixed distance is wrong as soon as the eye's height changes.

### The near field: what is under the feet

Phone, fov 50 degrees over 990 pixels (0.94 mrad a pixel), eye 1.7 m over flat ground:

| ground distance | a pixel is (across x along the view) | mesh cell (radial x arc) | height texel | texel in pixels, across |
|---|---|---|---|---|
| 1.3 m | 2 mm x 2.5 mm | 1 m x 2 cm | 0.98 m | 490 |
| 2 m | 2.5 mm x 4 mm | 1 m x 3 cm | 0.98 m | 390 |
| 5 m | 5 mm x 1.5 cm | 1 m x 8 cm | 0.98 m | 196 |
| 10 m | 1 cm x 6 cm | 1 m x 16 cm | 0.98 m | 103 |
| 30 m | 3 cm x 50 cm | 1 m x 49 cm | 0.98 m | 35 |
| 61 m | 6 cm x 2 m | 1 m x 1 m | 0.98 m | 17 |
| 119 m | 11 cm x 8 m | 2 m x 2 m | 0.98 m (mesh: 1.95 m from here) | 9 |
| 450 m | 42 cm x 112 m | 7 m x 7 m | 0.98 m (edge of level 0) | 2.3 |
| 1 km | 0.94 m x 550 m | 16 m x 16 m | 3.9 m | 4 |

- Within 2 m, one height texel is wider than the phone's screen.
- Picture: `__go('peak')`, pitch -28, phone. The lower half of the screen is ground from 1.3 to 3.2 m away: about half a dozen height samples, one grey, no feature. The notes' section 6 is confirmed.
- The texel meets the pixel only at about 1 km. From the feet to there, the stored land is magnified 2 to 490 times.
- A 10 cm feature resolves (two pixels) out to about 50 m across the view and 10 m along it; a 1 m feature to 500 m and 30 m.

The lump has three causes, not one:
1. **Sampling.** Nothing is stored below 0.98 m, in height, normal or mesh.
2. **Content.** The default land makes nothing smaller than 4.4 m (the hill's noise: 70 m, 5 octaves; gullies: 150 m, 6 octaves, 4.7 m). The language's own limits stop near there (`language.ts`: noise scale from 15 m, cells from 25 m, gullies from 30 m). Even the 1 m texels have nothing to hold.
3. **Material.** One albedo, no roughness, no colour (`land.frag.glsl:28`).

One more, from the code and not yet shown in a picture: a level's shadow march stops at the level's own edge and reads "lit" beyond it (`shade.ts:21`). Level 0 cannot receive a shadow cast from more than 500 m away. Finer levels would make this plain; stage 2 has to fix it.

---

## 2. The language

### Kinds and forms today (holes marked)

| kind | name | parameterize | pass | combine |
|---|---|---|---|---|
| footprint | seven names | set by the caller | **hole**: reaches noise only; gullies gets it and ignores it | **hole**: nothing relates cell, texel and pixel |
| the sizes an op makes | **hole**: implicit in `scale` and `octaves` | by the step's values | **hole**: the compiler cannot ask | **hole** |
| level | a row of `LEVELS` | ext, res | to mesh, shade, sample | nested, blended at 0.3-0.45 of the extent; **hole**: cannot go finer (index-keyed rules, 12 of 16 guaranteed texture units used) |
| representation | height; normal, shadow, cavity; averaged foam | - | **hole**: an op yields height only | **hole**: no rule joins two of them |
| aggregate | foam coverage | - | **hole** | **hole** |
| material | **hole** (a constant) | **hole** | **hole** | **hole** |

### The kernel: three words and one function

| word | meaning (one) | where it lives | why this word |
|---|---|---|---|
| **footprint** | the width, in metres, of the sample being made | one uniform or local of that name in every program: the level bake gives its texel, the mesh its cell, the fragment its pixel | the code's own word already (`land.vert.glsl:5,10`); the ordinary word in texture filtering. Replaces `uTexel`, `uPix`, `perPx`, `fp`, `fw`, `fpx` |
| **scales** | the feature sizes a step makes, `[finest, coarsest]` in metres, worked out from its values | the op table (`language.ts`), beside `params` | `scale` already names "the size of the first feature, m" on noise, cells and gullies; a range of them is the existing `Range` kind |
| **octave** | one size of an op's features, as a pure function of place: `(xz, size) -> height and slope` | the op's GLSL; the op table says whether the op is written this way | already the page's word (`octaves` on noise and gullies) and the industry's |
| **resolved(size, footprint)** | the share (0 to 1) of a feature of that size that a sample that wide shows | one GLSL function, and its TypeScript twin for the compiler | the notes' own word ("unresolved", "resolvable"), and the ordinary one. Batch 5.4 renames the three functions called `resolve`; after it this word has this one job |

And one material axis, for what `resolved` leaves out:

| word | meaning | why |
|---|---|---|
| **relief** | the bumps a sample did not resolve, as their slope variance | the ink core's material already has it: "small bumps that light reads but the outline does not show" (`src/ink/material.ts`). Same meaning, so the same word; "every property works on every kind of thing". The industry says roughness; in this project that would be a second word for one meaning |
| **colour** | the mean colour of what a sample covers | the ink core's word (not albedo). Stage 5; its source is Shawn's decision |

Not added, on purpose: a representation enum, a "LOD" or "variant" on ops, a per-op distance, a "near field" kind, a second land for the foreground. Not reused: "detail" (an op), "band" (the mesh's rings).

### The five answers

1. **How an op declares the scales it makes.** `scales` in the op table: noise and gullies `[scale / 2^(octaves-1), scale]`; cells `[scale, scale]`; cone and island `[radius, radius]`; blur, sharpen, round, detail, mask, replace declare the size below which they remove (`radius`, `cutoff`, 50 m, 30 m); curve, terraces, multiply, carve, blend, union, warp make none of their own.
2. **How it receives its footprint.** As `footprint`, the same name wherever the op's text runs. An op never asks whether it is in a bake, a vertex or a fragment, and never sees a distance.
3. **How unresolved detail becomes aggregate.** Each octave is added as `amp * resolved(size, footprint)`; the rest of it goes to relief: `relief += (1 - resolved) * (k * amp / size)^2`. When `resolved` reaches 0 the loop stops (the algorithmic saving) and the octaves not run are added to relief in closed form, a few multiply-adds. Nothing vanishes: a far gullied slope keeps its roughness as shading. Colour, when it exists, aggregates as a mean weighted by coverage. Filters that remove sizes below a radius zero the relief below it; pointwise shaping passes relief through unchanged (an approximation, stated here, not hidden).
4. **How one phenomenon gets several representations with one seed.** It does not get several definitions. An op written as an `octave` is one function with one uniform block (its values and seed, as the compiler instances it today). The compiler owns the sum over sizes, so it can run that sum with any pair of footprints: in a level, and again in the land's fragment program, from the same text and the same uniforms. Same lattice, same hash, same seed: coherence is by construction, not by matching two implementations.
5. **Where the representation is chosen.** In one place: the compiler, by differences of `resolved` over the three footprints the page already has. For a feature of size s where the mesh cell is C, the level's texel T and the pixel P:

| share | becomes | drawn by |
|---|---|---|
| `resolved(s, C)` | shape: silhouette and occlusion | the mesh, reading the level |
| `resolved(s, T) - resolved(s, C)` | baked light: normal, shadow, cavity | the level's shade |
| `resolved(s, P) - resolved(s, T)` | a normal computed in the fragment | the op's octave, run in the land's fragment, at most N octaves |
| `1 - resolved(s, P)` | relief (and mean colour) | the material, in the shading |

The four shares sum to 1 for any cut function, so a level's edge, a dropped tier or a zoom moves detail between rows and never makes it pop or count twice.

### Two kinds of op, said honestly

- **An op written as an octave** (noise without damping or peaks, cells, the new rock) gets every row of that table.
- **An op that owns its loop** (gullies, whose each octave follows the slope left by the ones before; noise with damping or peaks) gets the first two rows and relief. Running its fine octaves alone is not possible: they depend on the coarse ones. This is the territory, not a gap in the words.

### The detail tail: how fine levels stay affordable

`land(xz, footprint)` is one definition at every footprint. Evaluating all of it for a fine level is correct and unaffordable: the default land's filters look 78 m aside, which at a 6 cm texel is a margin of 1,300 texels round a 512 level, 37 times the level's own work. (Today that margin would be cut silently by `min(…, r >> 2)`, `levels.ts:155`.)

So the compiler finds the land's **tail**: its last steps that are octave ops merged by sum, alone or under a smooth mask (the hill's `noise` times `island` under `union sum` is one). Levels 0 and coarser bake the whole land, as today. A level finer than level 0, and the fragment, compute only: the level above, plus the tail's octaves that the level above did not resolve and this footprint does. Fine levels and the fragment are the same construct with different footprints.

An octave step that is not in the tail (something nonlinear or with reach follows it) is cut at level 0's texel and the rest is relief. The compiler says so once, in Messages: "noise (step 2) makes sizes down to 0.4 m, but curve follows it: below 2 m it shows as relief". A step means the same function wherever it stands; only the footprints it can be given differ, and the note says which.

### Applied to the existing ops

| op | scales | written as | what changes |
|---|---|---|---|
| noise | `[scale / 2^(octaves-1), scale]` | octave (loop-owning when damping or peaks is set) | the cut at `noise.glsl:49` becomes `resolved`; left-out octaves add relief; in the tail, octaves below 2 m appear in fine levels |
| cells | `[scale, scale]` | octave | gains `octaves` and `gain` from the compiler's sum, as noise has them (a hole in today's table: two of three seeded sources have octaves) |
| gullies | `[scale / 2^(octaves-1), scale]` | owns its loop | the loop stops at the first unresolved octave; the rest is relief. About 3% of the bake; done for the contract, not the time |
| cone, island, flat | `[radius, radius]` | pointwise | none |
| scatter | its copy's | - | a copy smaller than half the footprint adds its mean height, and its relief, instead of being evaluated. No copy today is that small; the rule is for scattered rocks |
| blur, sharpen, round, detail, mask, replace | removes below its radius | neighbourhood (reach) | zeroes relief below the radius. Where the radius is under half the footprint it is the identity; today it clamps upward (`land.ts:123,130`). Leave the clamp until a picture diff of the far land is in hand; the saving is on 19% of the texels |
| curve, terraces, multiply, carve, blend, union, warp, regions | none | pointwise | pass relief through. `regions`' three fixed octaves (`land.ts:341`) take the cut |
| water: swell, chop, flecks | their wavelengths (4 to 96 m, 3 to 7 m) | - | `resolved(wavelength, footprint)` replaces the two distance fades; a branch skips a wave whose share is 0. Chop appears on the sea seen from the hill |

### A new op, end to end: rock, 10 cm to 1 m

The step, in a land's tail:
`{ op: 'rock', seed: 3, scale: 1, octaves: 4, gain: 0.55, height: 0.3 }` under the existing `mask` or `multiply` (rock where the land is steep).

- **Op table:** group `source`; `scales = [scale / 2^(octaves-1), scale]` = `[0.125, 1]` m; written as an octave. No new group, form or merge.
- **Its octave:** blocks. One feature point per cell in a 3 by 3 neighbourhood; each block has its own height and its own tilt (a facet); a crack where the two nearest points are equally near. Returns height and slope.
- **Level 0 and coarser (texel 0.98 m and up):** no octave resolves. All four go to relief. A rocky mountain 3 km away shades rough.
- **Fine levels (texels 0.49, 0.24, 0.12, 0.06 m):** the 1 m blocks enter at the first, 0.5 m at the second, 0.25 m at the third, 0.125 m at the fourth. They are heights, so the level's shade gives them normals, cast shadows and cavity like any land.
- **Mesh (cell 3.3% of distance, stage 2):** 1 m blocks have a silhouette within about 15 m, 25 cm blocks within about 4 m.
- **Fragment:** within about 14 m every one of the four octaves is already baked, and the fragment adds none. Farther out it adds the octaves between the level's texel and the pixel, at most two. Raise `octaves` to 6 and the 6 and 3 cm blocks exist only as fragment normals near the feet, and as relief elsewhere.
- **Costs:** bake, four levels of 0.26 M texels, four octaves of nine hashes: a few percent of today's build. Memory: none of its own. Frame: one rock octave in the fragment measured 0.07 ms per megapixel here, 1.3 times the whole of today's land fragment (a gradient-noise octave: 0.04). Phone, ground filling the screen, estimated 0.2 to 1.5 ms an octave; unmeasured.

---

## 3. Fine foreground detail: the options

A fact that decides much of this: **the eye turns and zooms but does not move, so there is no motion parallax.** Geometry near the eye buys silhouette and occlusion only. Everything else it would show, a correct baked normal and shadow show as well.

| option | fragment | vertex | memory | bake | what it can show |
|---|---|---|---|---|---|
| A. More nested levels (512 squared, each half the extent) | none: the same taps as today | none | 2.3 MB a level (height 1.0, shade 1.3) | with the tail rule a few % a level; without it up to 37x | relief, normals, cast shadow and cavity down to the texel: 6 cm with four levels, 1.5 cm with six. One texture unit a level unless levels of a size share an array |
| B. A near-field domain with its own generation | as A | as A | as A | as A | the same as A, plus a second pipeline, a second vocabulary and a seam where it meets level 0 |
| C. Procedural octaves in the fragment, by the pixel's footprint | 0.04-0.07 ms per megapixel per octave here; phone est. 0.2-1.5 ms per octave with the ground filling the screen | none | none | none | normals down to the pixel, continuous at any zoom. No shadow, no silhouette. Paid every drawn frame |
| D. Baked near-field normal and material textures | one or two more taps | none | at half resolution, RGBA8 with mips: 0.35 MB for a 512 level, 1.4 MB for a 1024 level | none extra (a second output of the land pass) | relief and colour as aggregates. The normals are A's shade already |
| E. Parallax | 8 to 32 dependent taps in a loop, worst at grazing angles, where most near ground is seen | none | a height texture bound in the fragment | none | apparent depth and inner occlusion. Its gain over a normal is motion parallax, which this page does not have |
| F. Meshes for near rocks | their own shading | about 40 k triangles | small | their own shadows, which the level shade cannot cast or receive | overhangs and silhouettes. A second kind of geometry |

**Recommended: A, with D's material, and C for the last one or two octaves.**

- Four levels below level 0, 512 squared: extents 250, 125, 62.5, 31 m, texels 0.49 to 0.06 m. Each is "the level above, plus the tail's newly resolved octaves". They are levels, not a new kind. Add two more (16 and 8 m, to 1.5 cm) only if the stage's picture asks.
- The mesh keeps one rule to the centre: cell = a fixed share of distance. An inner band of 192 segments from 0.25 m to 61 m replaces the 1 m rings: 65.7 k triangles where there are 46.8 k (+7% of the mesh), and the special case (`fi < uIL`) and the 1 m floor go.
- A level's shadow starts from the level above's shadow at that point, so a fine level is shaded by the hill it stands on.
- The fragment adds at most two octaves of the tail, where the pixel is finer than the texel. The governor takes them away tier by tier (2, 1, 0).
- Relief, one channel of a per-level material texture at half the level's resolution.

Phone cost of the combination: memory +9.3 MB for four levels, +8.3 MB for the material at half resolution over fourteen levels (42 to about 60 MB; about 48 if levels 1-3 go to 512 on touch, stage 2's decision); build a few percent longer; relight +9% of the texels a level at 512, about a third more in all; frame +7% triangles, and fragment work only where the fragment octaves run: an estimated 0.4 to 3 ms at two octaves with the ground filling the screen, none at tier 2, none while the picture is still (the page draws on demand). Every phone figure here is an estimate until stage 0.

B is A with a seam. E is rejected by the fixed eye. F waits until a picture shows that silhouettes within 5 m are what is missing.

---

## 4. Stages

Each ends published. The quick check is `npm run quick`; the full check `npm run check`; pictures by `npm run shot`.

**Stage 0. The phone's numbers. [S]**
- `__perf` reports the frame by pass (sky, land, water, relight) and the level bake, from the GPU timer the governor already holds; one line in Messages shows the same on a real phone.
- Win: the first real phone numbers, written into this file's tables. Every later stage states its cost in them.
- Check: quick; the line is present in the smoke test.
- Needs Shawn: two minutes with his phone, to read the line back.

**Stage 1. Footprint, one word. [M]**
- `footprint` replaces the seven names; `scales` in the op table; `resolved`, with today's cut (so the near land is unchanged); gullies stops at the first unresolved octave; the margin clamp reports itself.
- Water's two distance fades become `resolved(wavelength, footprint)`, with a branch.
- Win, picture: "Hill in the middle of an ocean", centre, pitch -10, phone: chop and swell on the sea, where today it is flat past 96 m. Win, ms: the level bake of the default land (expected about 3% less; measure).
- Check: full; heights at fixed points within 600 m identical (`__sample`); a picture diff of the far land reported, not gated.
- Look change: the sea from high places. Fix forward.

**Stage 2. Levels below level 0. [M]**
- Four finer levels; levels of one size share a texture array (frees units, removes the ten-way `if` chains in the shaders); rules keyed by level index become rules by texel size; the tail rule; the inner mesh band; a level's shadow starts from the level above.
- Content, by data only: the hill's noise from 5 octaves to 10 (down to 14 cm).
- Win, picture: `__go('peak')`, pitch -28, phone: the lower half of the screen shows relief with its own shadows, where today it is one grey. Cost stated from stage 0's tool: memory +9.3 MB, build and relight in ms, frame unchanged in fragments.
- Check: full; `__mem`; a picture at noon and at a low sun, each preset.
- Needs Shawn: the preset edit ("these three only" are his); and whether, on touch, levels 1-3 store heights at 512 as their shade already does (saves 9 MB now and 3 MB of material later, which pays for the new levels; softens land 0.5 to 4 km away).

**Stage 3. Rock, baked. [M]**
- The `rock` op as an octave; cells gains octaves through the same sum; rock in a preset's tail.
- Win, picture: the same view: blocks and cracks from 12 cm to 1 m within about 15 m, with silhouettes on the near crest.
- Check: full; a compile golden for the new op; pictures across the three presets, day and night.
- Needs Shawn: the word `rock` and its values (a new op: orin reviews it first), and the look.

**Stage 4. Relief and the fragment octaves. [M]**
- The material texture (relief; colour's three channels reserved); the land pass writes it as a second output; the shading reads it; the tail's octaves compiled into the land's fragment, at most two; the governor's tiers give 2, 1, 0.
- Win, picture: far gullied slopes at a low sun keep their roughness; under the feet, detail down to about 1 cm. Cost: fragment ms on the phone at each tier, from stage 0's tool, against a stated ceiling (proposed: the land may cost at most 3 ms of the 16.6).
- Check: full; a frozen-clock picture at each tier; the note when an octave step is outside the tail.
- Memory: +8.3 MB on a phone for the material; stated again, measured, before merging.
- Needs Shawn: how relief shades (a look), the ceiling, and the memory.

**Stage 5. Colour. [M]**
- The material's colour: where a step's colour comes from, its mean as the aggregate, the constant albedo gone.
- Win, picture: the default view with rock, soil and distance each their own colour.
- Needs Shawn before any building: the ink core says "nothing in the language names a colour; a palette is the scene's". Whether land steps name palette entries is a new word in a public format. Orin reviews it.

---

## 5. What not to do

- **Do not spend a stage making the far field cheaper.** It is 19% of a 110 ms build and under a tenth of a millisecond a frame. Skipping far passes per level also means more programs to compile, which is the slow part on a phone.
- **No parallax.** Its gain is motion parallax; the eye does not move. Its cost is highest at grazing angles, which is how near ground is seen.
- **No rock meshes yet.** A second geometry kind needs its own shadows in both directions. Heights in fine levels give most of it with no new kind.
- **No log-polar textures.** Blur, the rolling ball and the reach margin need one texel size across a texture; bilinear filtering and mips need a square grid. Nested squares of equal resolution are already a logarithmic allocation. Log-polar stays in the mesh.
- **No bitmap or tiling detail textures.** They repeat, they cost bandwidth, and they are a second source for what the land's own ops define.
- **No representation list on ops, and no per-effect distances.** An op that knows about geometry, normals or metres from the eye is the habit this design removes. The water's fades show how such a number goes wrong.
- **No second land for the foreground.** The tail is found, and reported in a note; a "near land" in the config would be a second-class land with its own rules.
- **Do not bake the view itself.** A fixed eye allows a panorama of normals and material, with no mesh in the frame. At a phone's pixel density that is 7 M texels a hemisphere before zoom, four times that at 2x, and Above moves the eye.
- **Do not let a fine level evaluate the whole land, and do not let its margin be cut silently.** One is 37 times the work, the other is wrong at the level's edge.
- **No governor knob per effect.** The tier's pixel ratio already changes the footprint, and every fragment octave follows it. One count (2, 1, 0) is the only addition.
- **Do not bundle colour with footprint.** It is a separate decision with a public word in it.
- **Do not read these milliseconds as a phone's.**

---

## The notes, tested

| claim | verdict |
|---|---|
| 4.1 ten levels, finest about 1 m | true: `levels.ts:10-21` |
| 4.2 mesh: 384, 192, 96, 48 segments; 3, 15, 75, 300 km; heights by transform feedback | true: `mesh.ts:17-21,132-154` |
| 4.3 noise leaves out unresolvable octaves | true: `noise.glsl:46-49`. Only this op, and what is cut vanishes |
| 4.4 normals and shadows baked at several resolutions | true: `shade.ts`. All ten relit together; the sun-free parts with them |
| 4.5 water fades by distance; some faded work still runs | true: `water.frag.glsl:48-55,85-93`. And the fades are distances where a footprint was meant |
| 4.6 draw on demand, a 15 a second drift, a governor | true: `renderer.ts:32,329-335`, `governor.ts`. The governor has no land knob |
| 5 gullies runs all octaves though it has the texel | true: `land.ts:83,91-92`. Worth about 3% of the bake |
| 6 the near ground is a featureless lump | true, with three causes: sampling, content, material |
| 8 several footprints, not identical | true, and all four are already in the code, under seven names |
| 20 near fragments can cost more than far mountains | not today: the land fragment is the cheapest pass. It becomes true the day fragment detail is added, which is why that is capped and governed |

The open questions (section 24), for this code:
- A common footprint? Yes: one number in metres, three suppliers. A parameter, not a framework.
- How ops declare scales? `scales`, from their values, in the op table.
- Representation central or per phenomenon? Central: the compiler and `resolved`.
- Are nested levels enough? The structure is; four to six more of them. Their content cannot be the whole land: the tail rule. The last one or two octaves go to the fragment.
- Log-polar for more kinds of information? No.
- Shared definitions across geometry, normal and material? Yes, for ops written as an octave: one text, one uniform block, run with different footprints.
- Coherence across representations? By construction: same lattice, hash and seed, and shares that sum to 1.
- Baking without excessive memory? 512 levels at 2.3 MB; material at half resolution; about 60 MB in all on a phone (42 today), or about 48 with levels 1-3 halved. The material is the larger part: stage 4 states it before it is built.
- Aggregating unresolved detail? Relief is the slope variance of what was left out; colour its mean.
- Fixed distances or projected size? The footprint, always. The texel at bake, `fwidth` in the fragment.
- The governor? Its pixel ratio already moves the footprint; add the fragment octave count.
- Lightweight? No assets, no new pass in the frame, one new texture per level, three words.

## Errors found on the way (policy: nothing swallowed)

| where | what | fix |
|---|---|---|
| `levels.ts:155` | the margin is cut to a quarter of the level with no report | a note naming the step and the level |
| `land.ts:123,130` | a blur or ball smaller than the texel is widened to it, silently, changing what the step means at far levels | the identity, or a note |
| `land.ts:268` | the copy loop ends at 4096 without saying | a note, as the 2000-copy cap has |
| `land.ts:57-60,225` | `num(x, default)` supplies a default; only the call at `:165` reports it | report at each use, or validate once at the config's edge (the audit's 3.4) |
| `levels.ts:117-118` | a scatter that is not found is skipped | throw: it cannot happen unless the compiler is wrong |
| `shade.ts:21` | a shadow ray that leaves the level is read as lit | start from the level above (stage 2) |
| `noise.glsl:49` | an octave left out leaves nothing behind | relief |
| `renderer.ts:168` | the survey's notes and the bake's are both kept: "scatter: capped at 2000 copies" appears twice in `__state().notes` | keep one set |

## Decisions for Shawn

1. The words: `footprint`, `scales`, `octave`, `resolved`; and `relief` over the industry's "roughness", because the ink core's material already has it.
2. Fine detail comes from the land's last steps, found by the compiler and reported in a note; not from a second land in the config.
3. Stage 2: the hill preset's octaves (5 to 10); and levels 1-3 at 512 on touch to pay for the new levels.
4. Stage 3: the op `rock`, its values and its look.
5. Stage 4: how relief shades, the ceiling for the land's frame cost on a phone (proposed 3 ms), and the memory (about 60 MB against 42 today, or about 48 with item 3).
6. Stage 5: where colour comes from, before anything is built.
7. Stage 0 needs his phone for two minutes.

## Decided (Shawn, 2026-12-10)
1. The words: footprint, scales, octave, resolved; and **relief** (the ink core's word), not roughness.
2. Fine detail comes from the land's own last steps, found by the compiler and named in a note; no second land.
3. and 5 (budget): levels 1-3 at 512 while touching (about 48 MB); the land's frame cost on a phone held under 3 ms by the governor, the fragment octaves dropped first.
7. Stage 0: Shawn runs the bench on his phone when it is live.
Decided later the same day (Shawn, 2026-12-10, "go ahead with all of these", on the designer's recommendations):
4. **Rock:** the op is `rock` (Orin reviews the word first). Look: weathered blocks (granite or gneiss): flat faces, rounded edges, cracks between, built through `cells` octaves, not more noise (noise reads as miniature mountains). Values to start: blocks about 1 m, 4 octaves to about 10 cm, about 0.3 m high. Where: the land's own slope through the existing `mask` (steep flanks and ridges, over about 30°); soil on the flats.
5. **Relief shades as sun and shadow,** not a fixed cavity darkening: it responds to the light like the bumps it stands for (dappled and darker on the lit side under a low sun, flat under overcast or a high sun). Light never changes shape; relief must not be a texture painted on.
6. **Colour comes from what the ground is, through the scene's palette.** Ops say what they make (rock makes rock; above a snowline, snow; else ground); the scene's palette maps materials to colours; air tints by distance as now. No colour words in the land language, no palette per preset. Start with three: rock, ground, snow. Orin reviews before building.
- **City glow:** the dome glow on clear city nights, scaled by the Bortle class (near invisible at the default 2), and it lights the land a little: one light model.
Order: city glow (now); rock (after Orin); relief (after rock); colour (after Orin).
- Stage 1's water part dropped (designer, 2026-12-10): fading each wave by resolved(wavelength, footprint), with the footprint along the view and two pixels per wave, makes the far water read as fan streaks (chop that is truly resolved at 100-300 m) and the swell fade early; no cost saved (draw 0.6 ms either way). The water keeps its hand-set distance fades. footprint and resolved are in (d55da09).

## Orin: rock and material words (2026-12-10)

Verdict: the direction (rock from cell octaves, colour from what the ground is, no colour words in the land) holds. Two of its claims do not: rock as an op, and "placed by the existing `mask`". Language verdict for the change as proposed: ACCRETING. With the forms below: KERNEL. It adds no op, one mode, one choice value and one step field.

### Claims tested

| claim | verdict |
|---|---|
| rock is placed by slope "through the existing `mask`" | false. `mask` (`land.ts:401`) scales this land's relief by *another land's height*. Nothing reads this land's slope except `replace` (`land.ts:432`, slope and height, with softness) and `gullies` (its own `slope`). And `replace` swaps lands, it does not add one |
| `rock` is one word for one job | no. Stage 3 also gives `cells` octaves and gain through the same sum, so `rock` would be `cells` with octaves under another name: two words for one meaning. Once material is a step's value (below), `rock` also names an op *and* a material, and `{ op: 'rock', material: 'snow' }` becomes legal nonsense |
| the land material is called `ground` | no. `ground` already has two jobs: the core palette's page ground (`material.ts:7`) and the sky's ground light (`land.frag.glsl`, `uGndCol`). Shawn's own word in decision 4 is "soil" |
| "the scene's palette maps materials to colours" | the right owner, the wrong word. In the core, a palette is the scene's day and night set (ground, ink, gold, light, lost, shade), and a colour belongs to a *Material* (`material.ts:36`, `colour`, the same by day and by night). A table from material names to Materials is the scene's `materials`. If it were called `palette`, that word would have two jobs |
| `seed` in the new values | no new word: `seed` is the terrain language's word already. The ink core's word is `number` (decided in the old design pages). That split predates this change and the change does not widen it |

### Decided forms

1. **No `rock` op. Rock is `cells` with octaves, in mode `blocks`, added on steep ground by `replace`.**
   - `cells` gains `octaves` (1 to 8, default **1**, so every v8 cells step keeps its meaning) and `gain` (label "roughness", default 0.5, 0.05 to 0.9). These are noise's words, ranges and labels, which closes the hole the op table already shows (two of three seeded sources had octaves).
   - `cells` gains the mode `blocks`: each cell is a flat face with its own height and tilt, `sharpness` rounds its edge, and a crack runs where F2-F1 is near 0. Reason: a mode value, not a `tilt` number, because tilt would mean nothing in F1 (an orthogonality hole). `blocks` is an ordinary word, and it is the look Shawn decided.
   - The ranges widen to reach rock: `scale` from 0.1 m (today 25), `height` from 0.01 m (today 1). The footprint and `resolved` make small scales safe at far levels.
   - `replace` gains `how: 'mix' | 'sum'`, default **`mix`** (today's meaning: the other land in place of this one, by the test's weight). With `sum`, the other land is added to this one, by the same weight. Reason: placement needs "add where this land is steep". `replace` already holds the one slope and height test. `how` is already the merge's word for its combine (union, scatter), `sum` is union's value, and `mix` is blend's verb ("Mix the two lands by weight"). A new filter with its own slope test would make a third copy of that test (gullies, replace, rock).
   - Rock in a land's tail:
     `{ op: 'replace', slope: 30, height: 8000, softness: 0.2, how: 'sum', with: [[{ op: 'cells', mode: 'blocks', seed: 3, scale: 1, jitter: 1, sharpness: 0.6, octaves: 4, gain: 0.55, height: 0.3, material: 'rock' }]] }`
   - The compiler: the tail rule (`land.ts:211-241`, the note at `:487`) learns that "a cells or noise octave under `replace` (sum) or `mask`" is a tail. The test's slope comes from the level above, as the shadow does.

2. **Material is a step's value, `material`, on every op, like `seed` and `off`.** It holds one word from one list, `MATERIALS = ['soil', 'rock', 'snow']`, kept in `language.ts`. It is not a colour.
   - The rule, which is all of it: an empty land is `soil`. A step with `material` makes its result that material. A merge mixes in its other land's material by the weight with which it *chooses* that land: `blend` by its weight, `regions` by its edge, `replace` by its test (with either `how`), union max/min and scatter max by the soft winner's share. Merges that add or reshape (union sum/mean, scatter sum, detail, multiply, mask, carve, warp) keep this land's material. Filters keep it.
   - Reason: the standing rule that every property works on every kind of thing. Cells mesas can be rock and a blended land can be snow, and no op owns a material. "Ops say what they make" holds as "steps say what they make".
   - Snowline: **no new word.** It is `replace` by height, in sum, of a zero-height land of snow: `{ op: 'replace', slope: 90, height: 1800, softness: 0.2, how: 'sum', with: [[{ op: 'flat', level: 0, material: 'snow' }]] }`. A `flat` at level 0 is the identity of sum. Give it `level: 0.5` and the snow has a thickness. Step order is paint order: snow written after rock covers the rock above the line, and rock written after snow keeps steep faces bare.
   - Wrong input is the user's mistake: a word not in the list is noted at the step ("material 'granite' is not one of soil, rock, snow: used soil"). The checker types the scene's table as `Record<Material, ...>`, so the list and the table cannot drift apart.

3. **The scene owns `materials`:** material name -> the core's `Material` (its `colour` now; `relief` or `sheen` later, words the core already has). Air tints by distance, as it does now. There is no palette per preset. `soil` starts at today's albedo (0.14 grey), so the default picture does not change until the colours are set.

4. **Aggregation uses the same words.** The material texture stores *coverage*, never colour: R relief, G rock, B snow (soil = 1 - G - B), A spare. Mips average coverage, which is "colour, its mean by coverage" with no colour baked in. The fragment shades Σ coverage × the scene's colour, so a change of colours needs no rebake, and light and air never change shape. Relief stays one channel, the slope variance of the left-out octaves, whatever the material. Limit, stated because it is the hardware's and not the language's: RGBA8 holds a fourth material in A. A fifth needs a second texture.

5. **No migration and no v9.** Every addition has a default that keeps today's meaning: cells `octaves: 1`, replace `how: 'mix'`, no `material` = soil. A v8 document means what it meant. The reader must accept `material` as a step field beside `seed`, `off` and `with`, and check its word.

### Findings on the way

- `cells` declares `branching` (`language.ts`, its fifth param), but `cells.glsl` never reads `uV[4]`: the control does nothing. Delete it (and migrate by dropping it, with a note) or make it act.
- `blend`, `regions` and `replace` are one combine (mix) with three sources of weight (a number, a noise edge, a slope and height test). `union` sum is the same combine without a weight. The kernel would be one merge: a combine (`mix`, `sum`, `max`, `min`) × a weight (a number, regions, a test). Do not do it now. It is recorded so the next merge word is measured against it. Cost: three ops into one, migrated in v9.
- `design.html` lists "snow on a hill" as a *pattern* (a property varying across a surface). The terrain's coverage is that pattern for the land. If the core and the land meet, coverage maps onto a pattern term, and the two sit side by side as forms.

### Questions for Shawn

1. Rock has no op of its own: `cells` (mode `blocks`, with octaves) added by `replace` on slopes. `rock` stays a word, as a material. Agree?
2. `soil`, not `ground`, for bare earth, because `ground` is already the palette's page ground and the sky's ground light.
3. The scene's table is called `materials` (name -> Material), not `palette`, because the core's palette is the day and night set. Agree, or should the core's palette grow land materials?
4. Snow: in which presets, and at what height? The mountains top out near 400 m, so a snowline there is a look, not a climate.

### Decided on Orin's questions (Shawn, 2026-12-10)
1. No `rock` op: rock is `cells` (mode `blocks`, with `octaves` and `gain`) added on steep ground by `replace` with `how: 'sum'`; `rock` is a material.
2. Bare earth is `soil`.
3. The scene's table is `materials` (name -> Material); `palette` keeps its one meaning.
4. Snow: only the mountain ring of the default preset, on its highest fifth; the ocean and plain presets stay bare.

### Found at stage 3 (designer, 2026-12-10): an octave with edges does not obey "resolved at two footprints"
The rock's blocks read as soft lumps even at 6 cm texels. The shape is right (a plane per cell, a step at the border); the levels smear it. An octave of 1.5 m blocks counts as resolved at the 0.49 m level, is baked there about three texels across, and the finer levels interpolate it and add only the octaves finer still. The two-footprint rule holds for band-limited noise; blocks have edges and grooves far finer than the cell. Fix (after stage 4, in the tail): a fine level adds, for an octave with edges, the exact function minus what the level above's interpolation gives (the coarse value at the four coarse texel centres, bilinear in the shader), so each level carries the edges it can show. The plane-per-cell shape is parked on branch worktree-agent-a166e60d6016666ff (4b96b28).
- **Known defect, parked (designer, 2026-12-10, after six rounds):** at the feet on rock, diagonal grooves read faintly dashed. Not the mesh (vertex reads at its footprint already; 16x coarser changes nothing). The fine level's own baked normals carry a sawtooth of about 4 fine texels (0.24 m, the texel two levels up): the "exact minus the level above's Catmull-Rom" correction does not cancel through the chain of levels. Next method: a CPU reference of the level chain for one blocks octave (bake the four fine levels in node, compare each against the exact function), not more picture rounds.

## Grass (2026-12-10, first version; Shawn: "I want to see grass", choices left to the designer)

How it works:
- **Word:** `material: 'grass'`, a fourth value beside soil, rock and snow. No new op. The meadow preset writes one `replace` step that covers everything in grass. Its rock step also covers ground above +400 m and slopes over 30°, so grass stays on the meadow and hills.
- **Storage:** grass coverage is the material array's A channel. The temporary texture was full, so snow and grass share one float, 12 bits each.
- **Far:** the land shader colours grass ground as two greens and a straw tint, in patches of about 30 m and 90 m, darker in hollows. A fine grain averages out with distance.
- **Near:** instanced blades (grass.ts, grass.vert.glsl, grass.frag.glsl), five per tuft, on a grid of cells around the eye. Each blade tapers and leans, bends with a moving wind noise field, shades from base to tip, and is lit by the Frame's sun and sky. Height and count run down to zero toward the range's edge, by geometry, not alpha. The far colour is tuned to what the blades add up to.
- **Governor:** the `grass` knob sets cells a side by tier: 224, 192, 160, 112, then 0 (no blades).
- **Source:** the blade design of SimonDev's Quick_Grass (MIT), rewritten for raw WebGL2, not copied. Credited in About → Licence and LICENSES.md. spacejack/terra has no licence, so it was not used.

Trade-offs and choices:
- About 2.2 ms per frame on desktop at the top tier (meadow, looking down). Not yet measured on a phone; the knob drops blades first.
- The blade range is fixed at about 18 m. A wider range would thin the grass at the same cost.
- Blades are flat-shaded. They don't receive the land's shadow, cloud shadows or the earth's curve, and they don't get wet in rain.
- Grass is limited by a rock step, not a grass rule of its own: a separate step hit the land's limit of 16 passes.
- Orin has not yet reviewed `grass` as a material word. It uses the existing form, so the risk is low.

Next: a faint band is still visible where the blades end; denser grass at the feet; patches that read at 1 km; flowers and weeds as further materials (see scatter-dossier-2026-12-10.yaml).
