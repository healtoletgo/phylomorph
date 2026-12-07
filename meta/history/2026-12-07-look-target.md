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
