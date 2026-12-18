# Bedrock after the fixed-eye review

See the running prototype section in meta/design/bedrock.md. The old march is still selectable at
/bedrock/#reference&time=10&date=2026-06-21. Remove reference to compare without moving the eye.

Headless Chrome 159, Apple Metal on Mac, Framed saddle at 10 on June 21 2026, latitude 40.
Median render pass ms, forced still at native density except the turn. The reference is the previous
solver inside the new compositor. Both paths share the revised footprint and omit the old depth target.

| Canvas | Solid | Synthetic panorama | Reference | New | New turning 20°/s |
|---|---:|---:|---:|---:|---:|
| 1200 × 800 | 0.07 | 0.11 | 4.00 | 1.24 | 1.33 |
| 1170 × 2532 | 0.25 | 0.28 | 7.11 | 2.85 | 2.95 |

Submit to completion fell from 6.3 to 3.4 ms and 9.7 to 6.0 ms respectively. Both idle phases
submitted no frames. One earlier desktop run measured 1.21 ms for the panorama, so repeat before
drawing conclusions about the floor. No iPhone measurement yet. Use Benchmark for the device comparison.

At phone width and zoom 5°, yaw 9°, pitch 8°, 5,537 pixels differed by over 4% grayscale intensity
between the solvers (absolute RGB difference converted to gray). Differences cluster on ridge edges.
Forcing the new solver to start at the near ring and visit every block gave zero differing pixels
against accelerated traversal. This checks the index on that view, not all intersections in all scenes.
Changing the hash from 10 to midnight required one submission including ambient light.

The open work is still to evaluate how much of the remaining directional work to retain between views,
how to preserve projected coverage in a patch of meadow and what to persist across page loads.
