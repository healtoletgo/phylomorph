# The water mirrors the land

The water turns back only the clear sky and the sun. It should show the mountains, the cliffs and the hills it lies
under. Landfall does this (src/landfall/mirror.ts), and this is a port of its way. Trees come second, in their own design.

## The idea, Landfall's
The Eye never moves. A level surface turns a ray back so that it goes on straight away from the Eye, along the same
bearing. So the land that any point of the water can mirror is one profile, the same whatever the view or the hour. It is
worked out once a place, on the terrain's grid. It holds no light: what a ray meets is lit in the picture that draws it.

## What is stored
**The mirror** (`rgba16float`, every second ring by all the bearings, 5 layers, about 10 MB). From the water's level at each
point, looking outward: how far the land is at 12 equal shares of the steepest tangent ahead (three layers); that tangent,
`rim`; and the land's own colour before any light, with its height over the Eye. A dry point looks from its own ground, so
a bank gets no false rim. Landfall's numbers: 112 steps outward, each longer than the last, to 40 km.

The colour is `landAt` (land.wgsl) with a footprint so wide that it gives its means, and over it the mean of the grass and
the flowers for the share that is meadow. The water's bed store keeps its one job, the ground's height.

## When it is made
- Its programs are asked for after all that shows has been drawn, and nothing that shows waits for them. Until then the
  mirror is one empty point: its `rim` is 0, which reads as open water, so the water shows the sky and the sun.
- Profile and colour appear together. The profile is made again when the terrain changes; the colour then too, and when
  the season's numbers or the snow line change. A still scene does nothing.
- If a program fails to build, Messages says so, and that the water goes on showing only the sky and the sun.
- The scene counts as furnished once the mirror is made, so a picture or a test sees it. The water makes it
  (`mirrorLand`), and then the scene is told to draw again though its view is the same (`redraw`, draw.js).

## What the water's pixel does
Where it reads the sky for its turned ray `r`, it asks first whether land is ahead: `rim > 0` and `r` is not well over it.
If so it reads how far that land is, its colour and slope, and
lights it as everything else is lit: `lightOn`, `landPast` (so the land's and the clouds' shadows hold), `weathered`. The
share of the ray's spread that meets land is mixed with the sky; the sun's image is hidden by the same share. Open sea
pays one read.

## Not the same as Landfall
- No boulders and no crags in the profile, as now in the water's bed. (backlog: "The crags are only in the picture".)
- The grass and the small stones add nothing to the land's height in the profile.
- The ground under the sea has the shore's own colour, not a bed's.
- The slope of the land is in the store beside its colour. Worked out in the picture it took 0.2 ms of the mirror's 0.6 in the
  river close by, and 0.1 on the open sea, where no land shows: a dear piece of a program slows every pixel that carries it.
- The trees came second, by a small picture of each ([water-trees.md](water-trees.md)).

## Language check
- **Words:** `mirror` and `rim` are Landfall's, and the backlog's. No word that a scene, a person or a page says.
- **Kinds:** none new. The mirror is a store inside the water's layer, not a layer. One file, `src/arising/mirror.js`, for
  the two programs that make it and the function that reads it, as bark-wgsl.js is for the bark.
- **Kernel:** one more function out of the kernel, `landCode()`: the land's WGSL, which only the picture's own program has
  today. No new operation.
- **Second paths:** the land's colour is `landAt`'s, not a copy. The grass's colours, which stood in both grass.rs and
  blades.wgsl, are now written once, in grass.rs. `BED` in water-wgsl.js is still a second colour for the ground under water.
- **Holes:** closes "the water mirrors only the sky and the sun" for land. Leaves trees, crags, clouds and the moon.

## Measured (desktop, the phone's picture size, ms a picture, before and after)
River 3.94, 4.12; close on the river 5.16, 5.60; the cove 3.30, 3.49; open sea 2.54, 2.74. Not measured on the phone.
