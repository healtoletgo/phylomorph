# Bedrock caches terrain visibility

See meta/design/bedrock.md for the window, fallback and comparison switches. The iPhone report on
d33dec65 (yaw 43.9°, pitch 5.5°, vertical FOV 50°, Dec 17 at 22.63) measured 8 ms submit to done
for direct rings and 16 ms for the previous march. GPU timestamps for rings were implausible.
The new benchmark compares the cache to direct rings. An actual iPhone comparison is still needed.

Mac headless Chrome. Median milliseconds below, direct → cached, full pixel density. Render timestamps
exclude filling new tiles. Submit to done includes fills plus browser overhead.

| View | Render still | Render turning | Submit still | Submit turning | Turning p99 submit |
|---|---|---|---|---|---|
| 1170 × 2532 Framed saddle June 21 10 h | 2.88 → 2.00 | 3.04 → 2.10 | 6.2 → 5.3 | 5.0 → 4.6 | 8.0 → 7.5 |
| 1179 × 2013 yaw 42°, pitch 5°, FOV 50° Dec 17 22.63 h | 2.99 → 2.11 | 2.95 → 2.16 | 6.3 → 5.2 | 5.0 → 4.6 | 7.5 → 7.0 |

Still is forced after warm-up. Actual idle submitted zero frames. The 34° turns used the cache on
all 204 frames and filled 294 and 198 tiles respectively. Warm stills filled zero tiles.
Changing Open ocean from 10 to 18 h dispatched only ambient light. In phone-width Framed saddle
captures roughly 0.7% of pixels took the direct path at wide zoom and 0.5% at 5° (pink diagnostic).
The depth cache is approximate. Review silhouettes and continuous zoom on device. Watch especially
for the cost of replacing a whole grid when crossing a zoom level. No persistent browser storage.
