# Rendering Landfall: keep the still picture, draw only what moves (2026-12-15)

**Decision (Shawn, 2026-12-15).** Not built as written below. Slices of finished picture redrawn one in eight a frame would
move the undergrowth at about 7 frames a second and leave cloud shadows stale: degraded quality, which is never traded for
speed. Instead: (1) run only the blades on screen; (2) keep what the land *is* (shape, material) by direction and light it
every frame; (3) draw the undergrowth as Shawn's overlapping pictures with alpha, moving with the wind every frame, proved
by a prototype first. Steps 2 and 3 are not measured yet. The rest of this page is the study they came from.

A second opinion, asked for by Shawn: can the same look cost a tenth of what it does today?

## Conclusion

**Not ten times, where grass fills the view. About two to four times is realistic, and there is one clear way to get it.**

1. **Keep the still land as a picture.** The ground, mountains, rocks, undergrowth (the meadow's volume), haze and sky are drawn into slices fixed in direction round the eye. One slice in eight is redrawn each frame. The eye never moves, so a turn or a zoom shows a kept slice exactly where it belongs, with no parallax and no holes.
2. **Draw the blades live, every frame**, as geometry, over that picture. Draw only blades that are on screen: today 81 to 94% of the submitted slots are not.
3. **Draw the water live** too, only where there is water.

Ten times is out of reach because the blades really do move, and they cover 37 to 93% of the canvas in the meadow views. On the desktop, showing the picture and drawing the live blades takes 19 to 37% of today's frame, **even if redrawing the land were free**. That caps the gain at 2.7 to 5.2 times.

No option here needs WebGPU.

## What was measured

Desktop: M2 Max, headless Chrome, patched shaders, nothing edited in `src/`. The canvas was 756x1584 at 2x, 28% more pixels than the phone's 762x1238. Times are GPU-complete ms per draw. Desktop times do not predict the phone; counts and picture differences carry over better.

### Most blade slots are thrown away

"Rolling grass hills" (pan 90°):

| View | Slots run | Vertices | On screen and kept | Own a visible sample |
|---|---|---|---|---|
| 60°, tilt 9 | 594k | 1.85M | 114k (19%) | 57k (10%) |
| 30°, tilt 9 | 1,258k | 3.8M | 225k (18%) | 93k (7%) |
| 15°, tilt 9 | 2,006k | 6.0M | 220k (11%) | 97k (5%) |
| 5°, tilt 9 | 2,321k | 7.0M | 189k (8%) | 73k (3%) |
| 5°, tilt 2 | 1,921k | 5.8M | 114k (6%) | 60k (3%) |
| 58°, tilt -35 | 597k | 2.0M | 43k (7%) | 34k (6%) |

At 5° (tilt 9) the losses are: outside the wedge 47%, thinned by rank 31%, off screen 13%.

- **The cause is the listing.** It works in cells of about 8 m and rounds slot counts up to a power of two.
- **Listing by 2 m squares with an exact count** would submit 146k slots at 60° and 291k at 5°. That takes 4,600 and 360 squares.

### Today's picture has its own sampling noise

Against a 64-sample picture, today's 4-sample frame is off by 5.0 to 6.2 levels rms (of 255) in the grass. It changes by 4 to 10 levels rms from one 60 Hz frame to the next, though the median blade moves 0.015 to 0.06 pixel. A difference well under 5 levels is hard to tell from that noise.

### The prototype

It shows a kept picture of everything except blades, then the ground mesh for depth only, then the surviving blades drawn live.

| Canvas | View | Today | Prototype | Picture and depth alone | rms against today |
|---|---|---|---|---|---|
| 2x | 60° | 2.76 | 0.64 | 0.21 | 0.22 |
| 2x | 15° | 3.44 | 1.04 | 0.13 | 0.68 |
| 2x | 5° (tilt 2) | 3.21 | 1.06 | 0.12 | 0.67 |
| 2x | 58°, tilt -35 | 3.12 | 0.70 | 0.27 | 0.28 |
| 3x | 60° | 4.23 | 0.81 | 0.25 | 0.20 |
| 3x | 5° (tilt 2) | 4.72 | 1.76 | 0.17 | 0.71 |

- **Kept picture 8 frames old, blades live:** 1.95 rms at 60°, 0.74 at 15°, 0.64 at 5°. At 16 frames: 3.2, 0.8, 0.65.
- **Kept picture from a view about 20 pixels away, turned into place:** 3.7, 1.1 and 0.6 rms. In crops side by side I could not tell either from today's frame.
- **Not in those times:** redrawing slices, live water, a separately moving sky, rocks in the depth pass, making the blade list.

Redrawing one slice (an eighth of the width, no blades), timed separately with today's code: 0.72 ms at 60° and 0.57 at 5° (2x); 1.13 and 0.95 (3x). That is about 30% of the whole land for 12% of its pixels, so fixed cost matters.

**Added up, the desktop gain is about 2 times at 2x, and 1.7 to 2.2 times at 3x.** With one slice every second frame it is about 2.8 times at 60°. The combined frame itself was not run.

## Exact restructuring against a new representation

| Change | Desktop result | Verdict |
|---|---|---|
| Submit only surviving blades | 5°: 3.65 to 2.56 ms. 15°: 3.46 to 2.67. 60°: 2.76 to 2.57. Under 0.9% of pixels change (draw-order ties) | Do it first |
| Light, sky and haze once a vertex, not a pixel | 0 to 9% of the prototype's frame | Not worth it alone |
| No wind noise at all (the limit for a bend texture) | a further 0 to 9% | Not for speed. One bend texture may still be simpler |

**Exact restructuring alone reaches 1.1 to 1.4 times for the whole frame.** The waste is in the number of slots, not in the work per vertex. Anything more needs the kept picture.

## Cost per frame on the phone

Today's numbers are measured (4e2686f, cool). **Everything in the last column is an estimate.** It is built from the phone's own parts:

- **Land without blades:** 7.7 ms at 60°, 7.9 at 5°.
- **One slice:** between an eighth of that and the 30% seen on the desktop, so 1.0 to 2.4 ms.
- **Picture and depth:** 0.7 to 1.2 ms.
- **Blades:** about 2.0 to 2.3 ms at 60° (little saved there) and 2.5 to 5 at 5°.

| Case (2x unless noted) | Today | Proposed |
|---|---|---|
| Still, 60° | 11.7 ms | 4 to 6 |
| Still, 5° | 16.8 ms | 4 to 8 |
| Still, 60°, 3x | 31 ms | 7 to 12 |
| Turning | 21 to 30 ms (48 to 33 fps) | 5 to 11 |
| Zooming | not measured | 6 to 12 |
| Dragging time, 60° / 5° | not measured; at least the still frame | 11 to 12 / 11 to 14 |
| Dragging a handle | 178 ms a move | the same |
| New place, or a jump to a view | 7 to 20 ms of listing and baking, plus a frame | the same |

Warm, multiply by 1.6 to 2.3. So 60 fps warm at 2x is likely at 60°, open at 5°, and **unlikely at 3x**.

**Cases that gain little, and why**
- **Dragging time.** Light must be right in the same frame, so every visible slice is redrawn. Only the blade waste is saved. Storing the undergrowth unlit could save more, but that is untested and not counted.
- **Water views.** The surface changes everywhere every frame. "Open ocean" took 3.22 ms on the desktop and 2.31 without grass, so about 1.4 times is the most the grass changes can give there.
- **Dragging a handle.** The cost is rebuilding the world, not drawing.

## How it works

- **Slices.** Eight or so cover the view with a 12% margin, each bounded by vertical planes through the eye. Those planes are straight lines in every view, so neighbouring slices meet exactly. A slice is one layer of a texture array, with a 2-texel gutter and the camera it was drawn with. The ground mesh's columns, the shadow map's rows and the grass wedge already work by bearing.
- **Redrawing.** One slice a frame, oldest first. Add slices when the view nears a margin, when zoom has drifted by more than about 10%, or when the light jumps. A newly seen direction is drawn in the frame that first shows it, so nothing arrives late.
- **Sharpness.** At rest, slices are redrawn at the screen's own pixel grid and read without resampling. While moving they are resampled once, never repeatedly. The blades, the finest detail, are always drawn fresh.
- **Occlusion.** The ground mesh and rocks are drawn for depth only. Their heights must first be baked per place (backlog section 4), so this pass carries no field code.
- **Undergrowth** moves at the slices' rate, about 7.5 times a second, behind blades moving at 60.
- **Sky.** At 60° it can live in the slices. At 5° clouds may drift fast enough to need a live sky; measure it.

**Memory at 3x (worked out, not measured).** Today's ground and volume targets are about 85 MB. Slices as RGBA8 are about 12 MB, their depth none, and one slice's working targets about 11 MB. Time drags happen at 2x and would need the unlit ground kept as well, up to 43 MB at today's packing.

**Bandwidth.** Today's ground pass reads 32 bytes of cache a pixel plus the volume; showing a slice reads 4. Separate array layers matter on a tile-based GPU: drawing a slice should load and store only its layer, not the whole picture. Confirm this on the phone.

**Code it deletes or shrinks**
- The full-size ground cache and volume targets (down to one slice).
- The thinned, off-wedge and off-screen exits in `GRASS_VS`, and the power-of-two slot groups.
- Field code in the per-frame ground program.
- Possibly the "try 3x, then refuse" logic in `main.ts`, if 3x holds.

## Trying to break it

| Attack | Finding |
|---|---|
| Still undergrowth behind moving blades looks wrong | 0.6 to 3.2 rms at 8 to 16 frames. Not judged in motion |
| Visible lines between slices of different ages | **Not tested; the main look risk.** Cloud shadows and undergrowth are the likeliest to show one |
| Blur while turning | 0.6 to 3.7 rms, under today's noise. Mountain edges need a look on the phone |
| Blades against the sky | Live geometry over the picture, as today |
| Rocks in front of blades | Needs rocks in the depth pass; the prototype left them out |
| Looking steeply down | Bearing slices narrow to a point. Past about 45° split about a horizontal axis instead. Extra work, not designed in detail |
| Fast zoom, 60° to 5° in a second | A slice can be 1.4 times out of scale after 8 frames, so redraw more slices while zooming |
| Fixed cost per slice | 30% of the cost for 12% of the pixels on the desktop. **The main speed risk** |

## The alternatives

### The brief's hunch: cache everything static by direction
Right for the land, and it is the heart of this design. Wrong for the grass.

### Runner-up: cache the blades too, redrawing each part as fast as it moves
I measured blade speed per 108-pixel tile at six moments, and allowed at most a quarter pixel of motion between redraws. The share of grass tiles due each frame:

| View | 2x | 3x |
|---|---|---|
| 60°, tilt 9 | 37% | 51% |
| 15°, tilt 9 | 43% | 55% |
| 5°, tilt 9 | 56% | 67% |
| 58°, tilt -35 | 86% | 93% |
| 5°, tilt -3 | 99% | 100% |

It saves little where grass is near, which is where the cost is. It also makes seams through moving blades.

### Bending one cached layer of grass by the wind
Fails. I moved each pixel by its blade's exact displacement.
- At 5° after 8 frames the error fell only from 14.6 to 11.9 rms, and the picture was visibly ragged and speckled.
- At 60° after 32 frames it fell from 8.1 to 7.1.
- Neighbouring pixels belong to different blades at different heights, so one layer has nothing to show behind them.

Blending cached bend states would be a crossfade, so it was not tried.

### Shawn's overlapping pictures of grass with alpha
The idea is sound: the next picture fills the gap behind a bending blade, which a single layer cannot do. Alpha as coverage is not a crossfade, and the fixed eye does give a fixed order. I counted layers from today's blades, with each picture a band of distance. I did not draw the pictures or judge their wind.

| View | Bands 5% deep: mean / 99th percentile / worst | Bands 20% deep | Full screens blended (5% / 20%) |
|---|---|---|---|
| 60°, tilt 9 | 3.2 / 16 / 18 | 1.7 / 6 / 6 | 1.8 / 1.0 |
| 60°, tilt -5 | 5.8 / 24 / 27 | 2.7 / 9 / 10 | 4.6 / 2.2 |
| 58°, tilt -35 | 5.2 / 24 / 28 | 2.7 / 9 / 10 | 5.0 / 2.6 |
| 5°, tilt 2 | 5.0 / 15 / 17 | 2.4 / 6 / 6 | 5.0 / 2.4 |

- **Fill.** Five screens is about 4.7M blended pixels at 2x and 10.6M at 3x, each with at least two texture reads. Live blades shade roughly one layer, because the GPU removes hidden opaque ones. Alpha testing avoids the blend, but discarding pixels also defeats that removal. Front-to-back blending still touches every layer.
- **Wind.** A picture bends as a sheet. Blades here run from 0.29 to 0.81 m, and at one height the tallest moves up to about 1.8 times as far as the shortest. Each blade's own flutter is lost. Deeper bands cost less and look more like sheets.
- **Memory.** Pictures made for this place need about 85 MB at 3x for five screens of 8-byte texels. Repeated ones are small, but they are not today's grass and would show repeats.
- **In its favour.** Filtered coverage would be steadier than today's 5 to 6 levels of noise.

It loses because surviving blades are already cheap and exact. **Its best use is the undergrowth,** where the volume costs 4 of 10 ms at 60°. Keep it as the next idea if the kept undergrowth looks wrong.

### WebGPU
On by default in Safari on iOS 26, according to the [W3C implementation status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status). Compute could build the blade list on the GPU, but the floor above stays. A [WebKit bug](https://bugs.webkit.org/show_bug.cgi?id=301627) reported canvas flicker on iOS 26.0.1; its last comment says it appears fixed in 26.4.

## The experiment that decides it

One day, behind a flag, on "Rolling grass hills" only.

1. **List blades by 2 m squares with exact counts.** Useful whatever happens next.
2. **Keep the picture in eight slices**, redraw one a frame, draw depth, then live blades. Leave out water, steep tilts and time drags.
3. **Time it on the phone** with the existing on-and-off `pair()` method, which cancels heat, then a steady turn.

| | Pass | Kill |
|---|---|---|
| Still, 60°, 2x, cool | 6 ms or less | over 8 |
| Still, 5°, 2x, cool | 8 ms or less | over 11 |
| Turning, 60° and 5° | 60 fps cool | under 50 |
| Difference from today, clock held | 3 levels rms or less | over 5 |
| Step in mean brightness across a slice edge, over 60 s of clouds | 0.5 level or less | over 1 |
| Shawn, phone in hand, switching the flag | cannot say which is which | sees a line, or still undergrowth |

Between pass and kill, try one slice every second frame and a cheaper slice before deciding.

**If it dies on speed,** keep step 1 and look at the undergrowth alone, the dearest part at 60°.

## Evidence

Scripts and raw results are in `/private/tmp/claude-501/s/168192564301/scratchpad/rethink/`, which is temporary: `count` (slots), `compact` (surviving blades only), `proto` and `proto2` (the prototype), `disp` (bending a cached layer), `rate` (redraw rates), `layers` (overlapping pictures, slice cost), `floor` (sampling noise).
