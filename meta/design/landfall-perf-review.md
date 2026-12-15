# Landfall performance review, 2026-12-15

Shawn's brief: the look stays as it is (no sparser grass), and the same pictures should be drawn with orders of magnitude fewer operations.

## Where the work goes (iPhone bench d006bc5, first half, before the phone throttled)

- Every view at 60° holds 60 fps. At the tightest zoom (5°) the frame takes about 20 ms against 16.7. With the blades off it is 54 fps, with the volume off 55, with both off 61.
- At 5° on the phone's canvas (756 x 1583 at 2x, 1.2M pixels) the CPU lists 1.30M blades it expects to draw and gives the GPU 1.60M slots, so the slots are only 1.23 times what is wanted. Blades are about one per pixel of grass. Fewer blades would mean a sparser look, so the saving has to come from the work per blade and per pixel.
- Apple's GPUs (phone and desktop alike) already skip hidden pixels by themselves, so draw order buys nothing on the phone (d006bc5 changed nothing there). Desktop GPU times swing by up to 2x between identical runs, so they can't settle anything finer than a factor of two. This review argues from counts, and the phone's bench is the judge.

### Per blade, per frame, today

Each blade is 3 vertices (far rings; near rings 9 or 15), and every vertex does the whole blade over again:
- three pcg4 hashes;
- the ground under it: `storeAt` plus `tailAt`, the tail's procedural noise bands down to the pixel's footprint;
- the shade and meadow-cover texture reads, `grassCover`'s loop over the matter's layers;
- `meadowCount` and `meadowThin`, the wind's bend (noise), and the light's inputs.

Only the wind and the projection change from frame to frame. Everything else is the same for the whole stay at a place: the eye never moves within a place, and a blade's root, height, colour and whether it is alive are fixed.

### Per ground pixel, per frame, today

- `tailAt` three times (the height and two neighbours for the normal), each a sum of noise bands.
- The matter's layer loop and the cover reads; the rocks' cover; the water's four texel reads.
- The volume: 3 to 12 steps, two anisotropic tile reads a step, plus the clump reads.
- The light (Oren-Nayar) and the haze.

Of these, only the light (time of day), the wind (in the volume) and the water's motion change while the view is still. The ground's shape, normal, matter and cover depend only on the pixel's direction and footprint.

## Ways to draw the same picture with far fewer operations

Ranked by operations saved where the phone is slow.

1. **The blade table, made once a place, cell by cell, as it is first seen.** A cell's blades go into a buffer once, in rank order, each already placed on the ground drawn at that distance: root, height, facing, tone, alive. Dead blades are left out. Each frame a vertex reads its blade's record and adds the wind and the projection. A zoom draws a longer or shorter prefix of the same list (rank order), so zooming computes nothing either.
   - Per blade per frame: from several hundred operations three times over to a few dozen. That is 10x or more on the blades' vertices, the phone's biggest cost at zoom.
   - Turning gains too: the cells already met keep their tables.
   - Risk: two earlier attempts baked correctly and drew nothing (the 2026-12-14 grass handoff, item 1). That was a draw bug (texture units ran out at 17), not a flaw in the design. Memory is bounded by the cells in use (1.6M blades at 16 bytes is 26 MB at the tightest zoom), kept as a pool that drops cells gone from view.
   - The ground under a blade: the table holds it at the finest footprint the cell can ever be drawn at (the most zoom). At a wide view the drawn ground drops bands finer than a pixel. Those bands are a few centimetres tall far away, and the blade's root is already sunk 5 cm. Measure the gap before trusting this.
2. **A still view keeps the ground's fixed work.** While the view key is unchanged (the blade list already uses one), the ground's shape, normal, matter, cover, rocks and water level per pixel go into a screen-sized buffer once. Each still frame then only lights it, marches the volume (the wind moves it) and moves the water.
   - The three tail evaluations and the layer loops drop out of every frame after the first, and the time slider costs only the light.
   - This also makes the phone's sharper 3x canvas affordable at rest, which is where the fuzziness was.
3. **Turning reuses the ground across frames (the fixed eye).** Because the eye never moves, a pixel's ground is a function of its direction alone. Item 2's buffer can be kept in direction space (cube tiles at the zoom's angular size, made as they come into view) instead of screen space, so a turn re-reads instead of recomputing. Do it only if turns are still slow after items 1 and 2: it is the largest of the three.
4. **Handle drags: a literal's new number is not a new program.** A drag moves one number. Today each move re-checks the source (47 ms) and rebakes the stores (34 ms on a cool phone). The check can be skipped for a literal that parses: the shape cannot change. The constant goes straight into the constants texture, and only the bakes that read it are redone. That brings a move from 133 ms to the stores' share, and later only the stores the edit reaches.
5. **The normal from one evaluation.** The tail's noise can return its gradient with its value (analytic derivatives), one evaluation for three. This changes the picture slightly: today's normal is a difference over the pixel's footprint, so it is filtered. Once item 2 is in, it matters only when the view moves.

## Not worth it

- Sorting for depth (d006bc5): no gain on Apple GPUs.
- Lighting blades at their corners: three times slower on Metal.
- A coarser ground under the blades: no measurable gain.
- Fewer or sparser far blades, or wind at half rate: they change the look, and Shawn has said no.

## Order

Item 1 first (the 5° zoom and turns), then item 2 (still views and the sharp canvas), then item 4 (drags). Item 3 only if turns still miss 60 on the phone. Each is judged by Shawn's bench on a cool phone: the first half of the run, and its own lines.
