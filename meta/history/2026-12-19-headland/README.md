# Arising 04 · The Headland

[Open the study](https://phylomorph.healtoletgo.com/arising/?headland) ·
[Run the comparison](https://phylomorph.healtoletgo.com/arising/?headland&test) ·
[Direct rendering](https://phylomorph.healtoletgo.com/arising/?headland&direct)

Open at 19:11 on June 21, 40° N. Press Play or move the time slider. Try 18:00, then
19:11, 19:33 and 20:21. Drag to turn and tilt, pinch or scroll to zoom. Open the sliders
beside the time to raise the ridge or change haze. Tap the scene to pause and inspect a
point. Reset restores the opening. The title menu leads back to the other three studies.

![Opening](headland.png)

[Phone layout](headland-phone.png) · [Landscape settings](land4.png) ·
[Before contact, header hidden](start4.png) · [Covered](covered4.png) ·
[After sunset](late4.png) · [4× limb](limb4.png) · [4× shore](shore4.png)

## Decision

Reuse visibility by default. At a fixed view the measured median GPU time fell by 67%.
The image costs 18.11 MiB at the tested resolution. A turn still requires a full rebuild.
The direct path remains the reference and the lower-memory option. Confirm the trade on
an iPhone before carrying this choice into a more expensive scene.

## What the question costs

[Full replay](replay.json) from implementation 26e9ded5, desktop Chrome 159 on Apple
Metal 3 at 1179 × 2013, 393 × 671 CSS pixels at 3×. The [prior sky](baseline.json)
at 157a5ba4 measured 0.983 / 2.884 ms for a different workload at the same dimensions.
Physical iPhone timing and sustained performance remain open.

GPU timestamp median / p95 in ms. Direct and retained use identical inputs and sample
locations. The replay runs direct first. Driver caching, clock changes and timestamp
quantization (observed spacing 0.065536 ms) affect these figures.

| Work | Frames | Direct | Retained | Visibility builds |
| --- | ---: | ---: | ---: | ---: |
| First frame | 1 | 5.702 | 4.719 | 1 |
| Locked sunset | 120 | 7.176 / 11.076 | 2.359 / 4.719 | 0 |
| Haze and material edits | 16 | 5.571 / 11.076 | 1.835 / 3.736 | 0 |
| Haze zero | 24 | 6.488 / 11.076 | 2.130 / 3.604 | 0 |
| Haze one | 24 | 6.455 / 11.010 | 2.097 / 3.539 | 0 |
| Turn including 1° and 360° | 24 | 6.193 / 10.617 | 4.882 / 8.192 | 24 |
| Raise and restore ridge | 2 | 2.851 / 3.801 | 2.228 / 2.884 | 2 |

Cold GPU time spans preparation through shading. It does not isolate the first pass.
Setup on the existing device took 157.6 / 8.3 ms respectively, subject to pipeline cache state.
Zero haze keeps the same arithmetic. No convincing haze cost difference was resolved.
Sunset CPU submission median / p95 was below resolution / 0.1 ms direct and 0.1 / 0.2 ms
retained. Browser timer granularity is about 0.1 ms. No end-to-end latency claim.

The 120 draws uploaded 195,840 / 67,200 bytes. Neither schedule built new pipelines or
read back data during ordinary draws. Timing queries and diagnostic image reads run separately.
Each schedule submitted zero extra draws for 12 unchanged requests and 250 ms idle.
Estimated direct ray solves were 569,598,480 versus zero additional solves after preparing
4,746,654 samples. Logical retained reads total 2,278,393,920 bytes over the sweep.
This estimate excludes GPU compression, caches and browser surfaces.

## Representation and optics

- The fixed eye is (0, 1.7, 0) metres, +Y up, +Z towards bearing 301°, +X right.
  The ridge profile is extruded between z + 0.2x = 650 and 840 m. Each top face and
  end wall is bounded. Sea is y = 0. Nearest positive hit through 32,768 m wins,
  with land winning equal distances. Negative signed range represents land, positive
  represents water, and zero represents sky. The finite cap can leave a very thin sky
  strip at the distant horizon.
- The same Rust expressions produce scalar answers and generated WGSL. Lowering now
  exposes an evaluation function so callers can supply a sample lattice and an output
  format. No terrain or lighting rules were added to the evaluator. Visibility alone
  selects the geometric plan. Its independent centre query returned land at 650 m
  without advancing image evaluations.
- The retained RG32Float image stores two signed ranges at diagonal quarter-pixel offsets.
  Texture loads never interpolate hits. Shade each ray and average the exposed linear values
  before display encoding. Tap distance and transmission use the centre ray and colour uses
  the same pair as the image. Geometry uniforms and target dimensions key reuse. Eye,
  faces and sample pattern are fixed in the program. A new program owns a new cache.
- The Sun and diffuse atmosphere use shared Daylight and the existing June ephemeris.
  The sky-only studies retain their sources and controls. This evening scene requests
  no lunar or galactic field. Bedrock and Landfall have no runtime role. See
  [orbit provenance](../2026-12-19-day/orbit.md) for artistic solar magnification.
- Land uses directional Lambert light, approximate hemisphere fill and rock tint.
  Receiver lighting is independent of eye occultation. A level sea reflects the distant
  sky with stationary, footprint-attenuated noise perturbing the reflected direction
  and Schlick grazing response. It does not trace the ridge in reflection. The visible
  glitter can therefore persist after the Sun vanishes behind the ridge.
- For a surface, T = exp(−0.00032 × haze × distance in metres). The source is 0.24 times
  the diffuse environment without the disc. The returned light is T times the surface
  plus (1−T) times the source. Misses use the sky once. The same shoulder, exposure and
  display response finish both schedules. No multiple scattering, cast shadows or moving
  wave geometry. Two samples leave some stair stepping and potential shimmer at fine edges.

## Checks and reproduction

Five complete 352 × 432 comparisons at 38°, 18° and 9.5° vertical fields of view included
a full-turn return. Both owners agreed everywhere. Maximum direct versus retained RGB
difference was zero on mixed and interior pixels. Among 480 scalar probes the maximum
difference was one code value. With the Sun out of frame at bearing 266° camera heading,
land changed from (57,36,35) to (45,25,28) and sea from (111,85,72) to (86,49,42) with no
rebuild. Six analytic fixtures recovered signed ranges 17, −12, 17, −17, 0, 0 m.
Worst scalar error was 0.0000019 m. The GPU matched at the fixture's 1 m encoding resolution.
Worst transmission or black-target error was 3.03e−8 scalar and 0.00192 GPU with 8-bit readback.
Native tests cover split segments, zero, vacuum, long paths, parallel rays and invalid bounds.

```sh
cargo test -p arising
cargo clippy -p arising --all-targets -- -D warnings
npm run arising
npm run quick
npm run shot -- 'arising/index.html?headland' --out /tmp/headland.png
npm run shot -- 'arising/index.html?headland' --phone --size 393x671 --wait 2000 --out /tmp/headland-phone.png
npm run shot -- 'arising/index.html?headland' --phone --size 393x671 --wait 2000 --timeout 100000 --js 'return await window.arising.replay()' --result /tmp/headland.json --out /tmp/checked.png
for q in first moons day; do
  npm run shot -- "arising/index.html?$q" --size 393x671 --wait 1800 --timeout 80000 --js 'return await window.arising.replay()' --result "/tmp/$q.json" --out "/tmp/$q.png"
done
```

16 Rust tests passed. First light matched all probes and its independent control.
Two moons matched through 100 edit rounds. Day & night stayed within one channel level
and retained the galaxy. Touch emulation checked playback, height, haze, reset and tap
results for sky, land at 663.6 m and sea at 27.3 m. No physical device was used.

## Shawn’s iPhone follow-up

Build 0c9a2e74 at 1179 × 2013. The screenshot reports GPU median / p95 of
24.686 / 38.134 ms direct and 2.246 / 2.258 ms retained, about 11× faster
at the median. Across 120 frames there were zero rebuilds and 18.11 MiB
retained. At 352 × 432 the comparison reported zero coverage errors and
maximum colour difference zero.
