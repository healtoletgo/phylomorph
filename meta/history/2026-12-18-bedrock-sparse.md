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

## Phone, 13:44 (Shawn's iPhone, Chrome, 1179 × 2013, one Bench press, commit db41e55)

The phone's GPU timestamps are implausible again (p50 0.02 ms), so these are **submit-to-done**
ms (median / p99). The phone reports whole milliseconds, so ±1 ms is noise.

| Case | Phone | 06:15 phone (6b9ec76) |
|---|---|---|
| Response still | 7 / 9 | |
| Response 360° (800 generated) / repeat (**0 generated**) | 7 / 9 · 7 / 9 | 9 lit, 10 direct |
| **Atlas 360°** (regenerates 1,728 colours) | **5 / 7** (p90 per 30°: 6) | |
| Atlas still | 5 / 8 | |
| Direct still / 360° | 8 / 10 · 9 / 11 | |
| Automatic 360° day / night | 7 / 9 · 8 / **19** | 10 / 13 |
| Midnight 360°, cold / stars off | 9 / 13 · 9 / 11 | |
| Twilight 19–22 h | 9 / **19** | |
| … stars off / moon off / **Milky Way off** / sky off | 11/18 · 10/18 · **7 / 9** · 6/12 | |
| Zoom in and out: response / atlas | 7 / 23 · 4 / 23 | |
| Turn + zoom + moving light | 6 / 20 | |
| Panorama / solid (the floor) | 3 / 4 · 3 / 4 | 3 |

What the phone says:
- **Sparse directions work on the phone:** the repeat turn generates nothing, 7 ms.
- **The phone reverses the desktop verdict on the atlas.** Even while regenerating every colour
  each turn, the atlas turn is 5 ms against 7 ms for response-only. Per-pixel lighting at
  1179 × 2013 is what the phone pays for, not the fills. An atlas big enough to hold a whole turn
  would likely do better still, but it costs memory (response 125 MB + colours ~115 MB).
- **The Milky Way is the night cost**, confirmed: twilight p99 drops from 19 to 9 ms without it.
  Moon off shows nothing on the phone (the desktop's "slower" is noise), and stars off shows nothing.
- **A cold hitch:** midnight's cold-cache turn had one 1,673 ms frame gap (46.7 fps for the phase).
  Possibly a night-path shader compiling on first use. Find it.
- Zoom still spikes to 23 ms p99 (level churn), with or without the atlas.
- The 60× clock submits at 22 fps by design (light steps by half a pixel), not a stall.

Decision for Shawn (not yet made): one path. (a) the atlas as the one path, given memory to hold a
turn; (b) response-only, with lighting made cheaper; or (c) more measurement first.
Separately: bake the Milky Way into the panorama sky (it doesn't change with the eye's position).

## The atlas is the one path (`0a67d15c`, Shawn's decision after the phone run)

Always on, `?atlas` is gone, and the benchmark is one page load again (no reload). The atlas is
32 × 60 pages = 1,920 colours, a 4128 × 7740 RGBA8 texture, 128 MB; responses stay at 992 (132 MB);
**260 MB of cache in all**. Watch for memory pressure on the phone.

Headless, phone size, submit-to-done / GPU (median / p99 ms):

| Case | submit-to-done | GPU | generated |
|---|---|---|---|
| Atlas still | 4.6 / 5.9 | 0.61 / 0.66 | 176 colours |
| Atlas 360° | 4.6 / 6.0 | 0.62 / 2.62 | 1,552 colours, 800 responses, 0 evictions |
| **Atlas repeat 360°** | 4.4 / 6.0 | 0.61 / 0.64 | **0 / 0** |
| Response 360° (comparison) | 5.4 / 6.6 | 1.15 / 3.24 | 800 responses |
| Atlas zoom in and out | 2.9 / 7.8 | 0.61 / 5.05 | 1,621 colours, 1,444 responses, evictions |

Known wart: the atlas's column count is written twice (bedrock.wgsl, with a comment pointing to
visibility.rs). Pass it in a uniform the next time either file is touched.

**Next:** Shawn's Bench press on the phone. Then, one change at a time: bake the Milky Way into the
sky picture; find the 1.7 s freeze on the first midnight turn; zoom churn.

## Phone, 14:00: the one-path atlas (commit 168bcf5)

Submit-to-done ms, median / p99 (whole ms on the phone):

| Case | Phone | 13:44 |
|---|---|---|
| Atlas still | 4 / 6 | 5 / 8 |
| Atlas 360° (1,552 colours, 0 evictions, 240 MB occupied) | 5 / 7 | 5 / 7 (regenerating) |
| **Atlas repeat 360°: 0 generated, p90 5 ms in every 30° sector** | **4 / 6** | |
| Response 360° (comparison) / direct 360° | 7 / 9 · 8 / 10 | 7 / 9 · 9 / 11 |
| Automatic 360° night (runs on responses: the light moves) | 10 / 18 | 8 / 19 |
| Midnight 360° cold | 9 / 14, **no freeze** (max frame gap 18 ms) | 9 / 13, one 1,673 ms gap |
| Twilight / Milky Way off / sky off | 9 / 17 · 7 / 9 · 6 / 7 | 9 / 19 · 7 / 9 · 6 / 12 |
| Zoom in and out / turn + zoom + light | 4 / 24 · 6 / 23 | 7 / 23 · 6 / 20 |
| Panorama / solid (the floor) | 3 / 4 · 2 / 4 | 3 / 4 |

- **260 MB held:** no reload, no stutter. A steady turn is now ~1 ms above the floor.
- The midnight freeze didn't recur; it was probably a one-off shader compile. Watch for it, but don't chase it yet.
- **What's left is moving light:** the atlas only helps while the light is held. Night and twilight run on
  responses and the Milky Way, at 9–10 ms with p99 17–18. Baking the Milky Way is the next step (asked of Shawn).
- Zoom p99 ~24 ms remains (level churn).

## The Milky Way baked (`a1abde93`)

At load, one render pass writes the Milky Way's structure and dust (Great Rift included) into a
galactic longitude × latitude texture (±1.25 rad, band along the middle, so no seam or pole pinch):
8192 × 2304 rg16float, **72 MiB**, bringing the cache plus this texture to ~332 MB. Its smooth
profile, bulge and gates (cover, gloom, light pollution, horizon) stay per pixel.

Headless, phone size (desktop GPU; compare within a run): twilight 6.2 / 7.1 ms submit-to-done,
GPU 3.10 / 3.78; Milky Way off 5.9 / 7.8, GPU 2.73 / 3.70, so the Milky Way now costs ~0.4 ms
GPU. Automatic night 360° 6.3 / 7.4; midnight 360° 6.1 / 7.6; atlas repeat 360° 4.6 / 6.3.

Open doubts, to settle on the phone:
- **The look is not yet judged.** Before/after pictures differ by 0.0004–0.0016 of 255 (≤ 1 pixel
  over 4%), but the band was too faint in those frames to see by eye. A near-zero difference where
  the band is faint proves little. Judge it at night on the phone, zoomed in on the band.
- **Sharpness at full zoom:** 8192 texels around 360° is ~0.044° a texel; at the 5° minimum fov a
  phone pixel is ~0.004°. If the procedural structure has detail finer than a texel, zoomed views
  will be softer. Fine if the band's detail is broad; otherwise bake only the coarse part and keep
  the finest octave per pixel.
- **Memory:** +72 MiB on the phone. rg16float could be halved (r8/rg8 with a scale) if needed.

## Phone, 14:14: the baked Milky Way, and a lesson about views (commit 27722d0)

**This run isn't comparable with the earlier ones:** the bench started from Shawn's current view
(zoom 29.2, pitch 1.2, fov 48, looking around) instead of the standard one (zoom 40, pitch 8, fov 50).
A builder is pinning the bench to the standard view.

What it shows anyway:
- **~330 MB held on the phone:** no reload.
- Twilight (fixed start yaw 78°): 9 / 13 ms (was 9 / 17); Milky Way off 8 / 8; sky off 7 / 8. The
  Milky Way's p99 cost fell from ~8 ms to ~5. Night automatic turn 7 / 10, midnight 8 / 10 (were
  10 / 18 and 9 / 14, but at a different view).
- **The caches can thrash.** Lower and wider, a turn needs 2,304 colours (atlas holds 1,920) and
  1,535 responses (992 slots). Least-recently-used eviction on a full turn is the worst case: each
  page is evicted just before it comes round again, so the repeat turn regenerated **all** 2,304
  colours and 1,535 responses. Times held (atlas repeat 5 / 7 ms), but the turn does every bit of
  the work again. Sizing for one view is fragile.
  Proposed fix (asked of Shawn): evict the page farthest from where the eye is looking, not the
  least recently used. Then an overflow of 17% costs 17% of the work, not 100%.
- Direct path at this low view: 14 / 19 ms, so the caches matter more the more land is in view.

## Verdicts, 14:30

- **Shawn: the baked Milky Way looks the same** on the phone, zoomed in. The softness doubt is closed.
- The bench now starts from the standard view (`25dec86e`); its header reads zoom 30.6 (the label
  clamps on a portrait canvas), but tile counts match the earlier standard runs (137 / 176).
- Shawn approved evicting the page farthest from the view instead of the least recently used.
  A builder is on it, with "Low wide 360°" bench phases (zoom 29.2, pitch 1.2) to show the overflow.

## Farthest-page eviction (`1e011c1e`)

When a pool is full, other detail levels go first, then the page farthest from the view's centre
(wrapped azimuth, then elevation). The same function serves both pools. Headless, phone size, the
new "Low wide 360°" phases (zoom 29.2, pitch 1.2):

| | colours gen / evicted | responses gen / evicted | submit-to-done | 
|---|---|---|---|
| Low wide 360° (cold) | 2,088 / 384 | 1,335 / 543 | 4.2 / 6.1 |
| **Low wide repeat** | **768 / 768** (LRU: 2,304) | 484 / 484 (LRU: 1,535) | 4.3 / 5.9 |
| Atlas repeat, standard view | 0 / 0 | 0 / 0 | |

The repeat redoes ~2× the overflow, not 1×. Each new page ahead evicts one on the opposite side,
and that one is needed half a turn later. The theoretical best for a steady one-way turn is 1×:
evict what's just behind the motion. But that needs the turn's direction, and for ordinary looking
back and forth, farthest-from-view is the right rule. One third of the work instead of all of it;
left as is. Scene evaluation 0.53–0.61 ms on the low runs (0.36 on the standard repeat), no
before-number.

**Idea for later (from Shawn's question on why the Milky Way still costs):** the sky isn't cached;
it's drawn per pixel each frame because it changes with time. While time is held, sky directions
could go into the colour atlas like land, at the cost of memory. Measure before deciding.
