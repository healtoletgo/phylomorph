# Performance that is free (plan, 28 December 2026)

Shawn's aim: butter-smooth, 60 a second, photorealistic, dreamlike scenes on a low-end Samsung Galaxy (the A14 5G), and so on everything better.
Orin reviewed the first version; this is the second. **Measured** numbers name their device; all others are estimates.

## The idea

The Eye never walks: it only looks round. So the world is **drawn once, kept, and moved**. A screen looks the world up, lights it and moves it, always at the same small
cost. Richness then costs painting time and not smoothness.

This is a store of finished results, which the vision calls the last resort. The reason: drawing takes the A14 496 ms (measured), and a screen has 11 to 16.

## One store

Everything that is kept is a **patch**: a square of directions, at one level of sharpness, for one state of the scene. Each screen shows, at each place, the finest patch
that is painted there, or else its coarser parent. This takes the place of the finished picture, the wider one ahead of a turn and the two coarse halves (`turning.js`).

- **Cube faces,** each cut in four for each level, as flat perspective pictures. Longitude and latitude squeeze at one's feet.
- **Never less than one pixel painted for one shown, anywhere.** At the long edge of a 60° view that needs 1.33 times the middle's sharpness. At rest nothing may look softer than now.
- **Zooming is a finer level,** and so comes with the first version.
- **Three layers,** by what hides what: the land and all that is hard; the grass; what sways or is blended. Alpha is how much comes through (built).
- **Depth is kept too:** people, mist, halos and a selection's light have to stand behind what is nearer.
- **A cap on memory.** The view, a margin round it and the coarse level are held, and not all round.
- **The grass is listed once for all directions.** Today it is listed for each view, 14 to 37 ms on the A14 in one piece (measured).
- **On every device,** or there are two ways of drawing to keep true.

## What moves by itself on top

| What | How |
|---|---|
| Wind in grass and trees | the push of each place (built) |
| Water, standing waves, whirlpools, a touch | small painted animations of its tilt, laid at a place and added; a touch plays once. Never simulated |
| Clouds and their shade, stars, moon, aurora | live, behind and on the land |
| People, what is within them, the breathing circle, menus, what falls or hangs in the air | live, by the kept depth (built) |
| A person's shade and reflection | live, only near them |
| A selection, a stone's breath, halos, mist | live light over the patches, by their depth |
| A tree's shade | stands still, as now |
| Forms that open or become others | live; only the patches they leave are painted again |
| The looks | painted into the patches, with a border |

**When the hour or the weather changes,** every patch is out of date, and the tour does that for 5 to 18 s at a time. So relighting comes before patches are the only way of
drawing: a patch keeps its colour and which way it faces, and is lit anew. Until then those stretches run as today.

## Order

1. **Wind on the turned picture** (built, 28 December): 0.26 ms a screen on the Mac, turned.
2. **People and all else that moves by itself and costs little, live** over the kept world, at every screen (built, 28 December): 0.38 ms a screen on the Mac with the wind.
   Not while mist lies over them: then they come with the picture, as before.
3. **One combined test in the benchmark.** The part for what there is now is built (28 December): one long turn with the pictures made behind it, and each piece's cost; 10 s where it took 47.
   Still to come, with the patches: turning over patches with depth, sway, one person, water and light. Pass: under 8 ms on the A14, and beside today's picture nobody finds it softer.
4. **Patches,** with levels and depth. Each is painted whole in one pass of its own size: on the A14 a piece of a layer costs about 5 ms however little is in it, since the whole picture is fetched and put back for it (28 December).
   Two ways to paint one, measured on the Mac with the A14's canvas, all given to the chip together (28 December; timed one by one, with a wait after each, they read far higher):
   - *A small ordinary view with a direction of its own* changes no shader, but repeats work for each. The whole picture takes 25 ms, 15 views of 512 pixels a side 191 (with 1.8 times
     the pixels), 45 of 256 take 524. Without the grass: 14, 97 and 242. So the grass would have to be listed once for all directions first, and then what else is repeated.
   - *A part of the whole view, through a window that is moved,* into a small picture. What is prepared for the view is prepared once, as now, and only fetching and putting back gets
     smaller. The shaders that read their pixel's place then need the window's corner. This is the smaller step, so it comes first; the store of patches after it.
     **Built, 28 December** (`parts.js`): eight parts, 169 pieces where there were 143, and on the Mac no faster (between 6 ms less and 2 more). 
     **On the A14 (7ac611c2) no faster either:** made in one go 693 ms, where it was 673, and the whole picture drawn at once 287. So fetching and putting back is not what makes
     pieces dear, as was thought here. The cause, counted on the Mac: every band and part works out all corners again, 20.3 million a picture where one drawn whole has 2.6, and the grass and flowers eight times
     besides (36 ms there against 11). Now a part draws only the
     plants, rocks and stones that may show in it (10.4 million), and a piece holds as many steps as it has room for by what
     each is known to take (`piece.js`): between screens 25 pieces and 137 passes a picture, where there were 142 and 245.
     Grass given out by part is built on branch `window`: 24 ms against 26 on the Mac, but 6 more programs at the opening,
     so it waits for what the A14 says of the rest. If that does not pay either, the parts go.
5. **What else moves by itself:** water and touches, clouds, a person's shade, mist.
   **Water, built 28 December** (`water-kept.js`): a kept picture leaves the slope each pixel of its water was drawn with, and how its colour answers to a tilt; a screen finds the
   slope now from the same wave pictures. After 1 s the sea by day is 8.8 of 255 from the real one, where still water is 22.1; the river only 9.6 against 11.1, for there it is the
   mirrored land and the bed that change. Up to 0.17 ms a screen on the Mac, and next to nothing with no water. Still: foam, the light on the bed, touches, what is mirrored.
   **What a turn uncovers, 29 December:** each half of every direction is made coarse first (1024 pixels) and sharp at rest (2048), the half one looks into before the other,
   and a step's cost is first taken from the like step's instead of being found in 16 bands. On the Mac all round is there 0.9 s after kept pictures begin, where it was 1.6.
6. **Relighting,** and then patches are the only way.
7. **Compile more,** beside the rest. The programs are what the opening waits for: on the A14 the plants were laid after 15.9 s and their programs built after 17.3 (measured). What a program holds once every call is written
   out in full puts the A14's slowest in nearly their order, and most of it was noise, corner by corner: four corners at once now, the halos'
   five samples in one loop, the leaves' light asked for twice and not three times. The same picture, 844,000 → 647,000 words of code over all programs (halos 72,000 →
   20,000). The Mac builds them no faster; the A14's next report tells. **The air and the noise, 31 December:** the air gives the share
   of a light that arrives and the light it adds in one call, where a stage called it twice, and the kernel's noise hashes its four corners at once: 648,000 → 602,000,
   the plants' light 38,500 → 18,900. A matter's noises that need nothing of each other go through one loop (`later.ts`): 561,000, the rocks
   28,100 → 14,400, drawn as fast as before. **Side by side, 29 December:** the land's shape waited for the
   sky's program, every layer for the sky's and the grass's, and the mirror, practices and menus for all that shows. With each build slowed on the Mac to a tenth of what
   the A14 may need, 6 at once, all was built after 4.6 s and is now after 3.1. The sky is still begun first. First those the
   opening needs, then the others. Ready-made plants are no gain: hidden ones are left out already, and those that show are 55 MB.
8. **Saving patches on the phone** for the next visit (Shawn agreed), once painting them is what one waits for.

The aim is 90 a second, since the A14's screen has 90 and 60 doesn't fit evenly in it. Both are reported.

## Not done

Lower sharpness, thinner grass, or a stored picture in place of a scene that isn't ready. Left out for now: painted tufts for far grass, and loops for the wind.
