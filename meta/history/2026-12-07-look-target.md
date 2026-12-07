# Look target: the four panoramas (2026-12-07)

Shawn: "i want it as beautiful as these images, plus lightning fast." Four painted panoramas: noon, sunset, and night
twice (the same picture). They are kept outside the public repo, in ~/projects/look-refs/ (noon.png, sunset.png,
night.png). They are a target for the look, not a scene to copy: our land stays ours.

## What makes them beautiful, against Land today

Today: now_sun_0_25_fov_100.png and now_sun_0_6_fov_100.png in the session's scratchpad. The default view is a flat meadow with sparse tufts, a beach, the sea and one range.

1. **Depth in layers.** Roll after roll of hills recedes to the horizon. Each layer is bluer and lighter than the one in
   front (aerial perspective), and the colour carries the distance. Ours has one flat plane, one range and the sea:
   three layers.
2. **Colour.** Saturated, clean colours: a deep blue zenith paling to the horizon, and yellow-green grass in sun.
   Shadows are coloured (blue-green), never grey. Ours is muted: olive grass, and grey-blue range and sky.
3. **A ground that is all grass.** The meadow is a continuous texture of blades, with wildflowers (purple spikes, white
   umbels, yellow) and seed heads in the foreground, and rocks. The grass is lit and textured right to the horizon.
   Ours: sparse tufts on a smooth green.
4. **Things at every distance.** One tree on a rise, as the subject; trees in clumps and lines on the hills; a river
   winding into the distance and catching the light; snow peaks far off; the sea at the edge.
5. **Clouds.** Feathered, wispy cirrus across the whole sky, with bright edges, and small cumulus heaped on the horizon.
   At sunset the cirrus is gold and pink on blue. Ours are a few soft cumulus blobs.
6. **Light.** At noon the sun is a star with rays and a soft glare. At sunset there is a gold glow band on the horizon,
   rim light on the grass, long shadows, and a warm front with a cool back. At night the moon is bright with a halo,
   and it lights the land: the land stays green and readable in blue light, with the Milky Way, many stars, and a
   moon path on the water. Ours at night is grey and flat.
7. **Wide.** A wide, panoramic field of view, with a slight curve to the horizon.

## Shawn, on the target
"Distant objects can have simpler geometries (baked into the form somehow): they never come closer. It doesn't have
to be photorealistic, or the same as those reference images, but it needs to be AS BEAUTIFUL as those images."
- The bar is the beauty, not the content: our own land, plants and sky, as beautiful.
- Far things are baked. A far range, a far hill line, a far forest or far cloud bank is a simple form made once (a
  silhouette layer, a strip, a texture on a few triangles), with its light, colour and detail baked in where they do
  not change with the frame. The eye never reaches them, so they never need the near form. This is orin's point 3
  carried to its end: the same number makes both, and far off the form is the cheap one.
- That is also the main road to fast: the far half of the picture costs almost nothing.

## Fast
Target: 60 fps (16 ms) at full resolution on desktop and phone, zoom, pan and animation included. Today the GPU frame is
about 24-35 ms. The look work must pay for itself: each step is measured, and one that costs more than about 1 ms
finds a cheaper form before it ships (a texture, a lower rate, a cheaper representation, as intention 8 allows).

## Order: biggest gain for least change first
1. **Colour and night** (values only): saturation and the grade; coloured shadow; aerial perspective that goes bluer
   and lighter with distance; a moonlit night that stays readable and green-blue. No new words.
2. **Fast:** find where the 24-35 ms goes and get under 16. This runs alongside, in parallel.
3. **Clouds:** a cirrus layer (feathered, wind-combed noise) over the cumulus; cumulus heaped low on the horizon.
4. **Land in layers:** rolling hills to the horizon, the far ranges with snow, a river. This changes Land's shape.
5. **The meadow:** a grass texture on the ground at every distance, dense near tufts, wildflowers and seed heads as
   plants, rocks.
6. **Trees at a distance:** cheap far trees in clumps and lines (one number per tree; a cheap representation far off).
7. **Sun and moon looks:** the noon star with rays, the sunset glow band, the moon's halo, the Milky Way, and the
   moon's path on water.

Steps 4-6 add things (river, rock, flower, far tree): each is a `Thing` with one number. Words are checked by orin before
build. Every step is checked at noon, sunset and night, and on the phone (memory: check every style).

## orin's review
Verdict: build with changes. CLAUDE.md names no word registry; I checked Thing/ThingSpec (src/ink/scene.ts:49-83), CloudSky layers, docs/ink/core.html and intention.md.
1. Words: add none. "river, rock, flower, far tree" are not kinds. They are Things with a material, or plants. Say so in the step text, so nobody adds a `Rock` or `River` type.
2. One scatter, not four. Tufts, wildflowers, seed heads, rocks and far trees are one form: a field of Things drawn from one number per cell (cell number -> count, place, kind of plant or rock, size). Tufts and CLUMPS (phylomorph/scene.ts:654-678) and growth.ts far rows are already this by hand; unify them first and let steps 5 and 6 use it. Rocks differ by material and mesh, not by code.
3. Far representation: one rule by size (size.ts, detail by distance): a cell far off is one drop or a texture patch, near it is the full plant. The same number draws both, so shape never depends on distance. Steps 5 and 6 share this rule.
4. Step 3 (cirrus): another entry in CloudSky `layers` with its own parameters (stretch along wind, feathering). Do not add `cirrus` as a type; if the layer needs a mode flag, it is a defect: give the layer its values (altitude, stretch, coverage) and read those.
5. Step 4 (hills, snow, river): Land's height field gains octaves and far ranges, and snow is a material value of height (read values, not kinds). The river is a place on the height field (a curve lowering the ground) plus a water material. Reuse the sea's material and the sun's glint; do not write a second water.
6. Step 7: sun, moon, halo, glow band, Milky Way and moon path are looks of the sky, one stated rule (intention, door 7: drawn at the eye's level, from physical colours). A halo and rays are one parameter of the disc (glare radius), not a word each. The moon path on water is the sea's reflection of any bright sky point, not a moon feature: noon sun and sunset glow take it too.
7. Doors: none closed if the sun and moon stay `Thing`s at depth infinity drawn cheaply (door 3). Do not add more hard-coded disc code in FS_SKY that a Thing cannot reach; give the disc its radius, colour and glare as material values. Any new eye height constant breaks door 1: use the existing EYE only.
8. Doors 2 and 5: nothing here may assume 2-D transformation or metres-only depth. The scatter reads place and depth from the Thing.
9. Speed: each step is measured with `npm run cost`, and over 1 ms means a cheaper form before shipping. Order is right, but build the scatter (2) before step 5.
