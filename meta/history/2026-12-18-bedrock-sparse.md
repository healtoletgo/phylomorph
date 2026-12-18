# Bedrock: sparse directions, an optional atlas, the sky taken apart (December 18, afternoon)

[Live prototype](https://phylomorph.healtoletgo.com/bedrock/#time=10&date=2026-06-21) ·
previous: [2026-12-18-bedrock-response.md](2026-12-18-bedrock-response.md) (the response and resolved caches, what they are)

## Where this stands

Codex ran out of tokens mid-round. Shawn had asked it (12:05) to do experiments 1–4 from its
"What I would do next" list. All four were written but left uncommitted; Claude found them,
ran the quick check (passed) and committed them as `8874a765`. **No phone measurement of this code yet.**

1. **Filtered colour atlas** in place of the resolved-colour storage buffer. Now opt-in:
   `?atlas` (or `#resolved` / `#lit` in the hash) gives 768 response slots + a 16×28-page RGBA8
   atlas sampled with hardware filtering (mixed land/sky samples take the nearest texel).
2. **No resolved cache** is the default: all 992 slots go to terrain responses.
3. **Sparse directions.** The bake reads back the land's highest elevation per polar column
   (`crest` buffer → `Visibility::set_horizon`); tiles above it are sky or sea, drawn analytically,
   never stored. Counted in `cache_stats()` as "analytic sky/sea page requests".
4. **Sky isolated.** New stage bits `NO_STARS` 1024, `NO_MOON` 2048, `NO_MILKY_WAY` 4096
   (src/bedrock/scene.ts); changing a sky bit relights the cache rather than clearing it.
   `?sky` runs a sky-only benchmark. The full suite now includes midnight and twilight sweeps with
   each sky part switched off.

## Measured: response-only default, headless Chrome on Apple Metal, 1179 × 2013 (phone size)

From `/private/tmp/bed-sparsefull.json` (Codex's last run, 12:08). Median / p99 ms.

| Case | submit-to-done | GPU |
|---|---|---|
| Still (cold fill: 137 tiles, was 176) | 4.1 / 5.4 | 1.21 / 1.49 |
| First 360° (800 tiles generated, 125 of 132 MB) | 4.6 / 6.7 | 1.32 / 3.17 |
| **Repeat 360°: 0 tiles generated** (was 1,728 per turn) | 3.9 / 5.8 | 1.15 / 1.41 |
| Automatic 360°, night | 6.6 / 9.4 | 4.41 / 6.52 |
| Response 360°, midnight | 6.0 / 8.5 | 2.96 / 5.97 |
| … stars off | 4.7 / 8.0 | 2.63 / 5.26 |
| Twilight 19–22 h, fixed bearing | 3.9 / 6.1 | 2.03 / 4.60 |
| … stars off / moon off / Milky Way off / sky off | 5.4 / 6.7 / 4.9 / 4.2 | 2.98 / 4.58 / 2.47 / 1.97 |
| Direct still / direct 360° | 6.4 / 5.5 | 2.87 / 2.22 |
| Zoom in and out (1,951 generated and evicted) | 4.3 / 8.0 | 1.17 / 6.16 |
| Turn + zoom + moving light (2,687 generated and evicted) | 5.2 / 9.0 | 2.62 / 6.40 |

Reading:
- **Experiment 3 met its goal:** the whole phone-size landscape now fits in the existing budget.
  Turning costs no terrain work after the first turn.
- Night is the expensive case, and it is the sky, not the land: stars off saves ~0.3 ms GPU at midnight.
- The twilight "part off" rows are not consistent: turning stars or moon off made it *slower*.
  That is headless noise or a clock change between runs, so they can't be trusted as costs. Repeat
  them on the phone, and several times, before drawing conclusions.
- Zooming still churns: deep zooms evict and regenerate thousands of tiles.

## Atlas and sky-only runs

Run by a runner after the commit, same machine and size. Each run is a separate page load, so
compare rows within a run, not across runs. Median / p99 ms.

**`?atlas` (768 response slots + colour atlas):**

| Case | submit-to-done | GPU | generated |
|---|---|---|---|
| Atlas still (cold 12.8) | 3.2 / 5.8 | 0.59 / 0.65 | 137 resp, 176 colour |
| Atlas 360° | 4.6 / 6.3 | 0.62 / 2.68 | 937 resp, **1,728 colour** |
| Atlas zoom in and out | 4.5 / 8.1 | 0.59 / 5.51 | 2,257 resp, 2,970 colour |
| Response still (atlas allocated) | 5.4 / 7.2 | 1.15 / 1.60 | 137 |
| Response 360° | 2.6 / 6.1 | 1.15 / 2.81 | 937 |
| Response zoom in and out | 2.9 / 7.1 | 1.17 / 4.89 | 2,257 |
| Direct still / 360° | 6.6 / 6.3 | 2.43 / 2.15 | |
| Panorama still (the floor) | 3.3 / 5.5 | 0.22 / 0.26 | |

- The atlas halves GPU time (0.6 vs 1.15 ms), but its 448 colour pages can't hold a whole turn, so
  every turn regenerates 1,728 colours. Its completion times are no better than response-only,
  and worse on the turn here (4.6 vs 2.6).
- With the atlas allocated, response-only has 768 slots and regenerates 937 per turn. The default's
  992 slots hold the whole turn (0 regenerated, above). So the atlas costs the very thing experiment 3 won.
- Lean: **response-only as the one path**, unless the phone shows GPU time, not completion, is what limits it.

**`?sky` (sky isolation, response-only):**

| Case | submit-to-done | GPU |
|---|---|---|
| Midnight 360° | 6.8 / 10.0 | 2.50 / 6.28 |
| … stars off | 6.8 / 9.2 | 2.44 / 5.56 |
| Twilight 19–22 h, yaw 78° (0 generated) | 5.8 / 8.4 | 3.54 / 4.79 |
| … stars off | 5.2 / 7.8 | 3.17 / 4.55 |
| … moon off | 7.0 / 8.8 | 4.02 / 5.58 |
| … Milky Way off | 4.3 / 6.7 | 2.06 / 3.67 |
| … sky off | 5.1 / 6.2 | 2.33 / 3.30 |

- **The Milky Way is the expensive sky part.** In both runs, turning it off saves the most at
  twilight (about 1.5 ms GPU here, 0.5 in the full suite), down to the "sky off" level.
- **"Moon off" is slower in both runs.** That is suspicious: possibly a branch that does more work
  when the moon is absent, or a bit that relights the cache. Read the moon path in bedrock.wgsl first.
- Stars cost little.

## Next

1. Shawn: **one** phone benchmark: press Bench on the live page. Since `48550f5f` one run
   covers everything: the full response suite (with the sky parts switched off one at a time),
   then the page reloads itself with `?atlas`, runs the three atlas phases and shows one combined
   report (~1.5 min headless). `?sky` is gone. Headless:
   `--js 'return await (window.bedrockBenchResult ?? window.bedrockBench())'` (shot.ts reruns
   --js after the reload, up to 5 times, logging each). Compare with the 06:15 numbers in the
   previous handoff (9/10 ms turns, 3 ms panorama).
2. Decide atlas vs response-only from the phone numbers; delete the loser (one path, not two).
3. Night sky cost: the Milky Way (make it a baked panorama layer?), and why moon-off is slower.
4. Zoom churn: levels evict each other; consider keeping a coarse level resident.
5. Then back to looks (the meadow and the rest of Landfall's richness that Bedrock lacks).
