# Arising: grass, wind, waves and a turn (designer, 2026-12-22)

Shawn, 2026-12-22, after the persona audit (meta/reviews/2026-12-22-persona-audit.md): "I'd like to do experiment 2:
grass and wind and waves and turn. That'll be a decent start for more intensive explorations of runtime evolution."
Decided by him: **blades are drawn per pixel**, not as geometry, and **the scene is The Eye** (V8: land under the
Eye's feet, the sea in view, and the radial grid). He first chose the Headland on my word. Orin found that its Eye
stands 1.7 m above the water, 650 m from its only land, so Shawn moved the experiment to The Eye. The Eye is also the
main scene, the one the audit says has never been timed on a phone.

**Revised after orin's review (rejected as first written).** The first draft drew blades in the radial grid's cells.
That would not have worked. A cell is about 25 px tall at 1 m and half a pixel at 50 m, and it ignores zoom. A
half-metre blade needs about 26 rings searched. Near the Eye's feet, a leaning blade crosses dozens of columns. The
method below keeps blades per pixel, but finds them by stepping through the grass layer, and the footprint, not the
grid, decides what is drawn one by one.

The experiment is as much about the runtime as about grass. It answers, with numbers, the audit's doubts about
incremental cost once things move, sustained phone timings, and seams. It also asks whether the kernel needs to grow
(a loop or fold, lists), and it asks that by measuring, not by assuming.

## What it must show

1. **One wind, read by grass and sea.** A gust crosses the slope and the same gust darkens the water: one function,
   read on both sides of the shore. The Landfall wind was written twice (flows-and-media.md, "The same gusts are
   written twice"); this one is written once.
2. **Grass on the headland, from arm's length to the far slope, with no line anywhere.** It is one population of
   blades. Near blades are drawn one by one; the rest are their own mean. There is no hand-off between two
   representations.
3. **A turn from sea to land**, smooth on the desktop and on Shawn's iPhone, sustained for a minute on a warm phone.
4. **The work, counted.** For each case (still, wind only, a turn, a zoom, the hour moving), the nodes worked out per
   picture, the bytes sent to the graphics chip, the retained field rebuilt or not, and the GPU time, median and p90,
   on the desktop and the phone. These go into the design's How it runs page as the first measurement of moving work.

Out of scope: cast shadows (Arising has none yet; the audit's "moving shadow" waits for them), flowers, stones, trees,
painted brushes. Each input below is written so a painted field can plug in later.

## The wind

`wind(position, time)` is a velocity: the uniform wind of the hour, plus **gusts**, the turbulence it carries (the
2026-12-15 vocabulary: uniform, vortex, source, gusts; this experiment needs only uniform and gusts). It is an expression
of place and time, written once in the kernel's expressions, as Landfall's `wind(xz, above, footprint, out unresolved)` (its last output is the variance here)
was, and ported from it. The gusts are filtered by the footprint: what a pixel can't resolve goes to the
variance (see "One filter"). Time is an input (a node that reads nothing), so the work the wind
causes is exactly the nodes that read time.

## The waves

*(2026-12-24: gone from the kernel. The Eye's water is its own layer, water.js, and covers this sea wholly; until that has loaded the sea is plain, with the horizon's light in it. What follows is as it was built.)*

The sea's surface takes the wind. Landfall's wave bands are ported: each band is drawn as far as the footprint resolves
it, and the variance it drops goes to the water's roughness. A gust raises the bands it crosses. The water's existing
look stays, and the wind adds to it.

## The grass

A grass stand has the inputs it had in Bedrock (meta/design/bedrock-grass.md), each a number or a field over the ground:
`where` (its share of the ground), `height`, `damping` (how little it answers the wind). It stands where The
Eye's land is above the sea and not too steep. Each blade has one number, from its ground position's hash, with a sub-stream
per part (height, lean, facing, colour), as every procedural thing does.

**Blades are found by stepping through the grass layer.** Grass is a layer of a given height over the ground. For
each pixel, the ray is marched against **the ground plus the tallest blade** (not the ground alone), so a ray grazing a
crest finds the grass on the crest's silhouette and doesn't miss it for ground beyond. *(Orin)* From where it enters the
layer, it **walks the ground's hash cells front to back** and stops at the first opaque hit. The grid's job ends at
finding the land. A blade is placed by its ground position's hash (its root, height, lean and facing, one
number per blade with a sub-stream per part), so blades are fixed to the ground. They do not depend on the grid or on
where the Eye looks, and they stay put under a turn.

- **Why the walk is short.** *(Orin)* The cost grows with the stretch of layer the ray crosses, which at a narrow zoom
  can be long. But dense grass is opaque after about 0.2 m of path (about 1000 blades per m², 5 mm wide), at any
  distance and any zoom. Front to back, the walk stops there. The step cap catches only sparse grass.
- **The arithmetic.** The Eye is 1.7 m above flat ground, and the field of view is 57°. A blade 0.5 m tall at
  distance r takes up a stretch of ground about 0.5·r/1.7 m long along the ray. On screen that is about as many pixels
  as the blade is tall. A pixel showing ground 2 m away and steeply below crosses a short stretch. A pixel near the
  horizon crosses a long one, but its blades are a fraction of a pixel tall, so they are drawn as the mean. Steps
  are needed only where blades are drawn one by one, where a blade is at least a few pixels tall. That happens within
  a few tens of metres at the widest zoom, and further when zoomed in.
- **The footprint and rank decide what is explicit.** Every blade has a rank from its hash, between 0 and 1. *(Orin)*
  The explicit share is a function of the footprint: one share for each footprint. A blade is drawn one by one when
  its rank is below that share, and the rest are drawn as their mean. A blade whose rank is just below the share widens
  in from zero width, so as the footprint shrinks, new blades widen in. This is a spatial change, never a fade in time. Blades below that size are drawn as
  their mean.
- **The population is true to size.** Blades have their real height in metres and the ground has its real density,
  at every distance. Where the meadow is and how tall its grass grows come from v8.json (`meadow.where`, `height`
  [0.29, 0.81]), read from there and not restated. *(Orin)* Only the explicit share changes with the footprint.
- **The mean is the blades' own, written once** (see "One filter" below).
- **Shading** ports Landfall's blade shading. It is not approximated.
- **The wind's pose.** Each blade bends by the wind at its root, scaled by its `damping`. The mean bends by the
  filtered wind. It is one pose function.
- **The fixed Eye.** Blades are keyed to the ground, so they are stable under turns and zooms, and would stay stable
  even if the Eye moved.

## One filter: what a footprint shows

*(2026-12-24: only the waves read the variance, so `filtered` went with them. The wind keeps the mean of its gusts, written out in wind.rs.)*

The wind, the waves and the grass each have detail finer than a pixel. Each needs one answer to the same question:
what does a footprint show? It is written once, as one function in the scene library:

`filtered(f, at, footprint)` gives two values: the **mean** of `f` over the footprint around `at`, and its
**variance**, the part of the detail the footprint can't resolve. *(Orin)* It is a Rust function in the scene library:
`filtered(f: Fn(V) -> T, at: V, footprint: F) -> Filtered<T> { mean: T, variance: F }`. It takes a function, not a
built node, because a node can't be sampled anywhere else. The pair lives in Rust; the kernel's values stay F, V and
B, and the pair is never packed into a V.

- The wind's gusts: the mean is the gusts the pixel resolves; the variance is the gust energy it drops.
- The waves: each band is drawn while the footprint resolves it; a band it can't resolve adds to the variance, which
  the water's roughness reads.
- The grass: the mean is the mean of the blades' results (pose, colour, share of the ground), never one blade drawn
  with mean inputs. The variance is the flicker and sheen that the blades too small to draw would make.

Each form supplies its filter analytically: a band of noise, a blade's mean. Supersampling would multiply the
unrolled walk, so the walk is always filtered analytically. Supersampling is a test control only, used to check an
analytic filter. The words *unresolved*, *roughness of detail*, *the variance it drops* and *shimmer* are retired
in favour of **variance**. *Roughness* stays, only as the water's own property, which reads the variance.

## The step cap

The number of steps through the layer has a cap, and that cap is a limit of the graphics chip (the territory), not
of the language. Rank against footprint decides what is drawn. The cap only stops runaway cases: a ray grazing a crest,
or a pixel at the Eye's feet zoomed all the way in. **Every pixel that reaches the cap is counted**, and the count is
shown with the work counts and reported in the timings, never clipped silently. The cap is set by measurement, in one
place.

## What it asks of the runtime

The kernel's expressions have no loops or lists. The walk through the layer is a capped number of steps, each testing
the blades near that point. **First, it is unrolled:** a Rust function builds the nodes for each step, so the kernel
does not change. The unrolled graph may be hundreds of blade tests per pixel. That is exactly what is to be measured. The graph’s size, its compile time and its GPU time are then measured as the step cap grows. If the
unrolled graph is too large or too slow to compile, that measurement is the case for growing the kernel by one form
(a bounded fold), and the decision goes to Shawn with the numbers. Lists (a table of blades) stay out: the per-pixel
method doesn't need one.

## Steps (prototype mode; each one published when it passes quick)

1. **Wind and waves.** The wind function, time as an input, the sea's wave bands reading it. Count: what is worked out
   per picture when only time moves. One picture and a short clip.
2. **The far grass: the mean alone.** The stand's share and colour over the headland, moving with the averaged pose.
   It should already read as grass on the far slope.
3. **The near blades.** Explicit blades from the walk, ranked, widening in, shaded as Landfall's. Judged at
   arm's length against Landfall's foreground (Shawn loved it; memory: natural far grass).
4. **The measurements.**
   - The case table (still, wind, turn, zoom, hour) on the desktop and on Shawn's iPhone, sustained for a minute.
   - The seam check: OKLab means and contrast in narrow bands either side of where explicit blades give way to the
     mean, at each zoom.
   - The count of pixels at the step cap.
   - The graph’s size and compile time against the step cap.
   It all goes into the How it runs page, and the Status rows for grass, wind and waves are updated.

## Language check

- **Words.**
  - *wind*, *gusts* and *uniform* come from flows-and-media.md (2026-12-15) and Landfall.
  - *where*, *height* and *damping* are the grass stand's inputs from Bedrock.
  - *footprint* and *rank* are the level-of-detail words the engine already uses.
  - New: **`filtered`**, one function in the scene library, giving **mean** and **variance**. *Variance* replaces four
    words: unresolved, roughness of detail, the variance it drops, and shimmer.
  - *cap* names the graphics chip's limit on steps, and reaching it is counted.
- **Kinds.** No new kind.
  - The wind is an expression of place and time.
  - A stand is an object whose inputs are numbers or fields.
  - A blade is not a kind: it is a hash and a rank within a stand.
- **Kernel.** Unchanged. `filtered` is a library function built from existing nodes. The walk is unrolled into
  existing nodes. If it has to grow, the change is one bounded fold,
  which needs Shawn and the measurements.
- **Second paths.**
  - Closes one: Landfall's two winds become one, read by grass and sea.
  - Avoids one: near and far grass are one population, with no second representation to keep in agreement.
  - The mean-of-results rule is written once, in `filtered`, which the wind, the waves and the grass all call.
- **Holes.** Lists stay absent, deliberately. Cast shadows are absent, so grass can't yet read a shadow. That waits for
  the next experiment.

## Step 3's result, and the kernel's one new form: a bounded fold (designer, 2026-12-22)

**What step 3 measured** (b7025ee4, desktop, headless Chrome, only time moving):

| step cap | pixel nodes | all nodes | GPU ms, fov 57 (p90) / 15 / 5 | pixels at the cap, fov 57 / 15 / 5 | WGSL compile, cold |
|---|---|---|---|---|---|
| 6 | 5,015 | 8,321 | 7.8 (11.7) / 7.9 / 15.1 | 15 / 6 / 27 % | 1.1 s |
| 12 | 7,865 | 12,347 | 28.4 / 28.0 / 50.4 | 11 / 1 / 11 % | 1.9 s |
| 24 | 13,565 | 20,399 | 81 (120) / 80 / 142 | 9 / 0.2 / 6.5 % | 4.5 s |
| 48 | 24,965 | 36,503 | 257 / 255 / 461 | 2 / 0.03 / 0.2 % | (warm 0.36 s) |

The unrolled walk can't stop early, because the kernel can't nest a `when` inside another and has no loop. So every
land pixel pays for every step, even after it hit an opaque blade, and the cost grows faster than the cap. The graph and
its compile time grow with the cap as well. At cap 6, the arm's-length view is grain, not single blades. At cap 24 it
has crisp blades, at ten times the cost.

**Shawn, 2026-12-22: grow the kernel by one form, a bounded loop with an early exit.** The Eye stays live at cap 6
meanwhile.

### The form

`a.fold(limit, initial: S, step: Fn(&Arena, F, S) -> (S, B)) -> (S, B)`, where `S` is any `Values`: an F, a V, a
B, or a tuple or array of them. *(Orin)* `when` takes the same trait: `when(test, outside: S, inside: FnOnce() -> S)
-> S`. So a step can branch on any of its state, a fold's result can be another fold's state, and a step can contain a
fold. Each part:

- **`limit`**: the most times the step may run, a whole number fixed when the scene is built. It is the graphics chip's
  limit (the territory), not the language's. It is set in one place.
- **`initial`**: the state the loop starts with. It is any `Values`, so a state of one value is not a special case.
- **`step`**: a Rust closure. It is given the arena, the step's index (an F, 0 to limit − 1) and the current state, and
  it returns the next state and `done`, a B. Once `done` is true for a pixel, that pixel's loop ends and its state is
  final.
- **The result** is the final state and the final `done`. *(Orin)* `done` means the same thing inside the step and in
  the result. A loop that ran `limit` times without being done has `done` false, and that is how the step cap is
  counted, the same way for every loop. (A walk that spreads its steps over a long layer always ends by the last step,
  so it counts the spreading as its cap: grass.rs counts "spread or not done". Orin, after the build.)

Lowering. The step's nodes are built once, so the graph holds one step, whatever the limit:

```wgsl
var s0 = initial0; var s1 = initial1; …
var done = false;
for (var i = 0u; i < LIMIT; i++) {
  let index = f32(i);
  … the step's nodes …
  s0 = next0; s1 = next1; …
  if next_done { done = true; break; }
}
```

### The rules that keep it one form

- **Scopes nest.** A `when` may sit inside a fold's step, and a fold inside a `when`. Today's rule that support scopes
  can't nest goes, because the lowering becomes a tree of blocks rather than a flat list. This removes a restriction
  rather than adding a case.
- **Nothing escapes a scope except its result.** A node built inside a step can't be read after the loop. Only the
  final state can. This extends the existing check that a sample can't escape its support scope.
- **Scope and level are worked out at compile time.** *(Orin)* `push` can't know whether a fold reads a sample until
  its step has been built. So `compile` gives each node a **level** (whole-picture, loop or pixel) and its innermost
  **scope**. `guard: Option<Id>` becomes a scope that knows its parent. Only whole-picture nodes get slots.
- **Hoisting goes one scope out, never past a `when`.** *(Orin)* A node in a step that reads neither the index nor the
  state is lifted to just before the loop, inside whatever scope encloses the loop. It is never lifted out of a `when`,
  which would defeat the guard. A sample node that is the same on every step goes before the loop. It is not a slot.
- **Storage.** *(Orin)* `Node.args` holds three ids, so a fold's state values and its step's results live in a side
  table on the fold node.
- **One CPU evaluator.** *(Orin)* The processor runs every fold by the same rule: `Plan::sample`/`at` in scalar.rs,
  for folds that read samples (probes), and `update`, for whole-picture folds. In `update`, a fold is one unit. Its
  inputs are its initial values and the outside values its step reads. Cargo tests check both kinds of fold against the
  chip.
- **Steps taken** is not built in. *(Orin)* A counter in the walk's own state gives it, and the page can show it per
  pixel as the walk's real cost.

### What the walk becomes

The grass walk is one fold. Its state is the colour so far, the coverage so far and the distance along the ray. Its
step tests the blades in the four nearest cells, and `done` is "coverage is opaque" or "past the ground". With the
graph holding one step, the cap can rise to what the slowest view needs, and a pixel pays only for the steps it takes.
Dense grass becomes opaque in a few steps, so arm's length should cost about what cap 6 costs now, with cap 24's look.
That is the prediction this form is built to test.

### Language check (the fold)

- **Words.**
  - *fold* is the ordinary word for a loop that carries an accumulator (Rust's `Iterator::fold`, Scheme's fold), and it
    is what the design already proposed to Shawn.
  - *limit* and *done* each have one job. *cap* stays as the name of the grass walk's limit in prose, and `capped` in
    the code becomes `!done`.
  - *Values* names the one trait that `when` and `fold` share. *level* and *scope* are the compiler's own words.
- **Kinds.** No new value kind: the state is a tuple of the existing F, V and B, held in Rust. A fold is not a value.
  It is a form that builds nodes, as `when` is.
- **Kernel.** It grows by one Op family: fold, its index, its state reads and its final values, decided by Shawn. Every
  other loop the scene library needs (the wave bands, the gust octaves) can use it later. They stay unrolled until a
  measurement says otherwise.
- **Second paths.** The step cap's count becomes the final `done`, the same for every loop. `when` and `fold` take the
  same `Values`. The flat lowering and the tree
  lowering become one tree lowering.
- **Holes.** Closes "scopes cannot nest". Lists stay absent: a fold over an index range needs no list.

### The fold, measured (e90fc2a8, desktop headless, only time moving)

| | pixel nodes | all nodes | GPU ms fov 57 (p90) / 15 / 5 | pixels at the cap 57 / 15 / 5 | compile, cold |
|---|---|---|---|---|---|
| unrolled, cap 24 | 13,565 | 20,399 | 81 (120) / 80 / 142 | 9 / 0.2 / 6.5 % | 4.5 s |
| fold, cap 24 (live) | 2,650 | 4,990 | 9.2 (13.8) / 9.2 / 16.1 | 8.6 / 0.16 / 6.5 % | 0.55 s |
| fold, cap 48 | 2,650 | 4,990 | 14.1 (21.4) / 15.7 / 24.3 | 1.9 / 0.03 / 0.22 % | same |

The prediction held: cap 24's look at about the unrolled cap 6's cost, and the graph no longer grows with the cap.
At arm's length (yaw 270, pitch −45, fov 40) the near third has crisp single blades. The middle band is long
vertical streaks, which read as stretched rather than as blades. There is a hard horizontal line where the walk
hands off to the mean, which breaks the seamless hand-off rule. Those two are the next defects, and the phone is
not yet timed.

## Shawn, 2026-12-23: port Landfall's blades; the per-pixel walk ends

**What happened.** Seven rounds drew grass per pixel: the unrolled walk, the fold, the hand-off at one blade width, the
blade's shape, the cell crossing with exact hits, and thin by rank (left on branch `grass-thin-by-rank-wip`, never on
main). None gave grass Shawn calls grass. His phone showed marbled, mirrored zig-zags ("this isn't grass"). The near
walk costs 17 ms on desktop at fov 57, about 8× that on his iPhone, against a 16.7 ms frame. His phone bench at 3933aa36
gave 79 ms where the scene had cost 2.9 ms. Thin by rank cost more, not less (20.7 ms). The swirls remain with the
wind at zero, so the wind is not their only cause.

**Decision (Shawn, 2026-12-23, recommended):** port Landfall's near blades into Arising, drawn as shapes, from its own
code, never approximated. Landfall's foreground was loved and ran on his phone (memory: "natural far grass",
"foreground loved, keep it"). The averaged far grass (`grass.rs` `mean`, the blades' own mean) stays per pixel. This
reverses the per-pixel choice of 2026-12-22.

**The source to port** (frozen TypeScript Landfall, WebGL2):
- `src/landfall/populations.ts`: instances placed by world cell and drawn over the ground. A blade's rank is its index
  and its own number over a cell's most blades, never the zoom. A blade is seen by its length on screen: whole at 6
  pixels, gone at 3, and it comes and goes by narrowing to nothing. Also the meadow's bend (`MEADOW_BEND`, the one
  wind), its colour (`MEADOW`) and `BLADE_LIGHT`.
- `src/landfall/bladepool.ts`: the blade table's pool, one block of rows per subcell.
- `src/landfall/scene.ts` around 500-560: the instanced draw.
- `src/landfall/strips.ts` holds the side-view pictures for the middle distance. It is not part of this port unless the
  hand-off needs it.

**What it asks of Arising.** Today Arising draws one full-screen triangle whose shader the kernel writes (draw.js:150).
Blades as shapes need a second kind of draw: instances, with their own vertex stage, over the per-pixel picture and
tested against its depth. That is a new form in the runtime, so orin reviews it before it is built (the language-design
rule). The question to settle: is an instanced draw a kernel form (its vertex positions written as expressions, the
fold's way) or a hand-written WGSL pass that the kernel only feeds (wind, light, the meadow's growth)? The simplest
answer that keeps "one wind, one light" is the one to take.

**Done when:**
- Straight down, soil shows between whole blades. At any slant the grass fills in at once.
- No marbling, and no line where the blades hand off to the mean (measured by bands).
- On Shawn's iPhone, the Eye's bench pan is under 16.7 ms GPU median, sustained.

### The form (orin, 2026-12-23): no kernel growth

The blades are built the way Arising already builds every extra pass. Hand-written WGSL stages call functions the
kernel writes from the same Arena, as `mountains.rs:485-516` wraps `VERTEX`/`fs` around `image.function()` and
`rays.function_with("hits_", …)`. The Eye compiles three more Plans:
- `bend_`: `wind::wind`, turned into a lean at the blade's root.
- `shade_`: `lit_blade` (grass.rs), already "the colour the stand's mean and every drawn blade share".
- `drawn_`: one function of rank and length on screen, whole at 6 px and gone at 3.

The per-pixel mean reads the complement of `drawn_`. That shared function is what makes the hand-off seamless.

`BLADE`, the stage code, is the blade's shape and placement ported verbatim from Landfall's GLSL to WGSL. draw.js
gains `createBlades` beside `createHits`, with an instanced draw. The picture writes its depth, and the blades are
tested against it.

The two new words are *blades* (the pass) and the instanced draw. The blade's root and number reach the kernel's
functions through `Attribute`, not `point()`, which keeps `point()` to one job.

Orin also proposed renaming `pixel()` to `point()` and draw.js's `depth` prepass to `hits`, and that `compile` take any
`Values`. Each was its own decision, put to Shawn separately and decided by him on 2026-12-23. Built, each in its own commit:
`pixel()` is now `point()` (done); the depth prepass is now `hits` (done; the blades' own depth texture keeps the word depth); `compile` takes any `Values` (done: an F lowers as f32, a B as bool, a tuple or array as a struct `Result { p0, p1, … }`; `drawn_` is now a tuple).

### The port, built (2026-12-23)

`crates/arising/src/blades.wgsl` (the blade's shape and place, GRASS_VS ported), `src/arising/blades.js` (Landfall's rings
of cells, listed by the view's wedge, one instanced draw a ring), `draw.js` (the blades are drawn in the picture's own
pass; the picture writes `d / (d + 50)` as its depth and the blades test against it). The kernel's `bend_`, `shade_` and
`drawn_` come from the picture's Arena (`mountains.rs` `blade_plans`); `drawn_` returns (share seen, the stand, the share
of blades listed), and the mean reads the first and third, so the hand-off is one function. Soil shows only where blades
are listed in full (`kept` is 1); past that the stand's own mean fills the gaps.

Deviations from the form above: `shade_` takes the fraction up the blade through `point().x` (the attribute holds the
root's three numbers and has no room for a fourth); `drawn_`'s attribute is (footprint, height above the sea, steepness),
and it also carries the stand and `kept` (one more output, no new function). A blade's colour is the lit blade at its
height times its own number's tone (0.8 to 1.2); Landfall's seed heads, rush, flowers and growth are not in this port.
Measured (desktop headless, 1400 x 900, GPU median): fov 57 straight down 8.4 ms, at -60 8.2, at -30 4.1; fov 15 8.4;
fov 5 18.0; the horizon (fov 78) 2.9 (the walk: 17.2, 28.3, 48.6 at fov 57, 15 and 5). The picture alone is 2.1 to 2.6.
