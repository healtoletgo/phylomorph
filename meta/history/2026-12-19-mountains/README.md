# The Familiar Mountains

[Open the study](https://phylomorph.healtoletgo.com/arising/?mountains) · [Run the replay](https://phylomorph.healtoletgo.com/arising/?mountains&test)

Build 7214055e. Start in Framed saddle. The view menu puts Layered mountains,
Rolling grass hills and Sweeping coast next. Drag to turn, pinch or scroll
to zoom and use the clock to relight. In portrait the opening uses a wider
vertical field to keep the summit in view.

![Framed saddle](saddle.png)
![Raised summit, pink snow and a luminous band at dusk](paint.png)

## What the paint means

The V8 preset supplies a snow colour and a height of 1,700 m above sea.
Height and filtered detail determine the coverage of that paint. Author a
different height or colour, or turn off snow. Enable the luminous band to
follow 55% of the snow line. Tap land and choose **Band here** to keep it
at a particular elevation instead. Restore paint reconnects the defaults
and removes the band without moving the summit, time or camera. These are
session edits.

The two placements supply the same band expression with a centre in metres.
The band adds light to the surface before atmospheric transmission. It
doesn't illuminate its neighbours. Snow changes the reflectance before the
lighting calculation. Both follow the actual terrain when it changes.
The replay compares automatic and explicit placements at the same height,
suppression of snow and byte-exact restoration. The existing Rust expression
graph now accepts a surface attribute for both scalar and WGSL evaluation.
Placement rules stay outside the evaluator. This tests one attachment and
one preset, leaving general identity and override semantics open.

## What stays

The offline extractor writes data from V8. At runtime two ranges get their
own blur, gully, erosion and dilation passes. Scratch slots are reused and
both range results survive. A summit edit reruns the complete ordered course
and final height passes. Levels read untrenched samples first. The replay
checks both five-value running minima (only indices 1 and 2 change) and
the actual course before and after the edit. A distant summit need not
change the river. Sea is the only visible water surface.

One 556 × 913 grid readback per bake supplies the exhaustive Rust query and
the GPU grid with bounds. The Eye follows the first sample at +1.7 m.
Publication swaps the complete CPU grid, GPU upload and course statistics
together. Intermediate slider requests can coalesce. A turn keeps the grid
and regenerates visibility. At fixed view the shared Headland renderer
retains signed distance, elevation and two filtered slopes per pixel.
Normal relief and snow detail do not displace the intersection.

## Evidence

Desktop Chrome on Apple Metal at 1179 × 2013, phone emulation. See
[replay.json](replay.json) for host submission and GPU timestamp distributions.
Device and pipeline setup took 31.9 ms in this run and the initial bake
through readback took 30.8 ms. Setup depends on browser caches. A 950 m
summit edit took 14.3 ms through packing and enqueueing the upload, excluding
the next draw. It changed 2,436 owners at 320 × 200. The eight range passes
ran once. Twelve turns measured 4.78 / 12.26 ms median / p95 GPU and 60
relights measured 1.11 / 1.84 ms with zero visibility rebuilds. An unchanged
draw submitted nothing. These are pass intervals, not end-to-end frame times.
The retained image and packed grid total 40,136,388 bytes. This excludes
three shaping grids (~6.1 MB), controls, transient staging, host copies and
browser memory. The render counters exclude the ten compute pipelines and
their bake submissions and readbacks.

Across 660 probes in six views, ownership agreed, maximum distance error
was 0.0137 m, height error 0.0052 m, root placement error 0.0049 m and
maximum display channel difference zero. The previous Headland replay
also passed its analytic ridge checks and direct comparison. All 20 Rust
tests passed. A touch-emulated tap at 1,782.7 m placed the band at that
height and Restore paint cleared it. A fixed 24° bearing, 16° pitch, 10:00
zoom sweep through 32°, 16° and [8°](zoom.png) kept the grid revision and
visible snow shading at the narrow end. Physical phone timing is pending.

![Frozen reference, Arising and ownership by view](comparison.png)

At 320 × 200 on 21 June 2026, 40°N, 10:00, blades off, [edges.json](edges.json)
reports all 3,896 skyline and 1,761 shore crossings matched. Signed mean
error was zero and −0.000568 px respectively. Both absolute p95 values
were zero. Rocky headland column 197 had the sole one-pixel shore difference.
The physical-radius alternative changed no owner at this resolution.
Keep logarithmic reconstruction as the baseline since this does not establish
equivalence under zoom. Only physical interpolation uses a linear gap solve.
The log variant tests for an interior minimum and bisects. Bounds enclose
the reconstructed cells, with no assertion about unsampled analytic peaks.

Appearance differs. The p95 absolute channel errors after linearizing
display RGB are 0.0063 sky, 0.0551 terrain and 0.1590 sea. These include
lighting and display differences. The meadow treatment and water reflection
are authored approximations. Individual blades and a flowing river are deferred.

## Reproduce

From the repository root with the frozen Bedrock package available locally
for comparison only, Chrome, Python with NumPy and Pillow, and the usual
Arising toolchain installed, run the following commands.

~~~sh
D=meta/history/2026-12-19-mountains
node "$D/extract-v8.ts"
node_modules/.bin/biome format --write src/arising/v8.json
npm run arising
cargo test -p arising
npm run quick
npm run shot -- 'arising/index.html?mountains' --phone --size 393x671 --wait 2000 --js 'return await window.arising.replay()' --result /tmp/test5.json --out /tmp/test5.png --timeout 100000
node "$D/reference-capture.mjs" /tmp/ref5
npm run shot -- 'arising/index.html?mountains&capture' --size 640x400 --wait 2000 --js 'return await window.arising.capture()' --result /tmp/views5.json --out /tmp/views5.png --timeout 100000
python3 "$D/compare.py" --out /tmp/score5.json --montage /tmp/sheet5.png
~~~

## Shawn’s iPhone follow-up

On build 34dbe46e at 1179 × 2013, GPU median / p95 was 15.32 / 26.17 ms
turning and 1.86 / 2.39 ms relighting. The 60 relights caused no rebuilds.
All 660 probes agreed on ownership, maximum depth difference was 0.014 m,
and the summit edit took 29.0 ms with 2,436 changed pixels at 320 × 200.
The turn cost motivates the directional visibility study.

## Build 5b · Directional visibility

Open [Mountains](https://phylomorph.healtoletgo.com/arising/?mountains) and
press **Run benchmark** next to the view selector. Tap the result to close.
The benchmark pauses playback. It uses standard views and restores the
camera, time, summit and paint. The [scan control](https://phylomorph.healtoletgo.com/arising/?mountains&scan)
disables the lookup for interaction. Both modes allocate the index so the
same shader, terrain revision and GPU resources serve both measurements.

At each of 556 bearings, retain the running upper bound on terrain slope
from the Eye through each of 912 radial intervals. The higher endpoint
bounds height throughout either interpolation. Use the nearer radius for
a nonnegative rise and the farther radius for a negative one. At a fixed
radius slope varies linearly between bearings, so the interpolation of
their two prefix bounds still bounds every preceding sightline. Binary
search skips only intervals below the ray with the existing tolerance.
The bounded scan still resolves the actual first hit, including sea, the
flat outer edge and grazing contacts. No final colour or approximate depth
is interpolated across a silhouette.

This adds 2,028,288 bytes to the GPU grid and its upload on each terrain
revision, with temporary host storage during packing. Turning, zooming,
painting and relighting preserve the index. A turn still rebuilds the
screen image of depth and slopes. In an exploratory test, storing every
fourth bound reduced the overhead to 0.48 MiB, but the indexed turn median
rose from 2.29 to 2.56 ms. Keep full resolution pending phone measurements.

Build 88e4c2fa on desktop Chrome, Apple Metal. GPU intervals include
visibility and shading. After warming both modes, replay bearings 10° to
21° in order, scan, indexed, indexed, scan. Each mode has 24 samples.

| Viewport | Scan median / p95 ms | Indexed median / p95 ms | Relight median / p95 ms |
| --- | --- | --- | --- |
| [1179 × 2013](index-portrait.json) | 3.57 / 5.37 | 2.26 / 3.54 | 1.15 / 1.90 |
| [1440 × 900](index-wide.json) | 2.82 / 4.52 | 1.70 / 2.42 | 0.79 / 1.25 |

Compare signed distance, elevation, both filtered slopes, ownership and
colour separately at 320 × 200. Across the 20 presets, four additional
views including the bearing seam, zoom and physical reconstruction, and
two views after lifting the summit, all 1,664,000 pixels agreed. The 60
relights rebuilt no visibility. The portrait run started with an edited
world and verified its settings after replay. These are short runs on a
desktop GPU. Use the paired phone results to assess mobile gains.

![Benchmark after restoring the edited scene](index.png)

### 5b phone result supplied by Shawn

Build `0c53c37c`, 1179 × 2013. GPU median / p95 in ms was 14.60 / 15.12
for the scan, 9.73 / 10.23 indexed (+1.93 MiB), and 1.91 / 2.38 for relighting.
No hit or colour differences, no rebuilds in 60 relights, no owner errors in
660 probes. Maximum depth error 0.014 m. Summit edit 52.0 ms, 2,436 changed
pixels at 320 × 200. This is the phone baseline for The Invisible Mountain.
