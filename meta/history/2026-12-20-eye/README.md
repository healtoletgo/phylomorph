# The Eye

[Open the study](https://phylomorph.healtoletgo.com/arising/?eye). This is a
navigation study alongside The Invisible Mountain. The next numbered
experiment remains The Unchanging World.

Start with Natural. Slide a summit from the centre to each edge, then try
Glide at the same 78°. Watch whether its shape changes or the movement
speeds up. Repeat with vertical and diagonal motion. Landfall restores the
50° long-edge perspective reference. Quiet, Wide and Expansive explore other
framings. The lens selector preserves field, bearing, tilt and time. The
preset selector changes lens and field together.

One finger or mouse drag holds a direction. A flick coasts and a touch catches
it. Two-finger trackpad scrolling uses Landfall's 2.5 gain and native momentum.
Pinch about the cursor or touch midpoint. The Eye button clears the controls.
The clock starts at 10 am on June 21 at 40° N. Press play to advance at
1,000× (86.4 seconds per day), including the date at midnight. Scrubbing
pauses the clock. Settings contains views, paint, summit edits and Run benchmark.

![Natural](natural.png)
![Looking southeast after dark](night.png)

## Projection and cost

With angular distance θ from the optical axis, radius in focal lengths is
tan(θ), 2 tan(θ/2), or θ. Each lens is rotationally symmetric. Perspective
preserves lines, stereographic preserves local angles, and equidistant
preserves angular steps along radii. No choice makes arbitrary spherical
rotations into translations of a flat picture. The horizon can bow as the
Eye tilts. Yaw and pitch keep the camera upright, so anchoring is approximate
when a drag would require roll or crossing a pole.

The same Rust expression produces rays for retained visibility, surface
shading and probes. Its unnormalised length encodes the reciprocal of the
largest local radians-per-pixel scale for terrain filtering and stars.
Navigation uses the analytic mappings in JS. Orbit updates depend on time.
The night sky uses Day & Night's procedural field evaluated directly with
its visibility gate. The study uses the indexed logarithmic terrain and
retains one view's encounters for relighting.

Run `npm run arising`, `cargo test -p arising` and
`node --test tests/navigation.test.js tests/arising.test.js tests/fragments.test.js`.
For the GPU replay use the button or append `&test`. Inspect
`window.arising.report` for host and GPU distributions. Each lens sees the
same two 12-step pan and tilt sweeps at 78° with strategy order reversed.
Then 24 lighting changes use the current framing. The 990 probes compare
projected directions and CPU/GPU surface ownership and colour across nine
320 × 200 frames at 50°, 78° and 120°. These checks cannot measure how
natural movement feels.

[Replay](replay.json) uses desktop Chrome on Apple Metal at phone resolution.
The emulated touch check covered flick, pinch, preset change, midnight,
pause and restoration after the benchmark. Physical phone and trackpad
feel remain for hands-on evaluation.

## Canvas follow-up

[Open Canvas](https://phylomorph.healtoletgo.com/arising/?eye&canvas).
Canvas at 78° and Panorama at 110° use the same equirectangular map.
Horizontal and vertical pixels span equal increments of bearing and
elevation. Dragging translates the map and zooming scales it uniformly.
The terrain and stars are still sampled on demand. Longitude wraps,
while tilt stops when a pole reaches the frame. Near the poles the map
stretches shapes horizontally. Fine detail can change with filtering.

On desktop Metal at 1179 × 2013, Canvas took 2.56 / 3.80 ms median / p95
in the development replay. All four lenses passed the 1,320 probes.
At 320 × 200 the shift from (356°, 6°) to (4°, 10°) at 80° moved the
picture 32 pixels left and 16 down. All 52,992 overlapping pixels kept
their sky, land or sea classification. This checks silhouette alignment,
not pixel-identical colour. The original three-lens recording above is
preserved.
