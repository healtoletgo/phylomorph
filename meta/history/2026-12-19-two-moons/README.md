# Two moons · Arising study 2

Source `0c564074`, scene `two-moons`. Open [Two moons](https://phylomorph.healtoletgo.com/arising/?moons) and drag the crescent.
Add a moon, then move Moon A. Moon B initially takes light from A's direction.
Choose **Link to Moon A’s light** to follow A's source instead. Drag vertically on the empty twilight sky
to raise the Sun. Tap a moon to change its radius or tint. Delete it and undo.
The title menu returns to [First light](https://phylomorph.healtoletgo.com/arising/?first). Its [benchmark](https://phylomorph.healtoletgo.com/arising/?bench) remains separate.

The braces open a JSON patch prefilled with the same edit as Add a moon.
Use the current revision as the base. With A and B present, this example at revision 1 links their lights.

```json
{"base":1,"ops":[{"set":"moon-b.light","value":{"ref":"moon-a.light"}}]}
```

## Reproduce

```sh
npm run arising
cargo test -p arising
node --test tests/arising.test.js
cargo clippy -p arising --all-targets -- -D warnings
npm run quick
npm run shot -- 'arising/index.html?moons' --js 'return await window.arising.replay()' --result /tmp/two.json --out /tmp/two.png
npm run shot -- 'arising/index.html?moons' --phone --size 393x671 --js 'return await window.arising.replay()' --result /tmp/portrait.json --out /tmp/portrait.png
```

The [device replay](https://phylomorph.healtoletgo.com/arising/?replay) runs the same script and displays the results.
The full report is in window.arising.report. Both saved JSON files came from desktop Chrome on Apple Metal.
The portrait viewport matches Shawn's 1179 × 2013 screenshot. Physical touch, keyboard layout, sustained speed
and device latency for Two moons remain unverified.

## Findings

- Eight native and five JS tests passed. Mutual direction references work. Recursion through light inputs fails.
  The tests cover grouped undo, immutable snapshots, dangling references, final-state rewiring, local tint
  updates, shared lighting, overlap order, projection, support and capacity.
- Each replay exercised 100 edit sequences, including stale edits, with no new pipeline after warmup.
  The comparison checked 97,760 pixel pairs across zero through eight moons, undo, overlap, changed view
  and illumination. The largest difference was one 8-bit channel step. Undo reproduced the compared pixels exactly.
- Each timing row measured 96 native-size offscreen draws after eight warmups. The camera and Sun move and the
  first moon moves when present. At two moons the GPU median and p95 were 0.393 and 0.721 ms at 1400 × 900,
  and 0.459 and 0.852 ms at 1179 × 2013. Short, quantized samples vary. Avoid inferring a scaling law.
- Each ordinary draw uploaded all 1,216 uniform bytes. Local input stamps and cached basis calculations
  reduce recomputation but do not shrink the upload. Timed draws had no readbacks, host pixel evaluations
  or growth in tracked live GPU resources. The report totals include timing reads and separate image probes.
  Host timing excludes DOM gestures and display latency. Browser-owned surfaces and JS allocations are uncounted.
- A JSON add followed by ten idle seconds produced zero extra submissions.
- Browser gesture checks exercised movement, radius, tint, linking, deletion and undo. Renaming submitted
  no image. A bad JSON reference selected the offending field. The First light replay still matched all 866
  points and produced no extra draws in ten idle seconds.
- Shawn's earlier iPhone First light screenshot for c23bd035 measured 0.848 / 1.763 ms generated and
  0.757 / 1.649 ms direct, with no colour difference. Those measurements belong to study 1.

## Boundaries

The same expression supplies the scalar colour and generated fragment shader. The later disc covers the earlier.
Earthshine, phase width and palette are artistic choices. Eight fixed slots mean eight support tests even when
most are empty. Support scopes skip face work. Nested scopes and escaped sample locals are rejected.
Scene validation stays in JS and the frame cache in Rust. Keep this split until a new study demonstrates
the need for a more general mechanism. Carry forward the two replays when adding astronomy.

The mixed b2353045 checkpoint is preserved on bedrock-grass-wip. Its partial blade shader failed on
GR_ZOOM_AT, so main uses the frozen c23bd035 Bedrock source. Its manual smoke passed before the check
switched to Arising. Pages still builds both demos.


## Device follow-up

Shawn’s iPhone screenshot of a1573710 at 1179 × 2013 shows 100 edit sequences,
zero new pipelines and a maximum channel difference of one. GPU pass times in milliseconds follow.

| Moons | Median | p95 |
| --- | ---: | ---: |
| 0 | 1.697 | 2.732 |
| 1 | 1.739 | 3.184 |
| 2 | 1.751 | 3.332 |
| 4 | 1.754 | 3.312 |
| 8 | 1.674 | 3.387 |

Medians span only 0.080 ms across this run. The shader tests eight slots even at zero moons.
This measurement leaves the cost of larger populations open.
