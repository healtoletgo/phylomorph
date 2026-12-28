# The first Android phone

Shawn's Galaxy A14 5G, build `ddc16897`, 28 December 2026: Chrome 131, an Arm Valhall chip, 1080 × 2053. It is to be smooth (Shawn). It gives no GPU timer, so these are
milliseconds from asking to done, 20 frames queued at once, blades off unless said. The iPhone's are its GPU's own, of 26 December (`d9868714`,
2026-12-26-lean-and-loud/iphone-baseline.md), 1179 × 2013: compare them roughly.

| View | Android | iPhone | Times slower |
|---|---|---|---|
| Pan and tilt, 78° | 283 | 17.7 | 16 |
| The same, blades on (waited for one at a time) | 389 | 21.6 | 18 |
| Zoom on the far hill, 5° | 302 | 24.0 | 13 |
| Toward the sun, tilt 61° | 74 | 7.4 | 10 |
| The feet, tilt -80° | 344 | 18.3 | 19 |

In the first view: the grass's code in the land 59 (iPhone 1.9), plants 49 (3.3), clouds 18 (3.3), rocks 11.5 (0.4), people 2, stones 1. About 141 of the
283 is in no row: the ground, the sky, shadows and what comes before the picture have no switch of their own.

The processor takes 29 ms a frame with blades on, 18 to 20 of them listing the blades; about 7 with them off. The first picture came after 4.9 s, everything
after 34.9 s (iPhone 2.2). The graphics chip was lost once, on the build before, and the scene was opened again.

## The second run: build `3e677249`, with mist at 0.82

Not to be compared with the first row by row: that one had no mist. Few frames a row (2), on a warm phone. Looking around at 78°, blades off, 500 ms:

| Left out | Saves, ms |
|---|---|
| three quarters of the pixels | 319 |
| all that stands, the mist and every shadow | 283 |
| the ground's detail | 88 |
| the grass's code in the land | 65 |
| finding how far the land is | 52 |
| plants 44, clouds 40, rocks 23, water 12, people 8, stones 4 | 131 together |

- **About 426 of the 500 goes with the number of pixels, and 79 does not** (from the quarter's row, taking the two to be proportional and fixed).
- The ground and the sky alone take 220. The blades add 141 (106 without mist).
- Toward the sun the picture takes 243, and took 74 without mist: the mist is about 170 there. It is 12 layers over the whole picture (`mist.js`).

**So using the ground again is not enough.** Without mist it would save 150 to 200 of about 390 ms. What is left is still over ten frames of a 60 Hz screen.

## The plan that follows

The Eye never moves, so turning and zooming change only where each thing is in the picture, never what hides what. A picture that is finished can be turned
exactly, whatever is in it, for the price of drawing one picture on the screen.

1. **Turning apart from drawing.** A finished picture, a little wider than the view, is turned to where one looks, at the screen's own rate. The next is made
   behind it in pieces of a few milliseconds, so that none holds the screen up. At rest one sees the full picture, as now.
2. **Then the drawing itself faster,** as it sets how often wind, water and people move: the ground kept, the mist in one go instead of 12, the blades listed
   with less work.

Its price until the second is done: on this phone what moves by itself moves in steps, a few a second. And a fast turn can outrun the wider picture: what fills the
edge must be settled (a coarser picture first, then the sharp one, is accepted; a crossfade is not). Not known: how small the pieces can be made here.

## Step 1 as built

`src/arising/turning.js`, with the picture as a list of steps in `draw.js`. It goes on by itself where the least of five whole pictures in a row takes over 60 ms,
or with `?eye&apart`; the page's messages say so. The benchmark still draws whole pictures.

- **What fills the edge** is a coarse picture of every direction (two halves of 1024 pixels, 5.7 a degree), not a wider picture: that would have cost its
  width in every picture. It is made after the first picture, and again when the light or weather has changed and rests.
- **Bands:** finding the land, the land with the sky, and the mist are cut into up to 32, by what they took the last times. The grass goes by kind and shape. Everything
  else is one piece a layer, and can't be cut further yet.
- **Checked on the Mac, 1000 × 800, the clock held:** at rest the same, pixel for pixel, as a whole picture, in bands too (a chip slowed by a timer). Turned by 3° it differs
  by 7.4 of 255 on average, from the fine grain of grass; tried a pixel to each side it differs more, so it isn't displaced. Selecting finds the same forms.
- **Not checked:** the A14 itself. On the Mac the slowness was only a late signal, never slow drawing.

### The first report from the A14 with it (build `7454decb`)

It switched on after five pictures of 278 ms or more. A picture then took 0.35 s in 49 pieces, and the screen got 23 a second at rest. The land went in 2 pieces of
79 ms, where 7 was the aim. The phone says of several pieces at once that they are done, so the first seemed to take all the time and the rest none; the least of
the last few was taken as the cost, and the bands were joined again. Now a screen's pieces are timed together and averaged, a piece nobody has
timed starts in 16 bands, and the chip gets two screens' worth ahead at the most. On a made-up chip that answers so, the land goes in 32 and stays there.

The view was not turned after the switch, so that report says nothing of how turning feels. The next will: “while turning, … screens”.
Whole pictures, blades on: 474 to 507 ms. Listing the blades took 14 to 37 ms on the processor; that is one piece, and will be felt.
