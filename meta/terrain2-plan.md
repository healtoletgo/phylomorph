# terrain2: the clean-room rewrite, staged

Shawn, 2026-12-09: "rewrite an entirely new clean room implementation, tested against the current implementation; publish the new page
at a new URL on the website; a staged rollout with many small steps, publishing between each step; token efficient; Orin reviews
periodically, looking for missed opportunities to simplify and speed up."

Design: meta/terrain-review-2026-12-09.md (decisions, stages, second opinion). This page is only the rollout.

## Terms
- **Clean room**: a new architecture written from the review, not a refactor: no code is copied from render.js or app.js. Reused as
  they are: the land step formulas (src/phylomorph/terrain/*.glsl and language.js's step table: they define the language, so the same
  config must give the same land), the config format and its migrate.js, the templates, and the sky library (MIT).
- **Page**: src/phylomorph/terrain2/, built to docs/phylomorph/terrain2/, live at https://phylomorph.healtoletgo.com/terrain2/.
  terrain/ stays untouched until terrain2 replaces it.
- **Check**: `npm run terrain-perf` grows a `--compare` mode (one measuring tool, not a third): both pages with the same config and
  view, printing per case the height difference at fixed world points (max, m), a picture difference at pitch 0 (mean and 99th
  percentile per pixel, plus a side-by-side PNG; real tilt differs elsewhere by design), first frame ms, frame ms, GPU memory, and the
  phone case from stage 2 on. Cases: 4 templates x day/night. Hooks, the same on both pages: `__sample(points)` (the design's
  `sample`; added to terrain/ as a debug hook only, its one change), `__state()` (phase, eye, places, notes), `__perf()`, `__mem()`,
  `__marks()`.
- **Each step**: a builder in prototype mode builds it, runs `npm run quick` and the compare for what it touches, looks at one
  picture, commits and pushes (that publishes). Under ~15 tool calls; report under 80 words with the compare numbers.

## Stages
Each line is one step and one publish. The numbers to beat come from the current page in compare.

0. Skeleton: terrain2/ bundled by esbuild (GLSL by the text loader, F8), WebGL2 in the page (no worker until measured, F6), the
   renderer as plain calls (`setConfig` diffs each config against the last and does what changed; `setView`; `sample`; `state`),
   one vocabulary from the start (eye, view, level, place; rain/snow 0..1; metres; -Z north), the hooks, `terrain-perf --compare`.
   terrain2 shows a flat sky colour.
1. Land compiler, pointwise steps (flat, noise, cells, cone, island, curve, terraces, multiply, blend...): config -> one GLSL function;
   levels baked one pass each at a fixed per-level resolution, around the config's place. `__sample` matches terrain.
2. Survey (the same compiled land, baked land-centred at 256²; a word, not a kind): places centre, peak, lakes, above; survey -> eye
   -> stack; a place change is a new world. Above is high over the land's middle; centre stands on the ground there.
3. Mesh and camera: log-polar bands at a fixed radius, real yaw/pitch/fov, drag/pinch/wheel; plain lit land, flat sky colour. No
   horizon table unless a measurement asks for one. Phone timings start here.
4. Neighbourhood steps: blur, sharpen, round, detail, gullies (analytic prefix slope), warp, carve, replace, mask, union; textures only
   where a step needs neighbours. Measure a world's bake: build a coarse preview for slider drags only if a world takes over ~100 ms.
5. Scatter in one pass (centres by world cell, laying order kept). All templates' heights match.
6. Shade: shadow, cavity and normals baked per level (RGBA16F); time of day relights; the land's colours from the current look.
7. Sky: the library merged into our context, drawn in the frame; its unused parts deleted; one program; one small cube for haze,
   ambient and reflection.
8. Water: sea to the true horizon, reflection from the cube with stars per pixel.
9. Haze and weather on the land; rain and snow as particles only (judged against terrain's look).
10. Governor (3 tiers); memory.
11. Interface: the sheet (Places, Sky, Land, About), compass, time strip, one picker, one message bar; words reviewed by Orin first.
12. Parity sweep: every template x day/night x desktop/phone against terrain; then terrain2 replaces terrain, and the terrain2 URL
    redirects there.

Orin reviews: done on the plan (2026-12-09: ACCRETING; its changes taken); next after 3, 7 and 11. Each looks for words, kinds and
stages to remove and for speed missed.

## Log
(one line per published step: date, stage, commit, compare numbers)
- 2026-12-09, stage 0, skeleton: terrain2 bundled, flat sky colour, hooks, `terrain-perf --compare` (8 cases in ~31 s; old ttff 420-1370 ms, 145-209 MB; new ~50 ms, 9.6 MB, heights 0).
