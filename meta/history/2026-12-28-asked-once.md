# What is worked out and never seen, or worked out twice

Shawn, 28 December: the picture asks questions of a lazy graph; is there work that needn't be done, by a factor of two? Measured on the
Mac at the phone's size, 1170 × 2532, before (`f2c1bf66`) and after, by turns, two runs each. None of it is measured on the A14 or the iPhone.

## Done: one question is asked once

| ms | the ground and sky, before | after | whole picture, before | after |
|---|---|---|---|---|
| Opening | 3.74 | 2.82 | 7.27 | 6.52 |
| Pan and tilt, 78° | 3.41 | 2.56 | 6.49 | 5.80 |
| The feet | 4.98 | 3.74 | 4.23 | 3.21 |
| Far hill, 5° | 7.54 | 6.42 | 5.77 | 5.46 |
| Night | 4.29 | 3.02 | 8.16 | 7.21 |

The picture is the same: seven views, three runs, no pixel off by more than 1 of 255, as near as the old one is to itself. (Each column has its own
clock speed: compare along a row's pair, not across.)

- **`expr.rs`, `share`:** two nodes that do the same to the same are one. The wind's slope at a place was asked for twice with the same numbers.
- **`expr.rs`, `sink`:** a node belongs to the innermost scope that holds all that reads it, and a `when` has an `else`. Before, its outside was worked out
  everywhere: the ground worked out the sky behind it. On the Mac this alone saved nothing (the chip's compiler had seen it); Arm's may not have.
- **By hand:** the shadow at a place's two heights, the wind's two answers, and what flowers there, each found once (`shadowed`, `stirredOnce`, `flowersLost`).

## Found, not done

- **Blades nobody sees.** Counted by number, over bare ground: at the opening 557,000 are looked at, 165,000 stand and are drawn, 63,000 have a pixel (38%), 24,000
  of them one or two. At the feet 5,800 and 1,200 (21%). Rocks and trees hide more. What they cost: the blades were about 140 of 474 ms on the A14.
- **Leaves.** At the opening a pixel with leaves is painted 6.5 times, and 43% of that puts nothing down (the empty corners of their squares). Plants were 58 on the A14.
- **What is left of the ground, opening / feet / hill, of 2.83 / 3.74 / 6.46:** bare ground's detail 0.9 / 2.1 / 1.0, flowers too small to draw 0.5 / 0.5 / 1.8, small
  stones' shade 0.45 / 0.8 / 0.5, a person's shade 0.35 / 0.45 / 0.7 at every place, though it falls on few. (Each left out alone; they overlap.)
- Tried and taken out: a quick test for being far from the people's shade. It saved nothing and changed the picture.

These are 10 to 25% each. The factor is in not drawing again what hasn't changed: the kept world (2026-12-28-kept-world.md), about 25 times on the Mac.
