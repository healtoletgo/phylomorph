# Day & night · Arising study 3

[Play](https://phylomorph.healtoletgo.com/arising/) at 40° N on June 21, 2026.
Drag to turn, pinch or scroll to zoom and tap the sky to probe it. Drag the time slider to hold
a moment. Play advances a day per minute by default. Settings offer a 24-second Sun sweep,
60× and 1×, date, latitude, zoom and night glow. The clock reads local mean solar time.
Sun and Moon follow the body until you drag away. When it is below the horizon the button
looks for a better time that day. Midnight frames the Milky Way.

[Second moon](https://phylomorph.healtoletgo.com/arising/?pair) holds a companion at
208° bearing, 27° elevation and 2° radius. Scrub through sunset to warm its tint.
The title opens the earlier First light and Two moons studies.
[Direct evaluation](https://phylomorph.healtoletgo.com/arising/?direct) and
[daylight only](https://phylomorph.healtoletgo.com/arising/?daylight) are comparison modes.

## Evidence from 2df3e54d

Desktop Chrome with a 393 × 671 viewport at 3×. Physical phone timings and gestures remain open.
The [device replay](https://phylomorph.healtoletgo.com/arising/?test) exposes window.arising.report.
See [recorded results](replay.json) and [ephemeris units and provenance](orbit.md).

- Eleven native and five JS tests passed, plus Clippy and the quick gate. Across 17 reference
  moments the centres and radii met the half-pixel target for a centred body at 5.2° vertical
  field of view and 2013 pixels high. These are projected inputs before glow and filtering.
- Two full turns with changing zoom and brightness reused the ephemeris and the galaxy.
  The 120-frame sunset pass at 1179 × 2013 recorded 102 distinct evaluated companion tints,
  105,600 uniform bytes, zero new pipelines, zero field rebuilds, zero readbacks during
  the draws and no host sky samples. GPU pass median 0.983 ms, p95 2.753 ms.
  Timing readback follows the pass. These figures exclude input and presentation latency.
- The scalar and GPU results agreed exactly for noon, sunset and the companion view.
  At midnight the largest difference was one 8-bit level. Each comparison covered 257 pixels.
  Daylight compiled without a sampled image and rendered without a field.
- The independent Moon direction matched the complete observation. The standalone field
  kernel requires only sample coordinates and seed. Sixteen reflected rays used the same
  scalar sky. The optional ambient query averages 16 hemisphere samples.
  The two bumps and their maximum agreed at 32 points with a worst retained error of one.
  A 256-point strip located the disc at 0.249, 0.461 and 0.669 with the underlying field unchanged.

## Choosing the retained approximation

The same expression produces the direct answer and the GPU kernel. A single rgba16float
level uses bilinear filtering, longitude repeat and pole clamp. The scalar probe reconstructs
four texels on demand. The 256 interior comparisons below measure the intrinsic channels
quantized to eight bits. Generation uses elapsed wall time including compilation on the first row.

| Size | MiB | Generation ms | RMS error | Peak error |
| --- | ---: | ---: | ---: | ---: |
| 128 × 64 | 0.0625 | 1.2 | 5.08 | 46 |
| 512 × 256 | 1 | 0.4 | 2.07 | 27 |
| 1024 × 512 | 4 | 1.1 | 0.90 | 16 |

Choose 1024 × 512 for the lower reconstruction error. At 513 × 257 over 24 turns per mode
the median was one timestamp increment (0.065536 ms) for both paths at all sizes.
Direct p95 was 0.131072 ms and retained p95 was 0.065536 ms. A median speedup remains unproven.
The longitude endpoints matched and samples beyond the poles clamped correctly.
Recreation matched all 256 samples. Changing seed rebuilt the image once without recompiling.

## Matched views

640 × 640, 50° vertical field of view, same June date and latitude. Bedrock used camera and
time overrides. Its terrain obscures the sunset. Compare exposed sky only. The midnight
dust texture and individual stars differ because Arising uses periodic noise and a new hash.
The reference uses magnified discs. No lunar map or star catalogue is involved.

| Solar time and bearing / pitch | Bedrock | Arising |
| --- | --- | --- |
| Noon · 180° / 60° | ![Reference noon](ref-12.png) | ![Noon](arc-12.png) |
| 19:30 · 301° / 18° | ![Reference sunset](ref-19.5.png) | ![Sunset](arc-19.5.png) |
| Midnight · 175° / 37° | ![Reference midnight](ref-0.png) | ![Midnight](arc-0.png) |

## Reproduce

```sh
npm run arising
cargo test -p arising
cargo clippy -p arising --all-targets -- -D warnings
node --test tests/arising.test.js
npm run quick
npm run shot -- arising/index.html --phone --size 393x671 --wait 2000 --timeout 90000 --js 'return await window.arising.replay()' --result /tmp/day.json --out /tmp/day.png
```

To match a capture, hide header and #clock and call window.arising.setObservation with
hour, yaw, pitch, fov and animation set explicitly, then window.arising.drawIfChanged().
The animation clock is independent and the held view starts at zero.

Keep source coordinates separate from the moving observer. The next test is whether the
same approach can find a silhouette accurately. These samples leave that question open.

## Shared daylight follow-up

All three studies now start with the same Sun, atmospheric gradient and halo.
Each adds its own bodies before the shared horizon and exposure calculation.
The Sun fades in the low atmosphere and the horizon hides each part of the disc as it sets.
Only the source of the Sun direction differs. The two manual studies still support dragging.
The Two moons editor keeps dragged centres at or above the horizon so a moon stays reachable.
Its original face brightness saturated the shared display response, so the lit face now uses
0.82 times the authored tint. The earlier images and measurements above describe the tagged study.

The native test `same_sun_from_dawn_to_day_across_all_three_studies` aligns the manual skies
with the ephemeris at seven times. It checks horizontal and vertical cuts across the disc
and halo. The two manual views agree exactly. The rotated astronomical view is within one
8-bit level. Run `cargo test -p arising` to repeat.

Desktop Chrome, Apple Metal, 393 × 671, before committing this change.

- First light matched the scalar evaluator and the independent benchmark at 1,283 points,
  including the new 0.3° view. All three visible limb comparisons agreed. The 600 ordinary
  changes triggered zero pipeline builds or readbacks and ten idle seconds added zero draws.
- Two moons completed 100 edit sequences with zero pipeline builds and zero channel error.
- Day & night completed 120 changes without rebuilding the galaxy or pipelines.
  The largest channel error was one.

The current browser replays are available at `?bench`, `?replay` and `?test` respectively.

### Twilight fade

The shared Sun now fades through the twilight band. The Moon keeps its geometric horizon.
At −0.8° the lower part of the Sun blends into the orange band and by −2.5° only a faint glow
remains. Phone-sized Chrome captures confirmed the transition. The First light benchmark
now includes −0.8° and matched all 1,620 samples across the three evaluation paths.
