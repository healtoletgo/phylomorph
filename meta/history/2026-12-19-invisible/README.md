# The Invisible Mountain · study 6

[Play](https://phylomorph.healtoletgo.com/arising/?invisible) · [Direct](https://phylomorph.healtoletgo.com/arising/?invisible&direct) · [5b lookup](https://phylomorph.healtoletgo.com/arising/?invisible&prefix)

Keep the [familiar mountain](../2026-12-19-mountains/) and change how we
find it. Use **Run benchmark** in the view picker row. Tap the report to close.
The settings link between direct and retained starts a fresh view. Use
`window.arising.report` for the full result. Local reproduction uses
`npm run arising`, serving the output on localhost and visiting the same
query strings. Run `node --test tests/fragments.test.js` and `cargo test -p arising`.

## How much terrain shows?

At each of 556 authored bearings, sweep 912 radial cells outward. A land
cell contributes a positive angular interval when its highest sightline
beats the preceding horizon, including the sea. Clip at the shoreline and
check the interior slope maximum of a rising logarithmic segment. The
diagnostic found 164,915 of 507,072 cells (32.5%), range 184–380, median
313.5, p95 357. Physical interpolation gave 164,903. The per-bearing arrays
are in the reports. This double precision calculation excludes intermediate
bearings, clipping and the flat extension. Hidden samples may still affect
interpolation, normals and edits. We retain the source grid.

## What can the Eye settle in advance?

5b binary searches running maxima. Here each sector has a piecewise constant
lower bound on the first possible encounter. Map sightline slope s to
s / (0.25 + |s|) and divide into 512 bands. Walk outward once, assigning each
newly reachable lower band edge its first candidate cell. Bound the whole
sector using the highest corner and the favourable radius. A ray starts at
that candidate and uses the existing bounded intersection and paint. Loose
bounds add work. They do not move the terrain. The table costs 1,138,688
bytes, down from 2,028,288. Turns and relights leave it intact.

## Evidence

Implementation 213a5564, desktop Chrome on Metal. [Portrait](portrait.json)
and [wide](wide.json) are desktop runs. See the [5b baseline](../2026-12-19-mountains/)
for Shawn's phone result. GPU timestamps in ms, median / p95, 24 frames
per cell. Repeat the same 12 changes with strategy order reversed. Host
times measure submission work at browser timer resolution. Timings exclude
readbacks and are specific to this sweep.

| Strategy | 1179 × 2013 turn | 1440 × 900 turn | 1179 × 2013 relight |
|---|---:|---:|---:|
| 5b logarithmic | 2.52 / 7.08 | 2.13 / 5.05 | 1.05 / 1.84 |
| Bands logarithmic | 2.36 / 3.60 | 1.70 / 2.62 | 1.05 / 1.90 |
| Direct logarithmic | 2.49 / 3.80 | 1.77 / 2.75 | 2.39 / 3.93 |
| Bands physical | 2.00 / 3.08 | 1.38 / 2.16 | 1.05 / 1.84 |

For 20 preset views, four additional cases and two after raising the summit
950 m, compare 320 × 200 images to 5b. Across 1,664,000 pixels, zero band
hit or channel differences. Direct matched every channel, with no separate
hit image to compare. Physical interpolation changed 21,532 channels by up
to 3 despite unchanged ownership. The 20-view comparison against the frozen
reference reproduced the previous edges.json exactly. The portrait replay
restored the edited camera, summit, time and pink snow.

Keep logarithmic bands and retained visibility by default for relighting.
Direct fuses the same intersection and appearance into one pass and saves
36.2 MiB at portrait resolution. Grid plus hits cost 39.4 MiB retained or
3.1 MiB direct. Both also retain 3.88 MiB of shaping data. Release the
1.94 MiB scratch grid after each bake. Counts exclude staging, uniforms,
CPU copies, browser surfaces and temporary benchmark variants.

Portrait setup took 30.4 ms including pipeline setup, initial shape bake
36.3 ms, optional profile analysis 21.3 ms and summit edit 12.3 ms including
4.7 ms packing and queueing. Those are individual wall times. The next
question is whether the evaluator can derive these reuse decisions from
the inputs. Test on the phone before drawing mobile timing conclusions.

![Direct at narrow width](direct.png)
![Edited portrait after replay](edited.png)
