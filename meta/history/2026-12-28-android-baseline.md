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
