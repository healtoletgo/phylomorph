# Landfall: decisions handoff, 2026-12-15 (morning)

Read first: this project's CLAUDE.md, the memory index, then **`meta/design/landfall-review-2026-12-15.md`** (the plan). The previous handoff is `2026-12-15-night-handoff.md`.

## Shawn's decisions (this morning; all three review questions answered)

1. **One wind: yes, the weather blows harder.** Clouds and waves move at the grass's wind, not the grass calmed.
2. **Rewrite the grass:** go ahead (plan items 1 and 2: the volume drawn from the same population as the blades).
3. **A new random-number function is allowed,** and patterns may change, *provided independent phenomena draw from independent streams* (Shawn's words). This is "one number per thing, a sub-stream per part": each phenomenon is seeded by its own number, and each part (blade root, height, facing, tone, wind gusts, patches...) by its own sub-stream of it, never by sharing a hash of position alone.

He wants the work done in a fresh session, starting here.

## Live since the night handoff

- **b20de5d, the blade pool no longer flushes.** Shawn's phone bench at 5446593 showed "the pool is full: its blocks are dropped" up to 25 times in one turn at the tightest zoom. It is now a buddy allocator (blocks split and merge), each listing stamps the blocks it asks for, and when full the least recently asked blocks of earlier listings are evicted. Tests in tests/bladepool.test.ts. **Not yet benched.**

## What the bench at 5446593 said (warm phone, 1.48x slower by the end: read proportions)

| ms a draw, still | 60° | 5° |
|---|---|---|
| everything | 20.0 | 22.2 |
| without the volume | 7.2 | 16.4 |
| without the blades | 26.5 | 29.4 |
| ground and sky only | 4.0 | 4.7 |

- **The volume is about 13 of 20 ms at 60°.** At 5° the blades are the larger part (2.7M slots in view).
- **Without the blades the frame is slower:** the blades hide volume pixels (Apple's hidden-surface removal skips them). The rewrite must keep the blades drawn first over the volume, or shrink the volume where blades cover.
- The still view read worse than the night's 11.8 / 18.2 ms; heat and the pool flushes both contributed and are not separable. **Ask Shawn for a cool-phone bench of b20de5d before judging.**
- A handle drag: 178 ms a move (check 57, renderer 67, stores 40, draw 51), 100 bakes. Not yet worked on.

## Next, in order

1. **One wind** (small; do first).
   - `windCurve(mps) = (mps/33)^0.8` (src/landfall/sky/sky/weather.ts:23). For 0.3: mps = 33 × 0.3^1.25 ≈ **7.3 m/s**. Set `WEATHER.windSpeed` (src/landfall/scene.ts:73) to that.
   - Make the meadow read the weather's wind: `MEADOW_WIND` (src/landfall/populations.ts:29, a `const float 0.3`) becomes the frame block's `fr_weather.z`, the same value the water reads as `uWind` (src/landfall/water.ts:10).
   - One word for it: the ground program includes both WATER and the meadow, and WATER already defines `uT`, `uWind` and `WIND_DIR`, while populations.ts has its own `WIND_VARS` with `uT` and `WIND_DIR` again. Move the wind's defines into one shared GLSL block that both include once, and delete `MEADOW_WIND` and `WIND_VARS`.
   - The water's waves and the sky's clouds get bigger and faster; judge the water moving on the phone (memory: water-direction). Run `landfall-zoom.ts`: the grass's look should not move, since its wind is unchanged.
2. **One integer hash with streams** (plan item 4).
   - Today there are five hash families. Two are sin hashes (e.g. `mdH` in populations.ts WIND) that lose precision kilometres out on phones.
   - Replace them with one integer hash (e.g. PCG or a murmur finaliser on uvec) taking (the thing's number, a stream id, the integer cell).
   - Stream ids are named constants, one per part. No two phenomena may share a stream: blade root, blade height/facing/tone, patches, wind veer, wind gusts, rocks, water noise, each its own.
   - The meadow's patches and the wind must take the meadow's number.
   - Add a node test that the CPU and GLSL copies agree, if both exist; prefer only the GLSL one (the review: one GLSL body per native).
   - Patterns will change; Shawn accepted that. Re-baseline the seam and zoom checks.
3. **The grass rewrite** (plan items 1 and 2, the review's "From scratch: three clocks").
   - Per place, blade records in rank order per world cell, dead blades dropped when the block is made. Measure the alive share first, by reading back one block.
   - The volume generated from the same population: geometry draws the ranks it keeps, and the volume statistically the ranks it drops.
   - Its march steps then follow the canopy's parallax in pixels, not a fixed 12/8/5. **Measure the parallax first.**
   - `THIN_GAIN`, `VOL_K` and the separate blade tile go.
   - Checks: `landfall-zoom.ts` within 0.08, `landfall-seams.ts` at the hand-offs, the look by eye at 60° and 5°, and a phone bench. Expected win: most of the volume's ~13 ms at 60°.
   - This is production mode: brief a builder per stage in a worktree; the designer judges the pictures.
4. Later, from the plan: mesh heights per place, one light function, split the Spine, then the drag (178 ms a move).

## Open

- **The hang:** still waiting for Shawn's toast from trail.ts naming the last step. Not seen in this bench.
- **Commit quotes not verified verbatim** (pushed last night): the Blyth credit, SN 46.53, MN 10, Dhammapada 181 (Easwaran). Leave them; use only quotes you are sure of from now on.
- `/usage` for the designer's ledger row in meta/tokens.md: ask Shawn at the end of the next session.
