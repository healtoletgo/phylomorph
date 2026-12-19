# Arising · First light

Scene `first-light`, source 1937a898, design 0.2, reference c3f410f8.
The image and expression are new work from the Build 1 study. No formulas, assets or runtime imports from Bedrock or Landfall.
The Rust camera uses east/up/north, vertical FOV 60°, pitch 10°, yaw 0° and solar elevation 1.8° on reset.
The art study narrows the forward glow, adds a near halo, and varies the linear palette with elevation.
The display response is the square root of one minus the exponential of negative radiance.
Compare uses the nearest physical pixel centre to the world pin. Vertical drag can recover a hidden Sun.

## Reproduce

Rust 1.99.1, wasm32-unknown-unknown, wasm-bindgen 0.2.130, Node 24.5.0.
Run from the repository root after npm ci and npm run build.

```sh
cargo test -p arising -- --nocapture
npm run arising
npm run quick
npm run shot -- arising/index.html --out /tmp/light.png
npm run shot -- arising/index.html --phone --out /tmp/light-phone.png
npm run shot -- arising/index.html --phone --js 'return await window.arising.replay()' --result /tmp/replay.json --out /tmp/after.png --timeout 90000
```

Open /arising/?bench on the phone and let it finish. The screen reports GPU times or queue wall time, depending on device support.
The complete report is in window.arising.report. The regular page loads the control shader only when a replay is requested.
The native test prints the binding manifest. The JSON records the generated program, fixed points, adapter, counters and timings.
The seeded sample stream, three camera tuples and motion path live in src/arising/replay.js.

## Desktop evidence

Four native tests passed. The first GPU compilation rejected a rounded maximum f32 and a reserved helper name.
The emitter now uses the exact bit pattern and a legal name. After refining the blue band, all 866 sampled colours
matched both the scalar answer and the handwritten control. Both visible limb slices agreed exactly.
The 600 warmed changes created no new pipelines, scalar samples, readbacks or growth in tracked live GPU buffers and textures.
The next ten seconds had no submissions. The allocation counter excludes JS temporaries and browser-owned surfaces.
The gesture check reached −12° and +30°, turned the pin offscreen and returned to matching #7F829E readings.

The initial 1400 × 900 timing gap led to checking the normalization guard, switching to inverse square root
and alternating matched twelve-frame batches. At 1400 × 900 the resulting median was 0.262 vs 0.197 ms,
one timestamp increment apart, and both p95 values were 0.524 ms. The attached replay at 1170 × 2532
on desktop Apple Metal had the same medians and p95 of 0.983 vs 0.786 ms. The generated code checks
degenerate operands where the direct shader assumes a valid camera. No pipeline churn was observed.
The 20% performance target remains provisional. Phone timing and Shawn's visual review are pending.
A branchless normalization trial left both medians unchanged, so the simpler guarded expression stays.
