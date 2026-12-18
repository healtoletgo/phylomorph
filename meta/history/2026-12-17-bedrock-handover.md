# Bedrock: drawing a world from a fixed eye (handover, 2026-12-17)

Shared for review: https://claude.ai/artifact/U1WDt61aQMB8G4BP7T52sE (the same text, open to comments).

## Purpose

Bedrock renders a natural landscape seen from one eye that never moves, and that fixed eye lets most of the usual
rendering work be skipped. This document hands over where Bedrock stands, what was measured, and a proposed
architecture built on that fact. It asks reviewers for more ingenious ideas before the architecture is fixed.

The reviewers we hope for include graphics and game engineers, demoscene and 8-bit programmers, people from mapping
and panorama software, and anyone who has made a lot from very little. The most useful replies question an assumption
here or offer a trick we have not considered.

## Context

Phylomorph is a personal inquiry into the language of subjective experience: worlds, bodies and thoughts that arise,
transform and dissolve, drawn in the browser. It does not simulate a world. It generates what an experiencer sees from
where they are.

- **Landfall** is its current landscape: mountains, meadows, trees, rocks, a sea, sky and night, seen from one place at
  eye height. It is written in TypeScript and WebGL 2 and is now frozen (git tag `landfall-ts-final`). Its look on an
  iPhone is the bar to match. Live at https://phylomorph.healtoletgo.com/landfall/.
- **Bedrock** is its rewrite from scratch in Rust, WebGPU (wgpu, WGSL) and TypeScript. The aim is to be radically
  simpler, faster and more expressive by construction, with the same look or better. Live at
  https://phylomorph.healtoletgo.com/bedrock/.
- **Form** is the scene language. A scene is text: a ground with masses, ranges, rivers, populations of plants.
  Landfall's compiler lowers Form's fields to shader code.

The main target device is an iPhone (iOS 27, Chrome, WebGPU), judged warm and at full resolution. Lowering resolution
or density for speed is not allowed.

## Where Bedrock stands

Bedrock draws Landfall's V8 scene's land, sky and night at full resolution, at 60 frames a second on the iPhone, and
draws nothing at all while the view is still.

What it draws today:
- **The land,** from the scene's Form text lowered by Landfall's frozen compiler, its shader code translated to WGSL by
  naga at build time. The GPU bakes a log-polar height store around the eye once per scene.
- **Each pixel finds its land hit by a lookup, not a march.** For each compass column of the store, a running maximum of
  the elevation angle seen from the eye, made once per scene. A pixel binary-searches its column (about 11 reads), then
  finishes with a few short steps through the fine relief.
- **Landfall's sky and air** (gradient, sun, stars, Milky Way, night exposure) through naga; the moon lit as a sphere
  with its phase.
- **The feel:** a dragged spot stays exactly under the finger, flicks coast, pinch zooms, a two-finger trackpad scroll
  pans and tilts.
- **Frame pacing:** at most two frames on the GPU; no animation loop at all when nothing changes.
- **A benchmark button** that copies the phone's numbers to the clipboard.

Measured (GPU ms for the land, median):

| Where | Before the lookup (march) | Now (lookup) |
|---|---|---|
| Mac M2 Max, 1200x800, still | 6.6 | 2.9 |
| Mac, turning | 4.9 | 3.2 |
| Mac at phone size (1170x2532), still | 9.6 | 7.1 |

On the iPhone at full density (1179x2013 px): 60 fps still and turning, no skipped frames, submit-to-done 9 to 12 ms
(it was 545 ms when frames queued), about 0.4 ms of JavaScript and wasm a frame, nothing drawn when still. The iPhone's
GPU timestamps read 0.01 ms even at density 1, so they are not trusted.

Not yet in Bedrock: grass, flowers, trees, rocks, water, clouds, the opening fog, horizon shadows, and the scene
language read by Rust.

## What was learned getting here

- **Frames must never queue.** iOS reports a frame done tens of ms after its GPU work ends; submitting every rAF built a
  queue twelve frames deep (half a second of lag). Bound the frames in flight.
- **On the phone, touch moves arrive once a frame.** A flick's speed taken over the last 40 ms saw one point when frames
  were slow; keep the move before, and judge "stopped" against the moves' own spacing.
- **The march was the whole cost.** Sky, shading and fine relief each measured within noise; capping the march at 16
  steps gave 60 fps at once.
- **A fixed eye made an exact shortcut possible:** the monotonic horizon per compass column turned hundreds of steps into
  a binary search, with the same picture (single pixels differ along ridge edges).
- **From Landfall (see `meta/design/landfall-from-scratch.md`):** the meadow was drawn five ways and they never matched
  at their hand-offs; 71% of plants were hidden by land for good yet still worked on; dependencies were hand-written
  cache keys that went stale silently; field functions existed twice, in TypeScript and GLSL; 876,000 plant pieces were
  built in JavaScript at each opening.
- **The browser cache can serve an old build:** every file now carries the build's stamp, and reload goes to a new
  address.

## The unique constraints, and what each one gives

**1. The eye never moves; it only turns and zooms.** Most rendering cost in games comes from a moving camera.
- **No parallax, ever.** A rock at 3 m, a tree at 200 m and a mountain at 20 km are always seen from exactly the same
  angle. A flat picture of any static thing, with depth and surface direction, is exact for that thing forever. Games
  use such pictures (impostors) only far away, because they break when the camera moves; here they never break.
- **Visibility is fixed.** What is behind a hill now is behind it forever. Work out once what can be seen, and never
  grow, store or draw anything else.
- **Shadows can be precomputed.** The sun's path is known from date and latitude. For each point on the land, store
  the height of its horizon in each compass direction; a shadow at any hour is then one comparison (classic horizon
  mapping).

**2. The scene is a picture of directions.** Everything static is fully described by what lies in each direction:
distance, surface direction, material. That is a panorama with depth.
- Turning reads it; only lighting runs per frame, and lighting is cheap.
- Zoom is like map tiles: a pyramid of resolutions, finer tiles made only where someone zooms, then kept.
- Light changes slowly: the sun moves a fraction of a degree a minute, so the sky and lighting can be redone every few
  seconds of scene time, not every frame.

**3. Distance shrinks everything.** A range of mountains at 20 km is a strip a few dozen pixels high. Effort should
follow how large a thing looks, not how large it is.

**4. Most of the world does not move.** Wind and water do; rock, land, trunks and the sky's structure do not.
- Only the moving parts need work per frame: near grass, leaves, water.
- **Distant motion can be a distortion of a stored picture:** wind in a distant forest as a ripple over its picture,
  not millions of moving leaves. Zooming in scales the ripple with the zoom, so motion never appears or vanishes at a
  threshold.

**5. Scenes are written, not simulated.** A scene is Form text plus edits, so everything above is a function of the
text, the time and the zoom, and can be **compiled**.

## Proposed architecture

**One dependency graph, keyed by content.**
- Every product (land store, horizon table, shadow horizons, the set of visible things, panorama tiles, summed parents
  of pieces) declares its inputs, and its key is a hash of them plus the engine version.
- Invalidation is automatic: change the text and only products whose inputs changed get new keys; no hand-written
  cache keys.
- Edits stay local: moving a summit changes only the directions that see it and what lies behind it, a narrow band of
  compass directions.

**Compiling is running the graph ahead of time,** not a second mechanism.
- The editor runs the graph and saves products as static files named by their keys, shipped with the scene.
- The page fills its cache from those files first and computes whatever is missing, with the same code.
- A product from an older engine or older text has a different key and is never used, so updates cannot be stale.
- The device keeps what it computes in browser storage (IndexedDB or OPFS) under the same keys; opening a scene a
  second time is instant.

**Three ways of drawing, divided by what changes:**

| What changes | Drawn as | Worked out |
|---|---|---|
| Nothing (land, rocks, trunks, far forest) | Panorama tiles: distance, surface direction, material, a little motion | Once per scene, compiled or cached; finer tiles only where someone zooms |
| Light (sun, sky, shadow) | Lighting over the tiles; horizon shadows | When the time of day changes noticeably |
| Motion (near grass, leaves, water) | Live pieces | Each frame, only what is visible |

## Expected gains (estimates, to be measured)

- **Opening:** download or reuse products instead of computing them; from seconds to the download time.
- **Still:** zero work (already true).
- **Turning:** read tiles and light them, on the order of 1 ms (today's land lookup is 3 to 6 ms on the phone).
- **Meadow and forests:** the largest gain. Only near, visible, moving pieces cost anything per frame; everything else
  is a picture worked out once.

## Risks and open questions

- **Memory at deep zoom.** A full panorama at the narrowest zoom (5 degrees across the screen) is far too large: tiles
  only where looked, coarse levels shipped. Needs measuring.
- **Seams between tile resolutions.** Each level is computed directly at its own detail, not reduced from a finer one,
  so detail matches by construction; brightness across a switch still needs measuring (the project's seamless rule).
- **How a stored picture moves in the wind,** near and far, needs trying.
- **Reusing pictures between frames was refused before** for its look (a stale finished picture). The tiles hold
  geometry (depth, surface direction, material), which never goes stale; light and motion are still fresh every frame.
- **Which side is right on the single ridge-edge pixels** that differ between the lookup and the old march is unknown.
- **Download size** of shipped products, and how to compress depth and normals (16-bit, octahedral normals, texture
  compression the phone supports: ASTC, ETC2).

## Proposed order of work

1. The graph and its content keys, with the land store and horizon table as the first two products, kept in browser
   storage. Compiling is then running it ahead of time.
2. Horizon shadows: exact land shadows at any hour, the cheapest large gain in looks.
3. Panorama tiles for the static far land; measure memory and turning cost on the phone against today's lookup.
4. The meadow: live pieces near, panorama tiles with a motion ripple far, coarse pieces summed from fine ones.

The new names (products, keys, tiles, the compile step) are reviewed for the language before they are built.

## Rules that must not be broken

- Never lower resolution or density for speed; three times the screen's density at rest stays.
- No crossfades or alpha soaks; nothing pops in or vanishes; no stale slices of picture.
- Seamless hand-offs: where a thing changes how it is drawn by scale, both sides must look the same there (colour,
  contrast, detail, motion, light), checked by measuring narrow bands, not by eye alone.
- One random number per procedural thing, a sub-stream per part; light, air and time never change shape.
- Nights are never black: moon brighter than stars brighter than overcast glow; the sky between the stars near black.
- The feel: what a finger holds stays exactly under it, no easing; flicks coast like the Mac's trackpad.
- Errors are never swallowed: a bug is shown on the page, a quiet failure is noted.
- Falling behind degrades, never queues more work.

## Questions for reviewers

1. What else is computed that never needs computing, given a fixed eye and a static scene?
2. Where in the distance is effort spent beyond what can be seen?
3. Which tricks from the 1980s and 1990s fit here: voxel-space column rendering, palette cycling for water, pre-rendered
   panoramas (Myst, QuickTime VR), sprite caching, horizon mapping?
4. Is a direction-keyed tile pyramid the right store, or is there a better parameterisation (cube faces, octahedral,
   log-polar in angle)?
5. How should distant motion (wind in a forest, waves far out) be drawn cheaply and still hold up when zoomed in?
6. How should the compile step's products be versioned, compressed and shipped for a static site with no server?
7. Is there a cleverer way to sum fine pieces (blades, leaves) into coarse ones that keep brightness at every zoom?
8. What do the phone's GPU (Apple, tile-based, fast with half precision) and WebGPU's compute shaders make cheap that we
   are not using?
9. What would you do differently from the start?

## References

- Design: `meta/design/bedrock.md` (the plan), `meta/design/landfall-from-scratch.md` (review of Landfall and the
  summing experiment), `meta/intention.md` (the project's intentions).
- Code: `crates/bedrock` (Rust, WGSL), `crates/glsl2wgsl` (naga), `src/bedrock` (the page, input, benchmark),
  `scripts/bedrock*.ts` (build, land and sky lowering).
- Commits: 38e5a1fd (horizon lookup), 78145394 (idle), 79eace10 (frame pacing), 4fad9967 (moon), 5ebf114f (sky and
  air), ed712660 (land by ray).
- Landfall, frozen: tag `landfall-ts-final`; its unfinished meadow experiment on branch `landfall-frozen-wip`.
