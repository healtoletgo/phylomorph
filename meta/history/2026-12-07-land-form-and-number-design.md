# Design 17 (draft): the land's form, and the world's number

Shawn, 2026-12-07, with a reference picture:
- a meadow of big rolling green hills in front;
- green foothills behind;
- a jagged alpine range beyond, with sharp peaks, rock faces, ridgelines and snow on the gentler upper slopes;
- the range running down to a sea coast on one side.

Today's mountains aren't mountainous enough and the hills aren't hilly enough.

Also: a control for the world's random number, defaulting to 0, the world we see now. Everything random or arbitrary in the
view comes from it, each part from its own independent stream. So changing the land's algorithm never changes the weather
for the same number.

## Today
- The land is `heightAt(R, a)` in real metres (src/phylomorph/land.ts):
  - a coast about 260 m north, 14 m below the eye;
  - rounded ridges 0.7–1.1 km high at 9.5 km and 1.3–2.2 km at 12.5 km;
  - soft hills between.
- It is computed on the CPU (about 2 s at load, with the horizon map).
- The project's word is **number**: "one number per thing, a stream per part". `rng(number, stream)`, with each stream
  taken from a name (src/ink/number.ts; design.html, "Each thing's stream comes from its name").

## The design
**The land's form is three scales of one height field**, all in real metres. Each comes from its own stream of the land's
number.

1. **The meadow** (0–3 km): big rolling swells, 20–120 m high and 300–1,000 m across. Smooth gradient noise of two or
   three octaves, rounded (no sharp crests). The eye stands on a rise in it.
2. **The foothills** (3–9 km): green ridges and valleys, 300–900 m high, softer and longer, rising toward the range.
3. **The range** (9–20 km, across the south and running down to the sea on one side):
   - peaks 2.5–4 km;
   - ridged multifractal noise with domain warping for arêtes and sharp summits;
   - an erosion filter (the cheap analytic kind: gullies cut down the slope, from the noise's own derivatives) for the
     fluted rock faces in the picture.
   
   The range is a band whose height envelope rises with distance, so the peaks stand behind the foothills.
4. **The coast:** the sea fills one side (north and west). The range's end drops in cliffs to it, the meadow rolls down to
   a shore. The sea level and the shore line come from the same field (height < 0 is sea).
5. **Matter from real slope and height, never painted by the view:**
   - snow above a snow line (about 2.6 km) on slopes under about 40°;
   - rock where steeper than about 35° or above the green;
   - meadow green below, with trees in hollows and on the lower slopes as now.
   
   These are the land's colours, so the light and air act on them; their exact hues are taste, in the ink grade.
6. **On the GPU, from the number.** The height field is a texture generated on the GPU from the land's number in a few
   milliseconds, on a grid that follows the compression: fine near the eye, coarse at the range.
   - The mesh reads its height and its real normal from that texture, so there is no CPU `heightAt` per vertex.
   - The horizon map is built from the same texture on the GPU.
   - No bake: any number is as fast as 0.

## The world's number
- **One control, Number:**
  - a whole number with ‹ › and a field to type into;
  - default 0, which is today's world;
  - it applies to both views.
- **Streams by name.** The land, the weather, the plants, the stars, the clouds and the moon's start each take
  `rng(number, '<part>')`. A part's algorithm can change without moving any other part.
- **Weather** (design 15) stays as its own control. Its default is the weather stream of the world's number, and moving it
  overrides only the weather. Any part may later get its own override the same way, using the same form.

## Not in this design
- Rivers, lakes, real hydraulic erosion simulation.
- Vegetation placement beyond today's.

## Language check
- **Words:**
  - **number**: the decided word; no "seed", even though Shawn said "seed" (memory: number vs seed was decided).
  - **Number** (control).
  - **meadow**, **foothills**, **range**: domain words for the three scales.
  - **snow line**.
  - **stream** (existing).
- **Kinds:** a part's stream; a control of kind number.
- **Kernel:** every random thing is `rng(number, name)`. The land's form is one height field function of (x, z, the land's
  stream), whose three scales are terms in it, not three things.
- **Second paths:**
  - The CPU `heightAt` and the GPU field must not both exist; the CPU one goes, or stays only as a test that reads the GPU
    field back.
  - The baked land asset (perf pass, in progress) is superseded by the GPU field.
- **Holes:**
  - The compression's grid assumes the eye at the centre, as before.
  - The Weather override is a second source for the weather's number. The rule: it replaces the stream's number while set.

## Changes after orin's review (2026-12-07)
- **The control is labelled World** (world 0, world 17). "Number" stays the kernel word (`rng(number, stream)`). A bare
  "Number" label reads as a count, and the ordinary-word exception belongs to the kernel, not to the label. If Shawn
  prefers "Seed", it becomes the label and the alias is noted.
- **One land stream.** Meadow, foothills and range are terms of one height function of (x, z, the land's stream). Per-scale
  sub-streams live inside it and are not part names. The snow line is a threshold on height and slope in the matter
  function, not a stored thing.
- **One resolver for every part's number:** `numberOf(part) = overrides[part] ?? rng(world, part)`. Weather is the first
  override. Clearing an override returns the part to the world's stream. There is no weather-only path.
- **No CPU heightAt.** The GPU makes the field. The CPU's needs (the eye's height, tree places) read the same texture,
  read back once each time the world changes, so there is one path and no parity to keep. Small float differences
  between devices are accepted; the promise is "draw alike", not bit-identical.
- **When the world changes,** the field, the horizon map and the readback are rebuilt on the GPU. Target: under 50 ms.
- **Views** are Eye and Overview (design 16); World applies to both.
