# Bedrock learns a direction once, December 18

[Live prototype](https://phylomorph.healtoletgo.com/bedrock/#time=10&date=2026-06-21) ·
[Design and switches](../design/bedrock.md) · [Previous moving-light experiment](2026-12-17-bedrock-sun.md)

## Question and baseline

Can a sun and a turning eye share the work already done on the land?
d33dec65 introduced the generator, e1931886 retained visibility, 95390f56
retained either lit directions or screen surfaces, a2e0565a recorded the
handoff and 6b9ec764 measured whole turns. Rebuilt that last commit before
editing. Keep those builds as the old-path controls.

Shawn's hardware result for 6b9ec76+edits at 1179 × 2013, Dec 18 06:15,
was 9/10 ms lit/direct steady turns, 12/14/6 ms direct/lit/screen fixed
sun sweeps, 10/13 ms automatic day/night turns and 3 ms synthetic panorama.
Those are iPhone median submission-to-completion times. Zero idle submissions.
The phone GPU timestamps were implausible. **No device measurement yet for the
new code.**

## What changed

One V8 bake per eye. A response page now absorbs the intersection, filtered
normal, rock and snow mix and conversion to linear reflectance. A second page
can hold the display result. Changing the light invalidates only this second
layer. Neither pool is indexed by a viewport or a timestamp. Directory uploads
follow changes of page rectangle or representation. Both compute dispatches
and the draw use the same bounded submission. Automatic mode consumes a
response on a light edit and resolves on the next steady draw, if requested.
A static frame does not schedule that draw. All resources die with the instance.

The prototype spends 125.95 MiB on pages versus 36 MiB previously, excluding
the height store, acceleration tables, directory, benchmark texture and browser
resources. There is no persistence, background generation or general graph.
A moving clock schedules its next change from angular motion and footprint.
Its half-pixel estimate ignores local contrast and the speed of a specular
highlight. The default time is still held. A hash edit takes effect immediately.

## Headless Chrome 159 on Apple Metal

Framed saddle, yaw 9°, pitch 8°, June 21 at 10 h for steady phases. Full
physical pixels. Entries below give **median GPU ms / median completion ms**.
The latter includes browser scheduling and queue time. The GPU interval
covers ambient, fills and composition. Neither measures display scanout.
Compare direct within the same run first. The hardware clock and browser
overhead varied appreciably between runs.

| 1179 × 2013 | 6b9ec764 automatic or closest old cache | New direct | New automatic or named cache | New cache p99 completion |
|---|---:|---:|---:|---:|
| Forced still, resolved | 0.88 / 4.2 | 2.01 / 3.2 | 0.71 / 3.4 | 6.1 |
| Steady 360° | 0.85 / 4.4 | 1.79 / 4.5 | 0.72 / 3.4 | 6.2 |
| Repeat steady 360° | — | — | 0.72 / 2.8 | 6.1 |
| Sunrise through evening 360° | 3.20 / 5.7 | 2.99 / 5.5 | 2.01 / 4.5 | 7.1 |
| Evening through sunrise 360° | 4.63 / 7.2 | 3.85 / 6.2 | 3.12 / 5.8 | 9.9 |
| Fixed 12 h sweep, screen then response | 1.95 / 4.4 | — | 2.02 / 4.6 | 7.3 |
| Synthetic panorama | 0.23 / 3.6 | — | 0.22 / 2.6 | 5.9 |
| Solid | — | — | 0.15 / 2.4 | 5.8 |

The old fixed sweep measured 3.80 / 6.5 direct and 4.35 / 6.0 lit. The new
directional route did not beat the old screen route in this fixed case. The
new still GPU time improved over direct, its completion median did not.
Steady turns approached the panorama in completion time but still consumed
over three times its GPU time. Moving stars, atmospheric lighting, reflections,
directory addressing, decoding and filtering remain. No claim of 3 or 4 ms
on the phone.

Seven 360-frame turns each took 6.02 seconds with zero occupied-GPU skips.
At phone size the latitude band spans 108 × 16 tiles. Each moving turn had
61,056 response hits and 1,728 generations and evictions, 360 response frames,
no bypasses. Each generated page runs 129² terrain queries including its
gutter, with procedural material evaluated only for land hits. That is
28,755,648 queries per turn, about 3.4% of one per output pixel. Counting
dispatches avoids per-pixel atomics. All resident fragment paths have zero
solver and procedural material calls, even at boundaries. Mean JS evaluation
was 0.347 ms in the steady turn, 0.704 by day and 0.615 at night.

Cold tile setup cost 26.3 ms for 176 responses and 176 colours, 35,145,792
bytes occupied. This excludes initial page and shader loading. The recent
32-frame excursion filled neither layer. A 2× request added 247 pages of
each type, 7.7 ms completion. Four alternating requests then filled none.
A continuous 60-frame zoom generated 2,650 responses and 2,970 colours, p99
9.3 ms completion. A simultaneous turn, zoom and light sweep generated 3,156
responses, no colours, p99 7.8 ms. Deep excursions can evict earlier levels.
Thirty edit/hold frames used three responses and 27 resolved draws.
Ordinary time submitted twice in 6.3 s, 60× submitted 19 times in one second
and idle submitted nothing. The two sparse updates had a 21.1 ms upper
median completion. Too few events to infer a steady cost.

## The resident test

At 1200 × 800, 64 × 7 pages fit. The first view filled 77. The first turn
added 371. The repeat steady turn and both moving turns added **zero**
responses and zero colours. Each moving turn used responses on all 360
submissions, with 26,096 page hits and no bypass or eviction. The first light
change retired 448 colours and retained 59,641,344 bytes of response. Thus
no terrain intersections or procedural materials in those 720 frames, by
dispatch accounting and inspection of the fragment entry point. Analytic
sea-plane distance, night sky, light and atmosphere are still evaluated.

| 1200 × 800 | GPU median ms | Completion median / p99 ms |
|---|---:|---:|
| First steady turn | 0.32 | 2.8 / 4.2 |
| Repeat steady turn | 0.32 | 2.1 / 4.3 |
| Direct steady turn | 1.09 | 3.2 / 5.2 |
| Day response | 0.89 | 3.3 / 4.6 |
| Day direct | 1.49 | 3.9 / 5.6 |
| Night response | 1.52 | 4.0 / 6.1 |
| Night direct | 2.04 | 4.6 / 6.1 |
| Synthetic panorama | 0.12 | 2.3 / 4.2 |

## Trials and failures

- The first benchmark revision attached a callback while the page slept.
  The first turn timed out at zero frames. Attaching an active driver now
  wakes the page. Slow clock measurements listen without driving it.
- Retained full f32 depth, oct9 normals and 7-bit rock and snow weights
  first. Moving day/night GPU medians were 1.57/2.39 ms at phone size.
  Using half distance and spending those bits on baked linear albedo took
  1.48/3.21 ms in the next trial. This removes material mixing and powers
  from the warm path, with mixed timing results. Both fit eight bytes.
- A temporary 2064 × 3612 RGBA8 storage texture with filtered reads and a
  kind gather took 0.35 ms GPU still and 0.61 turning versus 0.69 and 0.69
  for the preceding RGB10 buffer. It had lower colour precision, lacked
  the land contrast test and required additional layouts and bindings.
  Kept the simpler buffer. Revisit on Apple mobile if the compositor dominates.
- Several initial builds reported over 1.2 seconds to first queue completion.
  Consolidated repeated calls to the generated sky in the fragment program.
  On a later local load, instrumenting queue submits from navigation start
  gave final first-frame submit at 212.5 ms and completion at 315.8 ms.
  Different compilation/cache states may contribute. This single warm-host
  measurement cannot predict network startup. One earlier desktop panorama
  run overlapped captures and measured 2.74 ms GPU. Repeated in isolation
  for the table above.
- Nearest samples at boundaries can move a ridge edge. Four levels per octave
  limit spacing changes but do not guarantee equivalent filtered detail at
  transitions. A direct per-edge repair would lose the resident guarantee.
  The first implementation also read depth for resolved hits. Splitting the
  kind bits back out lets a colour stand alone after source eviction.

## Pictures

[Full comparison](2026-12-18-bedrock-comparison.jpg). Top row from left is
frozen Landfall, direct Bedrock, response, resolved. Lower rows are direct,
response, resolved. The first crop enlarges the ridgeline 2×. The next two
show sunrise and moonlit mountains. The frozen image shares the camera and
solar inputs. Its richer rock, vegetation, clouds and light remain a large
gap in Bedrock, shared by all three paths.

At native phone dimensions the counts below are pixels over 4% grayscale
intensity of absolute RGB difference from direct, prior to JPEG. Each image
has 2,373,327 pixels. The 330 × 275 snow patch at (150,410) measured grayscale
standard deviation 0.196385 direct, 0.196451 response, 0.196395 resolved.
Look at the peaks as well. Narrow tips and steps differ by about a pixel
in the crop. No tile seams seen. Continuous flicker and transitions still
need device review. The 5° figure is the zoom control on the short side.

| Scene | Response | Resolved |
|---|---:|---:|
| Framed saddle 10 h | 2,649 | 1,699 |
| Same at zoom 5°, 07 h | 1,015 | 584 |
| Rocky headland midnight | 478 | 479 |
| Single summit 04:39 | 998 | 1,066 |
| Sweeping coast 19:24 | 295 | 295 |
| Layered mountains Dec 24 23 h | 3,122 | 2,281 |

Turning 360° in reverse, switching 10 → 23 → 10 h, then turning 360° forward
returned exactly the original central 1179 × 1750 pixels. A −89° look used
the direct path. The CPU planner also rejected +89° and reused equivalent
9° and −351° bearings. The benchmark tests continuous turn, zoom and light
but does not record a movie or measure input-to-photon latency.

## Reproduce and continue

Run `npm run bedrock`, then `npm run quick`. Run each benchmark alone.

```sh
npm run shot -- 'bedrock/index.html#time=10&date=2026-06-21' --size 393x671 --dpr 3 --wait 2400 --timeout 145000 --js 'return await window.bedrockBench()' --result /private/tmp/response.json --out /private/tmp/response.png
jq -r . /private/tmp/response.json
```

Substitute `--size 1200x800 --dpr 1` for the resident test. For stills add
`&direct`, `&response` or `&resolved`, optionally `&view=Single+summit`,
and omit the benchmark JS. For the minimum zoom dispatch 30 keydown events
with key `+`. Compare with the same date, time, location and dimensions.

On the phone use the linked view, wait for the terrain, tap Benchmark and
leave the tab visible for about a minute. Paste the copied report. Check
paths, evictions, tail latency, cadence and a repeat while warm. Watch the
edges through a pinch and try `#rate=60`. A full native turn needs more
than twice the current response capacity. Test skipping demonstrably empty
sky pages and compact horizon information before enlarging that budget.
Next independent experiment is one square metre of meadow, checking coverage
and motion before scaling to the landscape. No vegetation changes here.
