# Bedrock: Landfall again, from scratch (2026-12-17)

Shawn: recreate Landfall as a rewrite, "radically simpler, faster, more expressive (all by construction)", the same
or better look, everything learned kept, published early and often. Bedrock is Rust + WebGPU (wgpu, WGSL), with a
TypeScript page. TS Landfall is frozen (tag `landfall-ts-final`); its look at `717b8dc7` is the bar.

This page builds on `landfall-from-scratch.md` (the review; read its findings) and goes one step further.

## Directional response and display colour, December 18

The baked V8 scene and fixed eye own two independent pools. The eye sits at the
polar origin, 1.7 m above node (0,0). Changing either scene or origin requires a
new bake and new pools. A tile key within that namespace is the number of tiles
per turn, wrapped azimuth index and signed elevation index. The shader and
material definitions are fixed for the lifetime of this instance. A diagnostic
change to relief or shading clears both layers.

| Product | Additional dependencies | Contents |
|---|---|---|
| Response | Level and direction | Signed half distance, two 9-bit octahedral normal coordinates and RGB10 linear diffuse reflectance |
| Resolved colour | Light and atmosphere | RGB10 after the display transform plus two bits identifying sky, sea or land |
| Screen | View and physical pixel footprint | Filtered colour, analytic night sky and reflections, final dither |

The ring solver generates responses. Positive distance means land, negative means
sea and zero means sky. The 60 km far limit fits half precision. The material
mix, relief and conversion to linear reflectance happen once per generated land
sample. The remaining light includes direct, ambient and horizon terms, night
adaptation and haze. Ambient samples update once per changed light in the same
submission. Both types of page can outlive the other. Resolved daylight includes
sky and water. At night the star field and its reflection use screen footprints.

The lattice has four levels per octave, rounded up to whole tiles at least as
dense as the centre pixel. Each tile has 128 × 128 intervals with one extra row
and column so a four-tap filter stays within the page. Neighbours evaluate
identical edge directions including across north. Relief uses level spacing,
an approximation to the varying screen footprint. Response filtering selects the
nearest tap at a change of kind or land depth jump above 10%. Resolved filtering
does so at a change of kind or land colour spread above 4%. There is no terrain
query at these edges. This preserves sharpness at the cost of subpixel edge error.
Levels are sampled independently. They are not a filtered pyramid of fine images.

One 132,062,976-byte buffer reserves 768 response and 448 colour pages, with
31,744 more bytes for the directory and job lists. Each pool evicts its least
recently used pages after pinning visible residents. On a change of rectangle
or representation, Rust uploads the visible directory and two compact lists of
missing pages. A colour hit skips its source lookup. A light change clears only
colour. The next frame uses responses directly. Steady light favours resolved
pages. Oversize colour requests use responses. A view crossing a pole or
exceeding the response pool uses direct rays and leaves the pools intact.
The benchmark counts those bypasses. Idle draws nothing, with at most two
submitted frames outstanding during motion.

Use `#resolved` and `#response` to compare with `#direct` or the old march
`#reference`. Old `#lit` and `#surface` links select their directional successors.
`#fallback` shows nearest-tap cells in pink and an all-pink view for bypass.
`#sun` cycles through daylight. `#rate=1` and `#rate=60` advance from the
selected date and time. The next wake estimates half a physical pixel of daily
rotation at the corner, using the projection and clock speed. This is an
empirical angular tolerance, with no guarantee about brightness or specular
change. Explicit edits take effect immediately.

Benchmark compares fixed, turning, changing light, zoom and combined workloads,
then clocks, idle and the display floor. The two moving turns follow 06–18 h
and 18–06 h at 40° latitude on June 21–22. Each turn advances one degree per
submitted frame. Use the path and generation counts alongside the times.
[Measurements and limitations](../history/2026-12-18-bedrock-response.md).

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
