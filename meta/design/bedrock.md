# Bedrock: Landfall again, from scratch (2026-12-17)

Shawn: recreate Landfall as a rewrite, "radically simpler, faster, more expressive (all by construction)", the same
or better look, everything learned kept, published early and often. Bedrock is Rust + WebGPU (wgpu, WGSL), with a
TypeScript page. TS Landfall is frozen (tag `landfall-ts-final`); its look at `717b8dc7` is the bar.

This page builds on `landfall-from-scratch.md` (the review; read its findings) and goes one step further.

## Directional visibility cache

The default renderer retains inverse depth by bearing and elevation. `#direct` evaluates every ray
with the ring solver described below. `#reference` still selects the older march. `#fallback` highlights
in pink where the default renderer needs the ring solver in the display pass.

One eye owns a 3072 × 3072 window (36 MiB) of 128 × 128 tiles. A whole turn spans an integer number
of windows, so the same address works across north. Each physical slot records which angular tile
occupies it. Newly exposed tiles replace old ones in the same submission before drawing. Zoom picks
a grid at least as dense as the central pixel. Changing grids replaces the previous level. If the
requested rectangle cannot fit or crosses a pole the renderer uses direct intersections throughout.

Four matching sky samples give sky. Over water the ray meets a plane. On continuous land the shader
interpolates inverse distance. Mixed surfaces and distance spreads above 2% go to the ring solver.
This approximation can miss features narrower than a sample. The light, relief, material and sky
still use the current scene and pixel footprint. Time changes leave depths valid. New scenes start
with a fresh window.

Benchmark compares both paths from the same view and reports how many frames used the cache.
The GPU render pass excludes cache fills. Submit-to-completion includes them and browser overhead.

## The first prototype after the December 17 review

The original proposal follows below. The live experiment keeps Form as the source of V8. Each fixed eye
owns its terrain, directional index and air. A request consists of view angles, physical canvas dimensions
and solar time, date and latitude. The same scene time also drives the stars. Try changing `#time=10` to
`#time=22` in place. The land stays resident. Air updates join the next accepted frame, and the eye sleeps
after presenting the last change.

- The compiler lowers Form with the frozen compiler. Each generated shader reuses its last translation
  when the exact GLSL and translator executable match and the output checksum verifies. Deleting
  `target/bedrock-shaders` only costs a rebuild. Each page load still evaluates the terrain on the GPU.
- The final grid survives the bake. Scratch fields can be released. Each compass column stores a running
  upper bound on elevation slope, its inverse at 256 bins, and independent maxima for blocks of 16 rings.
  The inverse narrows a binary search. A candidate ring may still be hidden.
- Along one direction the bearing is constant. Between two rings the surface height is linear in
  log radius. The gap from the ray has at most one interior minimum. Check that minimum when endpoints
  alone cannot rule out a crossing, then bisect the first bracket. Check the sea separately.
- The compositor uses the square root of pixel solid angle for relief, normals and sky. The projected
  area shrinks by the cube of the off-axis cosine. The stored terrain stays fixed as detail changes.
- Benchmark compares the new solver, solid colour, a synthetic 2048 × 1024 texture and the previous
  march at the same view. `#reference` selects that march with the current shading. The panorama is a
  cost measurement only. Directional colour caching and a general dependency graph remain open questions.

## The idea: the eye is fixed, so the picture is a function of direction

Landfall is a terrain engine with a fixed eye put in it. Bedrock starts from the eye. Everything is one of:

- **A ray:** each pixel asks "what is in this direction, and how far". The land, rocks and water are answered by
  marching a ray through their fields on the GPU. **No meshes, no bands, no tail, no store, no seams:** every pixel
  reads the land at its own footprint (the cone of one pixel at that distance), so detail by distance is continuous,
  and zoom brings detail by construction. There is nothing to hand off.
- **A piece:** a small thing facing the eye (blade, leaf, petal, needle shoot, stone), grown on the GPU from its
  form, summed into its parent when smaller than a pixel or two (the experiment in landfall-from-scratch.md).
- **Air:** sky, haze, mist, night. One function of direction and distance, applied to everything.

All three meet **one light function** (matter, normal, what the light passed through -> colour).

### Why each part is simpler or faster by construction
| Learned the hard way | In Bedrock |
|---|---|
| Five meadows, seams at every hand-off | The land is one ray at every distance; pieces sum into one parent |
| Field functions written twice (TS and GLSL), a probe to catch them | Fields exist only on the GPU. The CPU asks the GPU: what is under the finger is read back from the pixel's own depth |
| Hand-written cache keys, stale pictures | Each thing made states its clock (edit, place, light, view, frame); nothing else remakes it |
| 876,000 pieces built in JS each opening | Pieces are grown by compute shaders, never cross from JS |
| 71% of plants hidden for good, still evaluated | A piece is grown only where a ray from the eye can see its ground |
| A new plant needs TypeScript, GLSL and a kind | A new plant is a form (step 5) |
| Turning re-lists blades, zoom remakes bands | Turning and zooming read; they make nothing |

### The look is ported as text, mechanically
The look lives in Landfall's GLSL (ground matters, rock, snow, water's light, the sky) and in Form (the scenes, the
prelude). Bedrock does not redo it by eye:
- **Form stays the source.** Landfall's Form compiler (`src/landfall/field.ts`, frozen) already lowers a scene's fields
  to GLSL. At first Bedrock's build runs it to get the land of `scenes/v8.form`, exactly. A Rust Form evaluator replaces
  it later (step 5), checked against it pixel for pixel.
- **GLSL becomes WGSL by naga** (the translator inside wgpu), at build time, not by hand.

### If the ray is too slow
The eye never moves, so where a ray hits the land never changes until an edit. If marching every pixel every frame is
too slow on the phone, keep the hits: a panorama of (distance, normal, matter) by direction, filled where looked,
remade only on an edit. Light changes re-shade it; turning reads it. Measure first; this is the second step, not the
first.

## Steps, each live at /bedrock/

1. **The land by ray.** V8's land (its Form, lowered), ray-marched per pixel with Landfall's ground matters and sun,
   a plain sky and haze. Views from v8.form in the address (`#view=Rolling grass hills`). A picture beside Landfall's
   at the same view. Frame time on the page.
2. **Sky and air.** Landfall's sky, sun, moon, stars, haze and night (by naga), day and night. *Done 2026-12-17:* the gradient, magic hour, anti-twilight, sun, grain stars and Milky Way, glow, ambient light and haze, `#time=HH:MM&date=&lat=`, the ground's tail per pixel. *Not yet:* clouds, the catalogue's named stars, aurora, meteors, the moon's face, the opening fog, a GPU timer.
3. **The meadow as summed pieces** (landfall-from-scratch.md's experiment, its go and stop limits).
4. **Rocks, water, trees, flowers, stones** as rays and pieces; each one beside Landfall's.
5. **Form in Rust.** The scene text drives everything; a plant is a form. Orin reviews the words first.
6. When every view is as good as Landfall's: /landfall/ points at Bedrock.

Each step is checked by eye beside Landfall at the same view, by day and night, desktop and phone, and ends with no
second way of drawing anything.

## What must not be lost (from the handoff)
The exact drag and flick, pan and tilt on a trackpad, only a pinch zooms. Never lower resolution or density for speed,
no crossfades, no stale slices, nothing pops, no black nights. Foreground grass and the water are loved. Seamless
hand-offs; one number per thing; light, air and time never change shape.

## Language check
- **Words:** none new for the scene's author until step 5; ray, piece and air are the engine's names for how a thing is
  drawn, not words of Form.
- **Second paths closed:** the CPU height function (the GPU answers); meshes and bands for land; per-kind LOD.
- **Open:** whether rocks are rays (fields) or pieces near the eye; what `where` means on a swaying thing.
