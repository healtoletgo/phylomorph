# Bedrock experiments with moving light

Shawn's iPhone run of e193188 at 1179 × 2013 found equal completion times with the directional depth
cache and direct solver (9 ms forced still, 8 ms turning). Both were smooth. Retired the depth cache.
See meta/design/bedrock.md for the new modes. Use /bedrock/#sun for an accelerated day and Benchmark
for the 12-phase comparison. The iPhone completion times, actual submitted FPS and slow frames matter
most. Its GPU timestamps were implausibly small in both earlier builds.

## Desktop iterations

Headless Chrome on Apple Metal. Framed saddle, 393 × 671 at density 3, 10 h on June 21. GPU p50 ms
for a 10°/s turn. Earlier trials sampled every fourth moving frame. Final bench requests every frame
and starts the timer at the first GPU pass including cache fills and ambient light. Completion also
includes browser overhead. Only compare paths within a run.

1. Lit RGB10 with separate distance. 72 MiB. 1.01 vs 2.60 direct. Moving the sun invalidated
   every visible tile every frame, 4.07 vs 2.75 direct. Unlit screen surfaces took 1.44.
2. Keep RGB10 plus kind in 32 bits, reject mixed or high-contrast cells. 36 MiB. 0.99 vs 2.58.
   In the daylight still, pixels above 4% grayscale difference from direct fell from 162 to 4.
3. Include daylight sky and sea. 0.90 vs 2.57. Keep stars and their reflections analytic. The two
   caching strategies share the same memory. Switching can evict the previous result.

## Final run

GPU p50 ms. The second canvas was desktop 1200 × 800 with the static phases at 22.92 h Dec 17.
All sun sweeps use 06–18 h on June 21 at 40° latitude in two seconds. The times below include
repeated invalidation but exclude each phase's 300 ms warm-up.

| Work | 1179 × 2013 | 1200 × 800 |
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

The phone-sized lit sun sweep filled 26,136 tiles over 121 frames. The surface sweep built one
surface during warm-up and reused it throughout. Automatic simultaneous motion used direct rendering
apart from one initial cached frame. Idle submitted nothing. Both sizes sustained about 60 fps.
Turning completion p50 went from 5.9 to 4.8 ms at phone size. Fixed-view moving sun went from
5.3 to 4.1 ms in automatic mode. Actual iPhone results remain open.

Compared lit and surface to direct by day, night and 5° zoom. At 5° and 07 h neither had any pixels
above 4% grayscale difference in this view. After a sun animation, turn, time edit and return turn,
the central 1179 × 1750 region matched a fresh daylight lit capture exactly. The UI differed.
The colour threshold and packed attributes are approximations. Check continuous motion on device.

## December 18 — full turns

The benchmark now makes six complete 360° turns. On the Mac at 1179 × 2013, Framed saddle at
10 h June 21, every turn recorded 360/360 completion samples at 59.8 submitted fps. With steady
light the lit/direct GPU medians were 0.80/2.00 ms, p99 2.99/2.69 ms. With both sky and view
moving, automatic GPU time rose from 3.48 ms by day to 5.03 ms at night. Both night runs had the
slowest p90 completion sector at 150°–180°. Peaks were 10.5 ms at 161° direct and 11.4 ms at
171° automatic. Time and bearing are coupled in these sweeps. Repeat from another initial yaw to
separate them. Automatic and direct use the same ray solver when both sky and view move.
