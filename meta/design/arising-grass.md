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
