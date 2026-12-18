# Handoff: Codex's Bedrock session, 2026-12-17 evening

Source: the Codex logs for 22:24 to 23:10 EST (they stamp times in UTC, 03:25 to 04:10 on 12-18), the three commits, and the history notes Codex wrote. Facts below come from those. Where a thing could not be told from them, it says so.

## 1. Conclusion first

Codex rewrote the Bedrock terrain path around the fixed eye in three commits. A ray now keeps its bearing and the terrain is solved one ring at a time, not marched. Then it tried caching the terrain's visibility by direction. On Shawn's iPhone that cache did nothing (9 ms vs 9 ms still, 8 ms vs 8 ms turning), so the third commit replaced it with caches of finished colour and of unlit surfaces. Those win on the Mac (turning 2.56 to 0.90 ms at phone size) but have not been measured on the iPhone.

State: all three commits are on main and live. Codex pushed d33dec65 and e1931886 itself. Its session ended after committing 95390f56 on main without pushing it or reporting to Shawn; after the session Claude put it on the branch `codex-bedrock` for sharing and, at Shawn's word, pushed it to main, where the Pages run passed. `npm run quick` passed before each commit (about 1.9 s each). No `npm run check` was run (prototype mode).

## 2. What Shawn asked Codex for

1. "read handoff, then this:" followed by a long adversarial review of the Bedrock handover. Its core: cost should be proportional to the new perceptible information, not the complexity of the world; the fixed eye reduces the problem's dimensions; challenge the horizon binary search ("still performs searches that could be eliminated"), the 60 fps target ("aim considerably lower"), the content-addressed graph, the panorama, and lighting on a fixed timer ("replace with event-based scheduling").
2. "do you understand the direction?" Codex said yes, and that it would postpone the general dependency graph. First it would find the hardware floor, then exact terrain visibility, then one square metre of living meadow.
3. Shawn then named five parts: "A purely functional scene language. A lazy evaluator. An incremental compiler. A multiresolution signal-processing system. A specialized directional compositor".
4. "ok rewrite current bedrock demo based on this new direction".
5. "im curious before and after performance (even hand wavey)".
6. He pasted an iPhone Benchmark report of d33dec65. Codex proposed a directional cache, and he said "yes pls".
7. He pasted an iPhone report of e1931886. Codex proposed caching finished appearance, and he said: "yyes, go with that direction. Yes, as simplicity matters, but ... do a few iterations on desktop do a benchmark include a moving light source ... try ... the most surface level caching but then also ... cache it at multiple layers ... closures ... cache of caches ... least recently used ... we don't have to do all that at first ... push to the website as you can ... see if we can dramatically improve performance by caching at different layers".

## 3. What was built, commit by commit

Codex ran as a lead with sub-agents (one worker per piece plus a "riven" reviewer each round). Their final answers are folded in below.

### d33dec65 "Bedrock evaluates the view from the fixed eye and solves terrain by ring" (22:37)
Files: crates/bedrock/src/bedrock.wgsl, lib.rs; src/bedrock/main.ts, scene.ts, bench.ts, bedrock.d.ts; scripts/bedrock-land.ts, bedrock-sky.ts, bedrock-shaders.ts (new, 67 lines); meta/design/bedrock.md; meta/history/2026-12-17-bedrock-directional.md; meta/tokens.md.

- The terrain solver. Along a ray the compass bearing is constant. Between two rings the surface height is linear in log radius, so the gap from the ray has at most one interior minimum. The shader checks that minimum when the endpoints cannot rule out a crossing, then bisects the first bracket. The sea is checked separately.
- The horizon lookup is narrower. Each compass column keeps a running upper bound on elevation slope, its inverse at 256 bins, and separate maxima for blocks of 16 rings. The inverse narrows the binary search, and hidden blocks are skipped.
- Relief, normals and sky are filtered at the square root of the pixel's solid angle. The projected area shrinks by the cube of the off-axis cosine.
- Scene requests per eye. A request is the view angles, the physical canvas size and the solar time, date and latitude. Changing `#time=10` to `#time=22` keeps the land resident, sends only the ambient-light update, and the eye sleeps after the last change. A skipped final view is retried. Hash changes keep the current view.
- The old march stays at `#reference` for comparison.
- The shader translation cache (scripts/bedrock-shaders.ts). Land and Sky store each shader's latest Naga translation, keyed on the exact GLSL and the translator binary, and check the WGSL checksum. The warm run reused all 12 translations and the outputs matched the baseline byte for byte. A corrupted cache entry and a GLSL whitespace change each forced a fresh translation. Deleting `target/bedrock-shaders` only costs a rebuild.
- About 15.5 MiB of intermediate terrain fields are released after the bake.
- The benchmark now compares the new solver, a solid colour, a synthetic 2048 x 1024 panorama texture (a cost floor only, not a real feature) and the old march at the same view.

### e1931886 "Keep terrain visibility by direction as the eye turns" (22:48)
Files: crates/bedrock/src/bedrock.wgsl, lib.rs, visibility.rs (new, 72 lines); src/bedrock/*; design and history (bedrock-visibility.md).

- A directional depth cache. The window is 128 x 128-sample angular tiles holding inverse depth, independent of lighting. Turning fills the newly visible tiles before composition. Shading (surface position, normal, relief, material, light, haze) still runs every frame.
- It uses the ring solver at tile boundaries, at depth discontinuities, for exact sea intersections, and for views outside the bounded window. The window is too small for 2880 x 1800 and 3024 x 1964, which fall back to direct rendering.
- Switches: `#direct` (no cache), `#fallback` (marks the pixels that took the direct path in pink; debug mask 128), `#reference`.
- Memory: 37,748,736 bytes (36 MiB).
- The benchmark has 6 phases (about 24 s), uses matching 10 deg/s turns, and reports cache tiles and bytes beside render and submit timing.

### 95390f56 "Bedrock keeps lit directions for turns and unlit surfaces for a moving sun" (23:10)
Files: crates/bedrock/src/bedrock.wgsl, lib.rs, visibility.rs; src/bedrock/*; design; history (bedrock-sun.md); tokens.md.

The depth cache is gone. Its 36 MiB is now one block of GPU memory with two mutually exclusive uses, chosen by what changes:

| Interaction | What the buffer holds | What runs |
|---|---|---|
| Turning, steady light | Finished colour, in angular tiles | Fill the tiles entering view |
| Fixed view, moving sun | Unlit surfaces at exact screen pixels | Ambient, direct light, haze, sky, reflections |
| Zooming, or view and light together | Nothing (bypassed) | Direct rays |
| No change | Last result kept | Nothing |

- The lit window has 24 x 24 slots of 128 x 128 samples, wrapping in both directions. A full revolution is a whole number of windows.
- A lit sample is 10 bits per colour channel plus 2 bits for kind (sky, sea, land). Dither is applied at the screen pixel.
- Mixed surfaces, and cells whose spread is above 4% in any colour channel, are resolved directly. In daylight the sky and sea are cached too. At night the stars and their reflections stay analytic.
- A light edit or a change of central pixel width invalidates the whole lit window. A window crossing a pole, or too wide for the slots, uses direct rays.
- A surface sample is 8 bytes: signed distance, upper-hemisphere normal, rock and snow weights. Its key is the exact projection and dimensions. A new light leaves it intact. A surface too big for the buffer falls back to direct rays.
- Either use can evict the other, so switching can cost a rebuild.
- New switches: `#sun` (cycles 06:00 to 18:00 on June 21 at 40 deg latitude), `#lit`, `#surface`, with `#direct` and `#fallback` still working (for example `#sun&lit`).
- The benchmark has 12 phases (the design note and the history note say 12; the worker that built it reported 11, so I could not settle the count). It sweeps the same sun at each setting. The GPU timer now starts at the first compute pass, so cache rebuilds count.
- "Automatic" mode picks the path by what changed: lit for turning with steady light, surface for a fixed view with a moving sun, direct when both move.

## 4. What was tested and measured

Machines: "Mac" is headless Chrome 159 on Apple Metal, with the scene at the Framed saddle, 10 h, June 21, latitude 40 unless said otherwise. "iPhone" is Shawn's, Chrome (CriOS 159) on iOS 27.2.1, canvas 1179 x 2013 at density 3. The iPhone's GPU timestamps were implausible, so only submit-to-done and frame cadence count there. Compare paths within a run only.

### d33dec65, Mac, median GPU render pass (ms)
| Canvas | Solid | Panorama | Old march | New | New turning 20 deg/s |
|---|---:|---:|---:|---:|---:|
| 1200 x 800 | 0.07 | 0.11 | 4.00 | 1.24 | 1.33 |
| 1170 x 2532 | 0.25 | 0.28 | 7.11 | 2.85 | 2.95 |

- Submit to done: 6.3 to 3.4 ms (desktop size) and 9.7 to 6.0 ms (phone size). Idle submitted 0 frames at both sizes.
- The first desktop run read 3.96 to 1.22 ms. One earlier desktop run read 1.21 ms for the panorama, so the floor is not settled.
- Quality check at phone width, zoom 5 deg, yaw 9, pitch 8: 5,537 pixels differed by more than 4% grayscale between the new and old solvers, clustered on ridge edges. Forcing the new solver to start at the near ring and visit every block gave zero differing pixels against the accelerated traversal. This tests the index on that view only, not all scenes.
- At 5 deg zoom the first look showed a small difference along a foreground ridge.
- Changing time from 10 to midnight took one submission, including ambient light.

### d33dec65, iPhone (Shawn's run, yaw 43.9, pitch 5.5, FOV 50, 22.63 h)
| Phase | Submit to done | Frames over 20 ms |
|---|---:|---:|
| Old march (horizon lookup and march) | 16 ms (GPU timer said 13.24 ms) | 23 of 180 |
| New terrain | 8 ms | 0 of 179 |
| New terrain turning 20 deg/s | 8 ms | 0 of 179 |
| Panorama | 2 ms | 0 of 179 |
| Solid colour | 2 ms | 0 of 179 |
| Idle | no submissions | |

Turning off sky, fine relief, shading, or everything but visibility all still read 8 ms. Codex took that as terrain visibility being the dominant cost. The measure is coarse (whole milliseconds). Panorama and solid colour both read 2 ms, so the floor is about 2 ms there.

### e1931886, Mac, direct to cached (median ms)
| View | Render still | Render turning | Submit still | Submit turning | Turning p99 submit |
|---|---|---|---|---|---|
| 1170 x 2532, Framed saddle | 2.88 to 2.00 | 3.04 to 2.10 | 6.2 to 5.3 | 5.0 to 4.6 | 8.0 to 7.5 |
| 1179 x 2013, yaw 42, pitch 5, FOV 50, 22.63 h | 2.99 to 2.11 | 2.95 to 2.16 | 6.3 to 5.2 | 5.0 to 4.6 | 7.5 to 7.0 |

- The 34-degree turns used the cache on all 204 frames and filled 294 and 198 tiles. Warm stills filled 0. Idle submitted 0.
- At phone width, about 0.7% of pixels took the direct path at wide zoom and 0.5% at 5 deg (pink diagnostic). Codex reported over 99% avoided direct intersection once warm.
- A relight from 10 h to 18 h on open ocean dispatched only ambient light and reused all terrain tiles.

### e1931886, iPhone (Shawn's run, zoom 40, yaw 9, pitch 8, 22.92 h): the cache failed to help
| Phase | Submit to done, median | p99 | Slow frames |
|---|---:|---:|---:|
| Cached still | 9 ms | 10 | 0 |
| Direct still | 9 ms | 10 | 0 |
| Cached turning 10 deg/s | 8 ms | 11 | 0 |
| Direct turning 10 deg/s | 8 ms | 12 | 0 |
| Panorama still | 3 ms | 6 | 0 |

Cached turning used the cache on 203 frames and filled 198 new tiles. 37,748,736 bytes were allocated. Codex's reading: the cache stores depth too early. Every frame still rebuilds position, normals, relief, material, lighting and atmosphere, and that is the 8 to 9 ms against the panorama's 3 ms.

### 95390f56, Mac only, GPU p50 (ms), 06 to 18 h sweeps in 2 s, warm-up of 300 ms excluded
| Work | 1179 x 2013 | 1200 x 800 |
|---|---:|---:|
| Direct still, forced | 2.47 | 1.51 |
| Lit still, forced | 0.88 | 0.80 |
| Direct turning | 2.56 | 1.49 |
| Lit turning | 0.90 | 0.71 |
| Direct moving sun | 3.08 | 1.44 |
| Lit moving sun | 3.17 | 2.32 |
| Surface moving sun | 1.30 | 0.50 |
| Automatic moving sun | 1.48 | 0.40 |
| Direct turning and moving sun | 3.47 | 1.64 |
| Automatic turning and moving sun | 3.71 | 1.66 |
| Synthetic panorama | 0.21 | 0.11 |

- Lit moving sun is worse than direct at both sizes (phone-sized: 3.17 vs 3.08, desktop: 2.32 vs 1.44). The sweep filled 26,136 tiles over 121 frames, because every visible tile is invalid every frame. The surface sweep built one surface during warm-up and reused it.
- Automatic with turning and moving sun used direct rendering apart from one initial cached frame, so it gives no gain there (3.71 vs 3.47 phone-sized, 1.66 vs 1.64 desktop; slightly worse).
- Turning completion p50 5.9 to 4.8 ms at phone size. Fixed-view moving sun completion 5.3 to 4.1 ms in automatic mode. Both sizes held about 60 fps. Idle submitted nothing.
- Iteration trail (phone-sized turning, GPU p50): lit RGB10 plus a separate distance, 72 MiB: 1.01 vs 2.60 direct, but a moving sun gave 4.07 vs 2.75 direct and unlit screen surfaces 1.44. Then RGB10 plus kind in 32 bits with mixed and high-contrast cells rejected, 36 MiB: 0.99 vs 2.58. In the daylight still the pixels above 4% grayscale difference from direct fell from 162 to 4. Then daylight sky and sea cached: 0.90 vs 2.57.
- Picture checks. Lit and surface were compared to direct by day, night and at 5 deg zoom. At 5 deg and 07 h neither had any pixel above 4% grayscale difference in that view. After a sun animation, a turn, a time edit and a return turn, the central 1179 x 1750 region matched a fresh daylight lit capture exactly (mean absolute difference 0, max 0). The controls differed. The final scripted run reported no errors (air updates, tile and surface counts matched what it expected).
- Gates: `npm run quick` passed on each commit (1.9 s of a 10 s limit). The reviewer agent gave PASS on the first rewrite, and on the depth cache FAIL then PASS (see section 5). On the sun round it gave PASS with one note (mask 4 should route through direct rendering; the log does not show it was applied).

## 5. What was learned

- The ring solver is the big win and it is exact enough. It took the Mac's phone-size pass from 7.11 to 2.85 ms and the iPhone's from 16 to 8 ms. The iPhone showed 23 of 180 frames over 20 ms before and none after.
- Caching depth is the wrong level. On the Mac it saved about 0.9 ms. On the iPhone it saved nothing measurable, and cost 36 MiB. The lesson Codex drew: cache closer to the finished colour, because everything after depth is rebuilt each frame.
- Caching finished colour is great while the light stands still and bad while it moves, because the moving sun invalidates every tile every frame (4.07 ms against 2.75 direct in the first try). Caching the unlit surface is the right layer for a moving sun, because only the light changes.
- Moving light and moving view together has no cache that helps (see the table). Codex left it on direct rays.
- iPhone GPU timestamps are implausibly small or large in three builds in a row (for example 0.02 ms for a pass whose submit-to-done is 8 ms, and 13.24 ms for rings that submit-to-done puts at 16). Trust submit-to-done and the count of slow frames. This matches the existing memory note that the iPhone's GPU is not the desktop's.
- Benchmark labelling bug, caught by the reviewer: at 2880 x 1800 and 3024 x 1964 the cache is unusable and the run falls back to direct rendering, but the benchmark still labelled those results "cached". Fixed by reporting the active mode, and by reading the cache counter beside the GPU read, before the 100 ms wait, so late retries cannot inflate it. The reviewer's second pass said PASS.
- The reviewer also asked that "CPU ms a frame" be labelled scene evaluation, since it now covers more than `frame()`. I did not verify that the label was changed in the final code.
- A lint error (noShadow, `before` in bench.ts, `phase()`) failed one run at 03:46 UTC and was fixed before the commit.
- Early in the session, `npm run shot` failed in Codex's sandbox (`listen EPERM` on 127.0.0.1 and `spawnSync ps EPERM`). Codex then ran its checks outside the sandbox with approval. This is a sandbox limit, not a repo defect.
- The synthetic panorama is a measuring stick only, not a feature, and the first-round reviewer said not to claim a cached multiresolution panorama or incremental scene edits. The memory-note rule "no lower resolution for speed" held: every comparison above is at native density.
- The history notes say the cache's colour threshold and packed attributes are approximations, and that the depth cache was approximate.

## 6. Open

- No iPhone measurement of 95390f56 exists. Shawn said he would send benchmark results "when I can". The iPhone's run of the 12-phase Benchmark (about 25 s or more) is the next thing to read: completion times, actual submitted fps, slow frames. The question is whether lit and surface caching beat direct there, since the depth cache did not.
- Cost when direct is already cheap: the iPhone's panorama floor is 2 to 3 ms and the whole landscape is 8 to 9 ms. The remaining gap (about 6 ms) is the thing to attack. Codex's own proposed order of cache layers was depth, then surface attributes, then lit terrain, then finished radiance. It did the last two and retired the first.
- Turning together with a moving sun has no speedup (all direct). The same goes for zooming. A real multi-layer cache ("closures", least-recently-used, "cache of caches" as Shawn described) was not built. What exists is one 36 MiB buffer with two modes that evict each other, and no per-layer keys beyond the surface key and the lit window.
- Window limits: crossing a pole, or a canvas too wide for the 24 x 24 slots, falls back to direct. A whole-lit-window invalidation happens on any light edit or change of central pixel width.
- Quality items to check on a device: silhouettes, continuous zoom, ridge boundaries, and the cost when crossing a zoom level and replacing a whole grid. No persistent browser storage exists, so nothing survives a page load.
- Open from the design review, untouched: the meadow ("solve one square metre of living meadow across magnifications"), preserving projected coverage in a patch of meadow, what to persist across page loads, a general dependency graph, event-based lighting beyond the on-demand relight, and the per-experiencer fixed eye beyond the current per-eye request.
- Small defects and loose ends: the mask 4 diagnostic note from the last review; the 11 versus 12 phase count; the Codex session wrote no closing message to Shawn about the third commit.
- The quote in d33dec65 and 95390f56 is the same verse (Dhammapada 1). The pre-commit hook (`~/.claude/git-hooks/check-quote`) passed both, so this is not a defect, only a repeat.

## 7. How to pick it up

- Branch: `codex-bedrock` (also on origin), main as Codex left it plus this handoff. Main has the same.
- Build: `npm run bedrock` (land, sky, cargo release, wasm-bindgen, esbuild; about 4 s warm, with all 12 shader translations from cache).
- Checks: `npm run quick` (about 2 s), `npm run lint` (biome with the widths script), `git diff --check`. In a sandbox, the headless Chrome parts need approval to run outside it.
- Pictures: `npm run shot -- bedrock/index.html#time=10\&date=2026-06-21 --size 1200x800 --wait 2400 --out /abs/x.png`. Build first.
- Live: https://phylomorph.healtoletgo.com/bedrock/ with `#reference`, `#direct`, `#fallback`, `#sun`, `#lit`, `#surface`, for example `#sun&lit`. The Benchmark button runs the phases on the device.
- Code: crates/bedrock/src/bedrock.wgsl (shader), lib.rs (the GPU side and cache buffer), visibility.rs (the window and the horizon table); src/bedrock/ main.ts, scene.ts, bench.ts, bedrock.d.ts; scripts/bedrock-land.ts, bedrock-sky.ts, bedrock-shaders.ts. Design: meta/design/bedrock.md (see "Current experiment" and "The first prototype after the December 17 review"). History: meta/history/2026-12-17-bedrock-directional.md, -visibility.md, -sun.md, on top of 2026-12-17-bedrock-handover.md.
- Rules that hold: no lower resolution or density as a speed fix; no crossfades or alpha soaks; nothing swallowed, nothing hidden, with failures shown in the page's messages and not only logged; each commit message ends with a Buddhist quote copied verbatim from `~/.claude/quotes.md` (a hook refuses others); a token-ledger row goes in the same commit as the work (meta/tokens.md); prototype mode unless Shawn says "production".
- Next, probably: get Shawn's iPhone numbers for 95390f56, then decide per row of the table in section 4 whether the lit and surface paths earn their 36 MiB. If not, simplicity says retire them as the depth cache was retired.

## 8. References

- Commits: d33dec65 (22:37), e1931886 (22:48), 95390f56 (23:10), all 2026-12-17 EST, on top of 22b67cc3 (the handover).
- Session logs in `~/.codex/sessions/2026/12/17/`. The main session is `rollout-2026-12-17T22-24-47-01a2872e-48b0-7161-bd1f-3ea4b5a52d79.jsonl` (4.7 MB). Sub-agents, by round:
  - Rewrite: `...22-29-36-01a28732...` (visibility, ring solver), `...22-29-58-01a28733-08a5...` (experience, scene requests), `...22-31-02-01a28734...` (compile, shader cache), `...22-33-04-01a28735...` (readiness review).
  - Depth cache: `...22-42-56-01a2873e...` (comparison and benchmark), `...22-43-22-01a2873f...` (tile shader), `...22-45-54-01a28741...` (cache review, the FAIL then PASS).
  - Sun: `...23-01-27-01a2874f...` (sunbench), `...23-01-43-01a28750...` (appearance shader), `...23-07-05-01a28755...` (sun review).
  - `...22-30-51-01a28733-d6ac...` (1 MB) is the auto-approval checker for the command approvals, not a design worker.
- Earlier Codex sessions that day (04:56 to 11:33) were the frozen Landfall meadow experiment, a different job.
